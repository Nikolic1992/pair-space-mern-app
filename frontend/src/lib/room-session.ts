import type {
  ClientToServerEvents,
  EndReason,
  IceServer,
  MediaState,
  RoomParticipant,
  ServerToClientEvents,
} from "@contracts";
import type { Socket } from "socket.io-client";
import type { LocalMedia } from "./local-media";
import { PeerMesh, type PeerStatus } from "./peer-mesh";
import { Store } from "./store";

export type AppSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

export interface RemoteParticipant extends RoomParticipant {
  stream: MediaStream | null;
  status: PeerStatus;
}

export type RoomStatus =
  | { phase: "joining" }
  | { phase: "joined" }
  /** Lost the signaling server. Existing calls usually keep running. */
  | { phase: "reconnecting" }
  | { phase: "error"; code: string; message: string }
  | { phase: "left" }
  | { phase: "replaced" }
  | { phase: "ended"; reason: EndReason };

export interface RoomState {
  status: RoomStatus;
  self: RoomParticipant | null;
  participants: RemoteParticipant[];
}

interface RoomOptions {
  socket: AppSocket;
  code: string;
  media: LocalMedia;
  iceServers: IceServer[];
}

/** How long to keep a peer the server has not seen since we rejoined. */
const MISSING_PEER_GRACE_MS = 20_000;
const JOIN_TIMEOUT_MS = 10_000;

/**
 * One visit to one meeting. Joins over the socket, mirrors the server's list
 * of participants, and keeps a peer connection open to each of them.
 */
export class RoomSession extends Store<RoomState> {
  private readonly socket: AppSocket;
  private readonly code: string;
  private readonly media: LocalMedia;
  private readonly mesh: PeerMesh;
  private readonly connectionId = crypto.randomUUID();
  private readonly missing = new Map<string, ReturnType<typeof setTimeout>>();
  private cleanups: (() => void)[] = [];
  private sentMedia: MediaState;

  constructor({ socket, code, media, iceServers }: RoomOptions) {
    super({ status: { phase: "joining" }, self: null, participants: [] });
    this.socket = socket;
    this.code = code;
    this.media = media;
    this.sentMedia = this.mediaState();
    this.mesh = new PeerMesh({
      iceServers,
      // If the socket is down this is dropped on purpose: a buffered signal
      // would arrive before we have rejoined. The mesh retries on its own.
      send: (to, signal) => {
        if (socket.connected) socket.emit("webrtc:signal", { to, signal });
      },
      onChange: (id, change) => this.updateParticipant(id, change),
    });
    this.syncMedia();
    this.listen();
    if (socket.connected) void this.join();
  }

  leave() {
    this.dispose();
    this.media.stop();
  }

  /** Leaves without touching the devices, whose owner may still need them. */
  dispose() {
    if (this.closed) return;
    if (this.socket.connected) this.socket.emit("meeting:leave", () => {});
    this.finish({ phase: "left" });
  }

  retryJoin() {
    this.patch({ status: { phase: "joining" } });
    if (this.socket.connected) void this.join();
    else this.socket.connect();
  }

  retryPeer = (id: string) => this.mesh.retry(id);

  /* ------------------------------ Internals ------------------------------ */

  private get closed() {
    return ["left", "replaced", "ended"].includes(this.state.status.phase);
  }

  private listen() {
    const { socket } = this;
    const on = <Event extends keyof ServerToClientEvents>(
      event: Event,
      handler: ServerToClientEvents[Event],
    ) => {
      socket.on(event, handler as never);
      this.cleanups.push(() => socket.off(event, handler as never));
    };

    const onConnect = () => void this.join();
    const onDisconnect = () => {
      if (this.state.status.phase === "joined") this.patch({ status: { phase: "reconnecting" } });
    };
    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    this.cleanups.push(() => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
    });

    on("participant:joined", (participant) => this.onJoined(participant));
    on("participant:left", ({ userId }) => this.removeParticipant(userId));
    on("participant:status", ({ userId, online }) => this.updateParticipant(userId, { online }));
    on("media:updated", ({ userId, media }) => this.updateParticipant(userId, { media }));
    on("webrtc:signal", ({ from, signal }) => {
      if (this.find(from)) this.mesh.handleSignal(from, signal);
    });
    on("meeting:replaced", () => this.finish({ phase: "replaced" }));
    on("meeting:ended", ({ code, reason }) => {
      if (code === this.code) this.finish({ phase: "ended", reason });
    });

