import type { IceServer, PeerSignal } from "@contracts";

export type PeerStatus = "connecting" | "connected" | "reconnecting" | "failed";

export interface OutgoingTracks {
  audio: MediaStreamTrack | null;
  video: MediaStreamTrack | null;
}

interface MeshOptions {
  iceServers: IceServer[];
  send: (to: string, signal: PeerSignal) => void;
  onChange: (peerId: string, change: { stream?: MediaStream; status?: PeerStatus }) => void;
}

interface Peer {
  id: string;
  /** Names this RTCPeerConnection on both ends. */
  session: string;
  pc: RTCPeerConnection;
  /** The side that offered. Only it creates offers, so offers never collide. */
  initiator: boolean;
  stream: MediaStream;
  /** Candidates that arrived before the remote description. */
  queued: RTCIceCandidateInit[];
  /** Serializes async SDP steps. */
  work: Promise<void>;
  timer?: ReturnType<typeof setTimeout>;
  attempts: number;
  /** Offers made so far on this connection. */
  round: number;
  wasConnected: boolean;
}

/** How long "disconnected" may last before we act. It often heals by itself. */
const DISCONNECT_GRACE_MS = 3_000;
/** How long one attempt may take before the next. */
const ATTEMPT_TIMEOUT_MS = 10_000;
/** After this many ICE restarts, start over with a new connection. */
const RESTARTS_BEFORE_REBUILD = 2;
const MAX_ATTEMPTS = 5;

/**
 * One RTCPeerConnection per other participant.
 *
 * Every connection carries exactly one audio and one video transceiver from
 * the start, even with no camera. Muting, switching devices and screen sharing
 * are then all `replaceTrack` calls, which never need renegotiation.
 */
export class PeerMesh {
  private peers = new Map<string, Peer>();
  private tracks: OutgoingTracks = { audio: null, video: null };

  constructor(private readonly options: MeshOptions) {}

  has = (peerId: string) => this.peers.has(peerId);

  /** Starts a new connection to someone, replacing any existing one. */
  connect(peerId: string, attempts = 0) {
    const peer = this.create(peerId, crypto.randomUUID(), true, attempts);
    for (const kind of ["audio", "video"] as const) {
      peer.pc.addTransceiver(this.tracks[kind] ?? kind, { direction: "sendrecv" });
    }
    this.offer(peer, { fresh: true });
  }

  handleSignal(from: string, signal: PeerSignal) {
    const known = this.peers.get(from);
    const peer = known?.session === signal.session ? known : undefined;

    switch (signal.type) {
      case "offer":
        return this.onOffer(from, signal, known, peer);
      case "answer":
        if (peer) {
          this.enqueue(peer, async () => {
            // An answer to an offer we have since replaced would corrupt the call.
            if (signal.round !== peer.round) return;
            if (peer.pc.signalingState !== "have-local-offer") return;
            await peer.pc.setRemoteDescription({ type: "answer", sdp: signal.sdp });
            await this.flushCandidates(peer);
          });
        }
        return;
      case "candidate":
        if (peer) {
          this.enqueue(peer, async () => {
            if (peer.pc.remoteDescription) await peer.pc.addIceCandidate(signal.candidate);
            else peer.queued.push(signal.candidate);
          });
        }
        return;
      case "restart":
        if (peer?.initiator) this.offer(peer, { iceRestart: true });
        else if (!known) this.connect(from);
        return;
      case "reset":
        if (peer?.initiator) this.connect(from, peer.attempts);
        return;
    }
  }

  /** Swaps what we send to everyone. Never renegotiates. */
  setTracks(tracks: OutgoingTracks) {
    this.tracks = tracks;
    for (const peer of this.peers.values()) void this.applyTracks(peer);
  }

  /** Tries one failed connection again, on the user's request. */
  retry(peerId: string) {
    const peer = this.peers.get(peerId);
    if (!peer) return;
    peer.attempts = 0;
    this.recover(peer);
  }

  /** Signaling is back after an outage. Repair whatever broke meanwhile. */
  retryBroken() {
    for (const peer of this.peers.values()) {
      if (peer.pc.connectionState !== "connected") this.retry(peer.id);
    }
  }

  remove(peerId: string) {
    const peer = this.peers.get(peerId);
    if (!peer) return;
    this.peers.delete(peerId);
    clearTimeout(peer.timer);
    peer.pc.onicecandidate = null;
    peer.pc.ontrack = null;
    peer.pc.onconnectionstatechange = null;
    for (const track of peer.stream.getTracks()) track.stop();
    peer.pc.close();
  }

  close() {
    for (const id of [...this.peers.keys()]) this.remove(id);
  }

  /* ------------------------------ Internals ------------------------------ */

