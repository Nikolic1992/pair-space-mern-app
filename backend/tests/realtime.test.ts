import { io as connect } from "socket.io-client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  type TestServer,
  emit,
  joinRoom,
  once,
  startTestServer,
  stays,
} from "./support/harness.js";

let server: TestServer;
beforeAll(async () => {
  server = await startTestServer();
});
afterAll(() => server?.stop());

async function room(body: object = {}, guests: string[] = ["bob"]) {
  const { code } = (await server.as("alice").post("/meetings").send(body).expect(201)).body;
  for (const name of guests) await server.as(name).post(`/meetings/${code}/join`).expect(200);
  return code as string;
}

const offer = { type: "offer", session: "s1", round: 1, sdp: "v=0", fresh: true };

describe("connection", () => {
  it("refuses sockets without a valid token", async () => {
    const socket = connect(server.url, { auth: { token: "bad" }, reconnection: false });
    const error: any = await once(socket, "connect_error");
    expect(error.data.code).toBe("unauthorized");
    socket.disconnect();
  });
});

describe("rooms", () => {
  it("tells the newcomer who is there, and tells the others about the newcomer", async () => {
    const code = await room();
    const alice = await server.as("alice").socket();
    const bob = await server.as("bob").socket();
    const first = await joinRoom(alice, code);
    expect(first.data).toMatchObject({ participants: [], self: { role: "host" } });
    const announced = once(alice, "participant:joined");
    const second = await joinRoom(bob, code);
    expect(second.data.participants).toEqual([expect.objectContaining({ name: "Alice" })]);
    expect(await announced).toMatchObject({ name: "Bob", role: "participant", online: true });

    const left = once(alice, "participant:left");
    await emit(bob, "meeting:leave");
    expect(await left).toEqual({ userId: await server.as("bob").id() });
  });

  it("gives simultaneous joiners a strict order, so exactly one makes the offer", async () => {
    for (let round = 0; round < 5; round++) {
      const code = await room();
      const [alice, bob] = await Promise.all([
        server.as("alice").socket(),
        server.as("bob").socket(),
      ]);
      const [a, b] = await Promise.all([joinRoom(alice, code), joinRoom(bob, code)]);
      expect(a.data.participants.length + b.data.participants.length).toBe(1);
    }
  });

  it("refuses strangers, pending guests, full rooms and ended meetings", async () => {
    const code = await room({ maxParticipants: 2 }, ["bob", "carol"]);
    const [alice, bob, carol, eve] = await Promise.all(
      ["alice", "bob", "carol", "eve"].map((name) => server.as(name).socket()),
    );
    expect(await joinRoom(eve!, code)).toMatchObject({ ok: false, code: "not_admitted" });
    await joinRoom(alice!, code);
    await joinRoom(bob!, code);
    expect(await joinRoom(carol!, code)).toMatchObject({ ok: false, code: "meeting_full" });
    await emit(bob!, "meeting:leave");
    expect(await joinRoom(carol!, code)).toMatchObject({ ok: true });

    const secret = await room({ isPrivate: true });
    expect(await joinRoom(bob!, secret)).toMatchObject({ ok: false, code: "not_admitted" });

    const ended = Promise.all([once(alice!, "meeting:ended"), once(carol!, "meeting:ended")]);
    await server.as("alice").post(`/meetings/${code}/end`).expect(200);
    expect((await ended)[0]).toEqual({ code, reason: "host_ended" });
    expect(await joinRoom(bob!, code)).toMatchObject({ ok: false, code: "meeting_ended" });
  });

  it("does not seat someone who left while their join was still in progress", async () => {
    const code = await room();
    const bob = await server.as("bob").socket();
    const joining = joinRoom(bob, code);
    await emit(bob, "meeting:leave");
    expect(await joining).toMatchObject({ ok: false, code: "superseded" });
    const alice = await server.as("alice").socket();
    expect((await joinRoom(alice, code)).data.participants).toEqual([]);
  });

  it("moves a duplicate join to the newer tab without freeing the seat", async () => {
    const code = await room();
    const alice = await server.as("alice").socket();
    const [oldTab, newTab] = [await server.as("bob").socket(), await server.as("bob").socket()];
    await joinRoom(alice, code);
    await joinRoom(oldTab, code, "connection-old");
    const replaced = once(oldTab, "meeting:replaced");
    const rejoined = once(alice, "participant:joined");
    await joinRoom(newTab, code, "connection-new");
    await replaced;
    expect((await rejoined).connectionId).toBe("connection-new");
    const noDeparture = stays(alice, "participant:left");
    oldTab.disconnect();
    expect(await noDeparture).toBe(true);
  });

  it("holds the seat through a network drop, but frees it when the tab closes", async () => {
    const code = await room();
    const alice = await server.as("alice").socket();
    const bob = await server.as("bob").socket();
    await joinRoom(alice, code);
    await joinRoom(bob, code);
    const offline = once(alice, "participant:status");
    bob.io.engine.close(); // the transport dies with no goodbye
    expect((await offline).online).toBe(false);
    const back = await server.as("bob").socket();
    const online = once(alice, "participant:joined");
    await joinRoom(back, code);
    expect(await online).toMatchObject({ online: true, connectionId: "connection-1" });
    const left = once(alice, "participant:left");
    back.disconnect();
    await left;
  });
});

