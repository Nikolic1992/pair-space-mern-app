import type { PeerSignal } from "@contracts";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PeerMesh, type PeerStatus } from "@/lib/peer-mesh";

type Track = { kind: string; stop: () => void };
class FakeStream {
  constructor(private tracks: Track[] = []) {}
  getTracks = () => this.tracks;
}

let network = true;
const connections: FakeConnection[] = [];

/** Follows the real signaling state machine. Connects once both sides are described. */
class FakeConnection {
  signalingState = "stable";
  connectionState = "new";
  localDescription: { type: string; sdp: string } | null = null;
  remoteDescription: { type: string; sdp: string } | null = null;
  onconnectionstatechange: (() => void) | null = null;
  onicecandidate = null;
  ontrack = null;
  replaced = 0;
  private transceivers: ReturnType<FakeConnection["makeTransceiver"]>[] = [];
  private offers = 0;

  constructor() {
    connections.push(this);
  }
  private makeTransceiver(kind: string) {
    const sender = {
      track: null as unknown,
      replaceTrack: async (track: unknown) => {
        this.replaced++;
        sender.track = track;
      },
    };
    return { sender, receiver: { track: { kind } }, direction: "sendrecv" };
  }
  addTransceiver(input: string | Track) {
    this.transceivers.push(this.makeTransceiver(typeof input === "string" ? input : input.kind));
  }
  getTransceivers = () => this.transceivers;
  createOffer = async () => ({ type: "offer", sdp: `offer-${++this.offers}` });
  createAnswer = async () => ({ type: "answer", sdp: `answer-to-${this.remoteDescription!.sdp}` });
  addIceCandidate = async () => {};
  async setLocalDescription(description: { type: string; sdp: string }) {
    this.localDescription = description;
    this.signalingState = description.type === "offer" ? "have-local-offer" : "stable";
    if (description.type === "answer") this.settle();
  }
  async setRemoteDescription(description: { type: string; sdp: string }) {
    if (description.type === "answer") {
      expect(description.sdp).toBe(`answer-to-${this.localDescription!.sdp}`);
    }
    this.remoteDescription = description;
    this.signalingState = description.type === "offer" ? "have-remote-offer" : "stable";
    if (this.transceivers.length === 0) ["audio", "video"].forEach((k) => this.addTransceiver(k));
    if (description.type === "answer") this.settle();
  }
  private settle() {
    if (network) this.go("connected");
  }
  go(state: string) {
    this.connectionState = state;
    this.onconnectionstatechange?.();
  }
  close() {
    this.connectionState = "closed";
  }
}

/** Two meshes joined by a wire that can be inspected or intercepted. */
function pair() {
  const wire: { from: string; signal: PeerSignal }[] = [];
  const status: Record<string, PeerStatus[]> = { alice: [], bob: [] };
  let filter: (from: string, signal: PeerSignal) => boolean = () => true;
  const meshes: Record<string, PeerMesh> = {};
  const make = (me: string, other: string) =>
    new PeerMesh({
      iceServers: [],
      send: (_to, signal) => {
        wire.push({ from: me, signal });
        if (filter(me, signal)) queueMicrotask(() => meshes[other]!.handleSignal(me, signal));
      },
      onChange: (_id, change) => {
        if (change.status) status[me]!.push(change.status);
      },
    });
  meshes.alice = make("alice", "bob");
  meshes.bob = make("bob", "alice");
  return {
    alice: meshes.alice,
    bob: meshes.bob,
    wire,
    status,
    intercept: (next: typeof filter) => (filter = next),
    types: () => wire.map(({ from, signal }) => `${from}:${signal.type}`),
  };
}
const settle = () => vi.advanceTimersByTimeAsync(5);

beforeEach(() => {
  network = true;
  connections.length = 0;
  vi.useFakeTimers();
  vi.stubGlobal("RTCPeerConnection", FakeConnection);
  vi.stubGlobal("MediaStream", FakeStream);
});
afterEach(() => vi.useRealTimers());

