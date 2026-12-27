import { generateKeyPairSync } from "node:crypto";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Meeting } from "../src/models/Meeting.js";
import { User } from "../src/models/User.js";
import { sweepMeetings } from "../src/services/meeting.service.js";
import { type TestServer, joinRoom, once, signToken, startTestServer } from "./support/harness.js";

let server: TestServer;
beforeAll(async () => {
  server = await startTestServer();
});
afterAll(() => server?.stop());

const create = async (name: string, body: object = {}) =>
  (await server.as(name).post("/meetings").send(body).expect(201)).body;

describe("authentication", () => {
  const me = (token: string) =>
    request(server.url).get("/api/users/me").set("Authorization", `Bearer ${token}`);

  it("rejects missing, forged, expired and foreign tokens", async () => {
    await request(server.url).get("/api/users/me").expect(401);
    await me("nonsense").expect(401);
    const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
    await me(signToken("user_eve", {}, privateKey)).expect(401);
    await me(signToken("user_eve", { exp: 1000, iat: 900, nbf: 900 })).expect(401);
    await me(signToken("user_eve", {}, undefined, "not-a-session")).expect(401);
    await me(signToken("user_eve", { azp: "https://evil.example" })).expect(401);
  });

  it("creates one user even when first requests arrive together", async () => {
    const ids = await Promise.all(Array.from({ length: 8 }, () => server.as("newcomer").id()));
    expect(new Set(ids).size).toBe(1);
  });

  it("ignores identity fields sent by the client", async () => {
    const id = await server.as("alice").id();
    const { body } = await server
      .as("alice")
      .patch("/users/me")
      .send({ headline: "Builder", clerkId: "user_bob", email: "x@y.z" })
      .expect(200);
    expect(body).toMatchObject({ id, headline: "Builder", email: "alice@example.com" });
  });
});