  private create(id: string, session: string, initiator: boolean, attempts = 0): Peer {
    const wasConnected = this.peers.get(id)?.wasConnected ?? false;
    this.remove(id);

    const pc = new RTCPeerConnection({ iceServers: this.options.iceServers });
    const peer: Peer = {
      id,
      session,
      pc,
      initiator,
      stream: new MediaStream(),
      queued: [],
      work: Promise.resolve(),
      attempts,
      round: 0,
      wasConnected,
    };
    this.peers.set(id, peer);

    pc.onicecandidate = ({ candidate }) => {
      if (!candidate) return;
      const { sdpMid, sdpMLineIndex, usernameFragment } = candidate;
      this.options.send(id, {
        type: "candidate",
        session,
        candidate: { candidate: candidate.candidate, sdpMid, sdpMLineIndex, usernameFragment },
      });
    };
    pc.ontrack = ({ track }) => {
      // A new stream object each time, so React sees that it changed.
      peer.stream = new MediaStream([...peer.stream.getTracks(), track]);
      this.options.onChange(id, { stream: peer.stream });
    };
    pc.onconnectionstatechange = () => this.onStateChange(peer);

    this.options.onChange(id, {
      stream: peer.stream,
      status: wasConnected ? "reconnecting" : "connecting",
    });
    this.arm(peer, ATTEMPT_TIMEOUT_MS);
    return peer;
  }

  private onOffer(
    from: string,
    signal: Extract<PeerSignal, { type: "offer" }>,
    known: Peer | undefined,
    matching: Peer | undefined,
  ) {
    let peer = matching;
    if (!peer) {
      if (!signal.fresh) {
        this.options.send(from, { type: "reset", session: signal.session });
        return;
      }
      // Both sides offered at once. Both apply this rule, so one offer survives.
      const collided = known?.initiator && !known.pc.remoteDescription;
      if (collided && known.session < signal.session) return;
      peer = this.create(from, signal.session, false);
    }

    const target = peer;
    this.enqueue(target, async () => {
      const { pc } = target;
      await pc.setRemoteDescription({ type: "offer", sdp: signal.sdp });
      for (const transceiver of pc.getTransceivers()) transceiver.direction = "sendrecv";
      await this.applyTracks(target);
      await pc.setLocalDescription(await pc.createAnswer());
      this.options.send(from, {
        type: "answer",
        session: target.session,
        round: signal.round,
        sdp: pc.localDescription!.sdp,
      });
      await this.flushCandidates(target);
    });
  }

  private offer(peer: Peer, { fresh = false, iceRestart = false }) {
    this.enqueue(peer, async () => {
      await peer.pc.setLocalDescription(await peer.pc.createOffer({ iceRestart }));
      this.options.send(peer.id, {
        type: "offer",
        session: peer.session,
        round: ++peer.round,
        sdp: peer.pc.localDescription!.sdp,
        fresh,
      });
    });
  }

  private async applyTracks(peer: Peer) {
    await Promise.all(
      peer.pc.getTransceivers().map(async ({ sender, receiver }) => {
        const track = this.tracks[receiver.track.kind as keyof OutgoingTracks];
        if (sender.track !== track) await sender.replaceTrack(track);
      }),
    ).catch((error) => {
      if (this.isCurrent(peer)) console.warn("Could not switch the outgoing track", error);
    });
  }

  private async flushCandidates(peer: Peer) {
    for (const candidate of peer.queued.splice(0)) await peer.pc.addIceCandidate(candidate);
  }

  private onStateChange(peer: Peer) {
    switch (peer.pc.connectionState) {
      case "connected":
        clearTimeout(peer.timer);
        peer.attempts = 0;
        peer.wasConnected = true;
        this.options.onChange(peer.id, { status: "connected" });
        return;
      case "disconnected":
        this.options.onChange(peer.id, { status: "reconnecting" });
        this.arm(peer, DISCONNECT_GRACE_MS);
        return;
      case "failed":
        this.recover(peer);
        return;
    }
  }

  private arm(peer: Peer, delay: number) {
    clearTimeout(peer.timer);
    peer.timer = setTimeout(() => this.recover(peer), delay);
  }

  /** Escalates: ICE restart, then a new connection, then give up and say so. */
  private recover(peer: Peer) {
    if (!this.isCurrent(peer)) return;
    clearTimeout(peer.timer);
    if (++peer.attempts > MAX_ATTEMPTS) {
      this.options.onChange(peer.id, { status: "failed" });
      return;
    }
    this.options.onChange(peer.id, { status: peer.wasConnected ? "reconnecting" : "connecting" });
    this.arm(peer, ATTEMPT_TIMEOUT_MS);
    if (!peer.initiator) {
      this.options.send(peer.id, { type: "restart", session: peer.session });
    } else if (peer.attempts > RESTARTS_BEFORE_REBUILD) {
      this.connect(peer.id, peer.attempts);
    } else {
      this.offer(peer, { iceRestart: true });
    }
  }

  private isCurrent = (peer: Peer) => this.peers.get(peer.id) === peer;

  private enqueue(peer: Peer, step: () => Promise<void>) {
    peer.work = peer.work.then(async () => {
      if (!this.isCurrent(peer)) return;
      try {
        await step();
      } catch (error) {
        // Closing mid-step rejects too. Only a live connection is worth a
        // warning, and its attempt timer will retry.
        if (this.isCurrent(peer)) console.warn("WebRTC negotiation step failed", error);
      }
    });
  }
}