    this.cleanups.push(this.media.subscribe(() => this.syncMedia()));
  }

  private async join() {
    const media = this.mediaState();
    let result;
    try {
      result = await this.socket
        .timeout(JOIN_TIMEOUT_MS)
        .emitWithAck("meeting:join", { code: this.code, connectionId: this.connectionId, media });
    } catch {
      if (this.closed || !this.socket.connected) return; // the next connect joins again
      const message = "The server took too long to answer.";
      this.patch({ status: { phase: "error", code: "timeout", message } });
      return;
    }
    if (this.closed) return;
    if (!result.ok) {
      const { code, message } = result;
      if (code === "superseded") return;
      if (code === "meeting_ended") return this.finish({ phase: "ended", reason: "abandoned" });
      this.patch({ status: { phase: "error", code, message } });
      return;
    }

    this.sentMedia = media;
    // Only matters after an outage, and must come before new calls are placed.
    this.mesh.retryBroken();
    this.reconcile(result.data.participants);
    this.patch({ status: { phase: "joined" }, self: result.data.self });
    this.syncMedia(); // something may have been toggled while we were joining
  }

  /**
   * Applies the server's list. After a network drop the same people are still
   * there with the same connection ids, so their calls carry on untouched.
   */
  private reconcile(present: RoomParticipant[]) {
    for (const participant of present) {
      this.clearMissing(participant.id);
      const known = this.find(participant.id);
      const sameCall =
        known?.connectionId === participant.connectionId && this.mesh.has(participant.id);
      this.upsert(participant, sameCall);
      // The newcomer makes the offer. Those already inside wait for it.
      if (!sameCall) this.mesh.connect(participant.id);
    }

    // Anyone absent may just be slower to rejoin after a server restart.
    const ids = new Set(present.map((participant) => participant.id));
    for (const { id } of this.state.participants) {
      if (ids.has(id) || this.missing.has(id)) continue;
      this.updateParticipant(id, { online: false });
      this.missing.set(id, setTimeout(() => this.removeParticipant(id), MISSING_PEER_GRACE_MS));
    }
  }

  private onJoined(participant: RoomParticipant) {
    this.clearMissing(participant.id);
    const known = this.find(participant.id);
    const sameCall = known?.connectionId === participant.connectionId;
    if (!sameCall) this.mesh.remove(participant.id);
    this.upsert(participant, sameCall);
  }

  private find = (id: string) => this.state.participants.find((p) => p.id === id);

  private upsert(participant: RoomParticipant, keepCall: boolean) {
    const known = this.find(participant.id);
    const call = keepCall && known ? known : { stream: null, status: "connecting" as const };
    const next = { ...participant, stream: call.stream, status: call.status };
    this.patch({
      participants: known
        ? this.state.participants.map((p) => (p.id === next.id ? next : p))
        : [...this.state.participants, next],
    });
  }

  private updateParticipant(id: string, change: Partial<RemoteParticipant>) {
    if (!this.find(id)) return;
    this.patch({
      participants: this.state.participants.map((p) => (p.id === id ? { ...p, ...change } : p)),
    });
  }

  private removeParticipant(id: string) {
    this.clearMissing(id);
    this.mesh.remove(id);
    this.patch({ participants: this.state.participants.filter((p) => p.id !== id) });
  }

  private clearMissing(id: string) {
    clearTimeout(this.missing.get(id));
    this.missing.delete(id);
  }

  private mediaState(): MediaState {
    const { audio, video, screen } = this.media.state;
    return { audio, video, screen };
  }

  /** Sends the right tracks to peers, and tells the room what they are. */
  private syncMedia() {
    const { micTrack, cameraTrack, screenTrack } = this.media.state;
    // The screen takes the camera's place while sharing. Stopping puts the
    // camera back, or nothing if it was turned off in the meantime.
    this.mesh.setTracks({ audio: micTrack, video: screenTrack ?? cameraTrack });

    const next = this.mediaState();
    const { audio, video, screen } = this.sentMedia;
    if (next.audio === audio && next.video === video && next.screen === screen) return;
    if (this.state.status.phase !== "joined") return;
    this.sentMedia = next;
    this.socket.emit("media:update", next);
  }

  private finish(status: RoomStatus) {
    if (this.closed) return;
    for (const cleanup of this.cleanups.splice(0)) cleanup();
    for (const id of [...this.missing.keys()]) this.clearMissing(id);
    this.mesh.close();
    if (status.phase !== "left") this.media.stop();
    this.patch({ status, participants: [] });
  }
}