describe("PeerMesh", () => {
  it("connects with exactly one offer and one answer", async () => {
    const { alice, wire, status, types } = pair();
    alice.connect("bob");
    await settle();
    expect(types()).toEqual(["alice:offer", "bob:answer"]);
    expect(status.alice!.at(-1)).toBe("connected");
    expect(status.bob!.at(-1)).toBe("connected");
    await vi.advanceTimersByTimeAsync(60_000);
    expect(wire).toHaveLength(2); // and leaves a healthy call alone
  });

  it("switches tracks without renegotiating", async () => {
    const { alice, types } = pair();
    alice.connect("bob");
    await settle();
    alice.setTracks({ audio: null, video: { kind: "video" } as MediaStreamTrack });
    await settle();
    expect(connections[0]!.replaced).toBe(1);
    expect(types()).toHaveLength(2);
  });

  it("waits out a short blip, then restarts ICE on the same connection", async () => {
    const { alice, types } = pair();
    alice.connect("bob");
    await settle();
    connections[0]!.go("disconnected");
    await vi.advanceTimersByTimeAsync(2_000);
    expect(types()).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(1_500);
    expect(types().slice(2)).toEqual(["alice:offer", "bob:answer"]);
    expect(connections).toHaveLength(2);
  });

  it("lets the answering side ask for the restart", async () => {
    const { alice, status, types } = pair();
    alice.connect("bob");
    await settle();
    connections[1]!.go("failed");
    await settle();
    expect(types().slice(2)).toEqual(["bob:restart", "alice:offer", "bob:answer"]);
    expect(status.bob!.at(-1)).toBe("connected");
  });

  it("never applies an answer to a newer offer than it was made for", async () => {
    const { alice, bob, wire, intercept, status } = pair();
    intercept((_from, signal) => signal.type !== "answer");
    alice.connect("bob");
    await settle();
    const late = wire.find(({ signal }) => signal.type === "answer")!;
    intercept(() => true);
    alice.retry("bob"); // sends offer 2
    alice.handleSignal("bob", late.signal); // the answer to offer 1 shows up now
    await settle();
    // FakeConnection throws if the two are ever mismatched.
    expect(status.alice!.at(-1)).toBe("connected");
    bob.close();
  });

  it("starts over when the other side has lost the connection", async () => {
    const { alice, bob, types, status } = pair();
    alice.connect("bob");
    await settle();
    bob.remove("alice");
    connections[0]!.go("failed");
    await settle();
    expect(types().slice(2)).toEqual(["alice:offer", "bob:reset", "alice:offer", "bob:answer"]);
    expect(status.alice!.at(-1)).toBe("connected");
  });

  it("settles on one connection when both sides offer at once", async () => {
    const { alice, bob, status } = pair();
    alice.connect("bob");
    bob.connect("alice");
    await settle();
    expect(status.alice!.at(-1)).toBe("connected");
    expect(status.bob!.at(-1)).toBe("connected");
    expect(connections.filter((pc) => pc.connectionState !== "closed")).toHaveLength(2);
  });

  it("reports failure after bounded attempts, and can be retried by hand", async () => {
    const { alice, wire, status } = pair();
    network = false;
    alice.connect("bob");
    await vi.advanceTimersByTimeAsync(120_000);
    expect(status.alice!.at(-1)).toBe("failed");
    const sent = wire.length;
    await vi.advanceTimersByTimeAsync(120_000);
    expect(wire).toHaveLength(sent);
    network = true;
    alice.retry("bob");
    await settle();
    expect(status.alice!.at(-1)).toBe("connected");
  });

  it("closes everything and stays silent afterwards", async () => {
    const { alice, bob, wire } = pair();
    alice.connect("bob");
    await settle();
    alice.close();
    bob.close();
    const sent = wire.length;
    await vi.advanceTimersByTimeAsync(60_000);
    expect(wire).toHaveLength(sent);
    expect(connections.every((pc) => pc.connectionState === "closed")).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });
});