describe("http surface", () => {
  it("reports health without auth, and only allows the configured origin", async () => {
    const ok = await request(server.url).get("/api/health").set("Origin", "http://localhost:5173");
    expect(ok.status).toBe(200);
    expect(ok.headers["access-control-allow-origin"]).toBe("http://localhost:5173");
    const evil = await request(server.url).get("/api/health").set("Origin", "https://evil.example");
    expect(evil.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("returns useful errors for bad input", async () => {
    const alice = server.as("alice");
    await alice.post("/meetings").type("json").send("{oops").expect(400);
    const invalid = await alice.post("/meetings").send({ type: "party" }).expect(400);
    expect(invalid.body.error.fields).toHaveProperty("type");
    await alice.get("/meetings/not-a-code").expect(400);
    await alice.get("/meetings/bbbb-bbbb-bbbb").expect(404);
    await alice.get("/nope").expect(404);
    // An object where a string belongs must not reach a Mongo query.
    await alice.get("/meetings?cursor[$ne]=x").expect(200).expect((res) => {
      expect(res.body.items).toBeDefined();
    });
  });
});

describe("meetings", () => {
  it("creates with defaults per type and unique codes", async () => {
    const [meeting, pair, interview] = await Promise.all([
      create("alice"),
      create("alice", { type: "pair" }),
      create("alice", { type: "interview", maxParticipants: 6 }),
    ]);
    expect(meeting).toMatchObject({ isPrivate: false, status: "waiting", isHost: true });
    expect(pair.maxParticipants).toBe(2);
    expect(interview).toMatchObject({ isPrivate: true, maxParticipants: 2 });
    expect(new Set([meeting.code, pair.code, interview.code]).size).toBe(3);
  });

  it("lets anyone with the link into a public room, but asks the host for a private one", async () => {
    const open = await create("alice");
    const joined = await server.as("bob").post(`/meetings/${open.code}/join`).expect(200);
    expect(joined.body.admission).toBe("admitted");

    const closed = await create("alice", { isPrivate: true });
    const asked = await server.as("bob").post(`/meetings/${closed.code}/join`).expect(200);
    expect(asked.body.admission).toBe("pending");
    // Asking twice must not queue twice.
    await server.as("bob").post(`/meetings/${closed.code}/join`).expect(200);
    const requests = await server.as("alice").get(`/meetings/${closed.code}/requests`).expect(200);
    expect(requests.body).toHaveLength(1);

    const bobId = await server.as("bob").id();
    const path = `/meetings/${closed.code}/requests/${bobId}`;
    await server.as("bob").post(path).send({ admit: true }).expect(403);
    await server.as("alice").post(path).send({ admit: true }).expect(204);
    const after = await server.as("bob").get(`/meetings/${closed.code}`).expect(200);
    expect(after.body.admission).toBe("admitted");
  });

  it("only lets the host end it, once, and then nobody can join", async () => {
    const { code } = await create("alice");
    await server.as("bob").post(`/meetings/${code}/join`).expect(200);
    await server.as("bob").post(`/meetings/${code}/end`).expect(403);
    await server.as("alice").post(`/meetings/${code}/end`).expect(200);
    await server.as("alice").post(`/meetings/${code}/end`).expect(410);
    await server.as("carol").post(`/meetings/${code}/join`).expect(410);
  });

  it("invites by email without revealing whether the account exists", async () => {
    const { code } = await create("alice", { isPrivate: true });
    const bob = await server.as("bob").socket();
    const ringing = once(bob, "call:incoming");
    const alice = server.as("alice");
    const known = await alice.post(`/meetings/${code}/invites`).send({ email: "BOB@example.com" });
    const unknown = await alice.post(`/meetings/${code}/invites`).send({ email: "no@example.com" });
    expect([known.status, known.text]).toEqual([unknown.status, unknown.text]);
    expect(await ringing).toMatchObject({ meeting: { code }, from: { name: "Alice" } });
    const view = await server.as("bob").get(`/meetings/${code}`);
    expect(view.body.admission).toBe("admitted");
  });
});

describe("history", () => {
  it("lists ended meetings for the people who were in them, and nobody else", async () => {
    const { code } = await create("dana", { title: "Retro" });
    const dana = await server.as("dana").socket();
    expect(await joinRoom(dana, code)).toMatchObject({ ok: true });
    // Erin was let in but never came. Frank only knows the code.
    await server.as("erin").post(`/meetings/${code}/join`).expect(200);
    await server.as("dana").post(`/meetings/${code}/end`).expect(200);

    const mine = (await server.as("dana").get("/meetings?scope=history")).body.items;
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({ title: "Retro", status: "ended" });
    expect(mine[0].durationSeconds).toBeGreaterThanOrEqual(0);
    expect(mine[0].participants).toHaveLength(1);

    for (const name of ["erin", "frank"]) {
      expect((await server.as(name).get("/meetings?scope=history")).body.items).toHaveLength(0);
      await server.as(name).get(`/meetings/${code}/summary`).expect(403);
      await server.as(name).get(`/meetings/${code}/messages`).expect(403);
    }
  });

  it("pages through results without repeats", async () => {
    for (let i = 0; i < 5; i++) await create("paula", { title: `M${i}` });
    const seen: string[] = [];
    let cursor: string | null = "";
    do {
      const query = `/meetings?scope=open&limit=2${cursor ? `&cursor=${cursor}` : ""}`;
      const { body } = await server.as("paula").get(query);
      seen.push(...body.items.map((m: { title: string }) => m.title));
      cursor = body.nextCursor;
    } while (cursor);
    expect(seen).toEqual(["M4", "M3", "M2", "M1", "M0"]);
  });

  it("starts empty and then reflects real activity", async () => {
    const empty = (await server.as("gina").get("/users/me/dashboard")).body;
    expect(empty).toEqual({ live: [], upcoming: [], recent: [], activity: [] });
    const scheduledFor = new Date(Date.now() + 86_400_000).toISOString();
    await create("gina", { title: "Later", scheduledFor });
    await create("gina", { title: "Now" });
    const full = (await server.as("gina").get("/users/me/dashboard")).body;
    expect(full.upcoming.map((m: any) => m.title)).toEqual(["Later"]);
    expect(full.live.map((m: any) => m.title)).toEqual(["Now"]);
  });
});

describe("cleanup", () => {
  it("ends abandoned rooms at the time they emptied, and expires unused ones", async () => {
    const abandoned = await create("alice");
    const unused = await create("alice");
    const fresh = await create("alice");
    const emptySince = new Date(Date.now() - 11 * 60_000);
    await Meeting.updateOne(
      { code: abandoned.code },
      { $set: { status: "active", startedAt: new Date(Date.now() - 3_600_000), emptySince } },
    );
    await Meeting.collection.updateOne(
      { code: unused.code },
      { $set: { createdAt: new Date(Date.now() - 25 * 3_600_000) } },
    );
    await sweepMeetings();
    const status = async (code: string) => (await Meeting.findOne({ code }))!;
    expect(await status(abandoned.code)).toMatchObject({ status: "ended", endedAt: emptySince });
    expect((await status(unused.code)).status).toBe("expired");
    expect((await status(fresh.code)).status).toBe("waiting");
  });
});

describe("interviews", () => {
  it("never sends private notes, hidden questions or feedback to the candidate", async () => {
    const { code } = await create("alice", { type: "interview", questions: ["Q-hidden", "Q-shown"] });
    const path = `/meetings/${code}/interview`;
    const alice = server.as("alice");
    const bob = server.as("bob");
    await bob.get(path).expect(403);
    await bob.post(`/meetings/${code}/join`).expect(200);
    await bob.get(path).expect(403); // still pending
    await alice.post(`/meetings/${code}/requests/${await bob.id()}`).send({ admit: true });

    const { questions } = (await alice.get(path).expect(200)).body;
    questions[1].isRevealed = true;
    await alice.patch(path).send({ privateNotes: "SECRET", questions }).expect(200);
    await alice
      .put(`${path}/feedback`)
      .send({ technical: 4, problemSolving: 5, communication: 3, recommendation: "yes", summary: "SECRET" })
      .expect(200);

    const candidate = await bob.get(path).expect(200);
    expect(candidate.text).not.toMatch(/SECRET|Q-hidden|privateNotes|feedback/);
    expect(candidate.body.questions).toEqual([expect.objectContaining({ text: "Q-shown" })]);

    await bob.patch(path).send({ privateNotes: "x" }).expect(403);
    await bob.post(`${path}/timer`).send({ action: "start" }).expect(403);
    await bob.put(`${path}/feedback`).send({}).expect(403);

    const interviewer = (await alice.get(path)).body;
    expect(interviewer).toMatchObject({ privateNotes: "SECRET", feedback: { problemSolving: 5 } });
    // Question ids stay stable across edits.
    expect(interviewer.questions.map((q: any) => q.id)).toEqual(questions.map((q: any) => q.id));
  });

  it("runs the timer on the server", async () => {
    const { code } = await create("alice", { type: "interview" });
    const timer = (action: string) =>
      server.as("alice").post(`/meetings/${code}/interview/timer`).send({ action }).expect(200);
    expect((await timer("start")).body.timer.isRunning).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 1100));
    const paused = (await timer("pause")).body.timer;
    expect(paused).toMatchObject({ isRunning: false, elapsedSeconds: 1 });
    expect((await timer("reset")).body.timer.elapsedSeconds).toBe(0);
  });
});

describe("names", () => {
  it("are asked for once, saved to Clerk, and shown to others", async () => {
    const newcomer = server.as("nameless1");
    expect((await newcomer.get("/users/me").expect(200)).body).toMatchObject({ firstName: "", lastName: "" });
    for (const body of [{ firstName: "Ada" }, { firstName: "Ada", lastName: "  " }]) {
      await newcomer.put("/users/me/name").send(body).expect(400);
    }
    const full = { firstName: "Ada", lastName: "Lovelace", name: "Ada Lovelace" };
    await newcomer.put("/users/me/name").send({ firstName: " Ada ", lastName: "Lovelace" }).expect(200);

    // Still there after the next copy from Clerk.
    await User.updateOne({ clerkId: "user_nameless1" }, { syncedAt: new Date(0) });
    expect((await newcomer.get("/users/me")).body).toMatchObject(full);
    expect((await create("nameless1")).host.name).toBe("Ada Lovelace");
  });

  it("are fetched for accounts stored before names were asked for", async () => {
    await server.as("veteran").get("/users/me").expect(200);
    await User.updateOne({ clerkId: "user_veteran" }, { $unset: { firstName: 1, lastName: 1 } });
    expect((await server.as("veteran").get("/users/me")).body.lastName).toBe("Tester");
  });
});

// Last, because it uses up this address's allowance.
describe("request limit", () => {
  it("stops one address after 300 requests a minute, but never the health check", async () => {
    const statuses = new Set<number>();
    for (let sent = 0; sent < 300; sent += 50) {
      const batch = Array.from({ length: 51 }, () => request(server.url).get("/api/users/me"));
      for (const { status } of await Promise.all(batch)) statuses.add(status);
    }
    expect([...statuses].sort()).toEqual([401, 429]);
    await request(server.url).get("/api/health").expect(200);
  });
});