describe("signaling", () => {
  it("relays only inside a room and stamps the real sender", async () => {
    const code = await room();
    const [alice, bob, eve] = await Promise.all(
      ["alice", "bob", "eve"].map((name) => server.as(name).socket()),
    );
    const [aliceId, bobId] = [await server.as("alice").id(), await server.as("bob").id()];
    await joinRoom(alice!, code);
    await joinRoom(bob!, code);

    const received = once(alice!, "webrtc:signal");
    bob!.emit("webrtc:signal", { to: aliceId, from: "someone-else", signal: offer } as never);
    expect(await received).toEqual({ from: bobId, signal: offer });

    const quiet = stays(alice!, "webrtc:signal");
    eve!.emit("webrtc:signal", { to: aliceId, signal: offer } as never);
    bob!.emit("webrtc:signal", { to: aliceId, signal: { type: "bogus" } } as never);
    expect(await quiet).toBe(true);
  });
});

describe("chat", () => {
  it("delivers, persists, and takes the sender from the session", async () => {
    const code = await room();
    const alice = await server.as("alice").socket();
    const bob = await server.as("bob").socket();
    await joinRoom(alice, code);
    expect(await emit(bob, "chat:send", { body: "hi" })).toMatchObject({ code: "forbidden" });
    await joinRoom(bob, code);

    const received = once(alice, "chat:message");
    const sent = await emit(bob, "chat:send", { body: "  <b>hi</b>\u0000 ", sender: "alice" });
    expect(sent.data).toMatchObject({ body: "<b>hi</b>", sender: { name: "Bob" } });
    expect(await received).toEqual(sent.data);

    expect((await emit(bob, "chat:send", { body: "   " })).ok).toBe(false);
    expect((await emit(bob, "chat:send", { body: "x".repeat(2001) })).ok).toBe(false);

    const history = await server.as("alice").get(`/meetings/${code}/messages`).expect(200);
    expect(history.body.items).toEqual([sent.data]);
  });

  it("throttles floods", async () => {
    const code = await room();
    const alice = await server.as("alice").socket();
    await joinRoom(alice, code);
    const results = await Promise.all(
      Array.from({ length: 20 }, (_, i) => emit(alice, "chat:send", { body: `m${i}` })),
    );
    expect(results.filter((result) => result.code === "rate_limited")).toHaveLength(5);
  });
});

describe("pair workspace", () => {
  it("rejects stale notes instead of overwriting newer ones", async () => {
    const code = await room({ type: "pair" });
    const alice = await server.as("alice").socket();
    const bob = await server.as("bob").socket();
    await joinRoom(alice, code);
    await joinRoom(bob, code);
    const pushed = once(bob, "notes:updated");
    const first = await emit(alice, "notes:update", { text: "A", baseVersion: 0 });
    expect(first.data).toEqual({ accepted: true, notes: { text: "A", version: 1 } });
    expect(await pushed).toEqual({ text: "A", version: 1 });
    const stale = await emit(bob, "notes:update", { text: "B", baseVersion: 0 });
    expect(stale.data).toEqual({ accepted: false, notes: { text: "A", version: 1 } });
  });

  it("shares snippets verbatim and lets only the author or host remove them", async () => {
    const code = await room({ type: "pair", maxParticipants: 3 }, ["bob", "carol"]);
    const alice = await server.as("alice").socket();
    await joinRoom(alice, code);
    const changed = once(alice, "snippets:changed");
    const source = "  if (a < b) {\n\treturn;\n  }\n";
    const path = `/meetings/${code}/pair/snippets`;
    const { body } = await server
      .as("bob")
      .post(path)
      .send({ title: "Guard", language: "typescript", code: source })
      .expect(201);
    await changed;
    expect(body.snippets[0]).toMatchObject({ code: source, author: { name: "Bob" } });
    await server.as("carol").delete(`${path}/${body.snippets[0].id}`).expect(403);
    await server.as("eve").get(`/meetings/${code}/pair`).expect(403);
    await server.as("alice").delete(`${path}/${body.snippets[0].id}`).expect(200);
  });
});
