import { createSign, generateKeyPairSync } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import { type Socket, io as connect } from "socket.io-client";
import request from "supertest";
import { createApp } from "../../src/app.js";
import { parseEnv } from "../../src/config/env.js";
import { connectDb } from "../../src/lib/db.js";
import { type ClerkProfile, type PersonName, createClerkGateway } from "../../src/services/auth.service.js";
import { createSocketServer } from "../../src/sockets/index.js";
import type {
  Ack,
  ClientToServerEvents,
  ServerToClientEvents,
} from "../../src/types/contracts.js";

const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
export const ORIGIN = "http://localhost:5173";

const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");

/** Clerk marks session tokens with this category and refuses JWTs without it. */
const SESSION = "cl_B7d4PD111AAA";

/** Mints a token shaped like a Clerk session token, signed with the test key. */
export function signToken(clerkId: string, overrides: Record<string, unknown> = {}, key = privateKey, cat = SESSION) {
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    iss: "https://test.clerk.accounts.dev",
    sub: clerkId,
    sid: `sess_${clerkId}`,
    azp: ORIGIN,
    iat: now - 5,
    nbf: now - 5,
    exp: now + 3600,
    ...overrides,
  };
  const header = { alg: "RS256", typ: "JWT", kid: "ins_test", cat };
  const content = `${encode(header)}.${encode(payload)}`;
  return `${content}.${createSign("RSA-SHA256").update(content).sign(key, "base64url")}`;
}

/** Names saved during the tests, in place of Clerk's own storage. */
const savedNames = new Map<string, PersonName>();

/** Everyone has a full name, except people called "nameless…". */
const profileOf = (clerkId: string): ClerkProfile => {
  const name = clerkId.replace(/^user_/, "");
  const shown = name[0]!.toUpperCase() + name.slice(1);
  const saved = savedNames.get(clerkId);
  const isNameless = !saved && name.startsWith("nameless");
  return {
    name: saved ? `${saved.firstName} ${saved.lastName}` : shown,
    firstName: isNameless ? "" : (saved?.firstName ?? shown),
    lastName: isNameless ? "" : (saved?.lastName ?? "Tester"),
    email: `${name}@example.com`,
    imageUrl: "",
  };
};

/**
 * The real app on a real port with a real MongoDB. Tokens go through Clerk's
 * own verifier. Only the call to Clerk's user API is replaced.
 */
export async function startTestServer(port = 0, origin = ORIGIN, requestsPerMinute?: number) {
  const mongo = await MongoMemoryServer.create({
    // Antivirus scans can make the first launch of mongod slow on Windows.
    instance: { launchTimeout: 50_000 },
  });
  const env = parseEnv({
    NODE_ENV: "test",
    CLIENT_URL: origin,
    MONGODB_URI: mongo.getUri("pairspace"),
    CLERK_SECRET_KEY: "sk_test_unused",
    CLERK_JWT_KEY: publicKey.export({ type: "spki", format: "pem" }).toString(),
    STUN_URL: "",
  });
  const auth = {
    ...createClerkGateway(env),
    fetchProfile: async (clerkId: string) => profileOf(clerkId),
    updateName: async (clerkId: string, name: PersonName) => {
      savedNames.set(clerkId, name);
    },
  };
  await connectDb(env.MONGODB_URI);

  const httpServer = createServer(createApp(env, auth, requestsPerMinute));
  const io = createSocketServer(httpServer, env, auth);
  await new Promise<void>((resolve) => httpServer.listen(port, resolve));
  const url = `http://localhost:${(httpServer.address() as AddressInfo).port}`;
  const sockets: Socket[] = [];

  return {
    url,
    as(name: string) {
      const token = signToken(`user_${name}`);
      const send = (method: "get" | "post" | "patch" | "put" | "delete") => (path: string) =>
        request(url)[method](`/api${path}`).set("Authorization", `Bearer ${token}`);
      return {
        get: send("get"),
        post: send("post"),
        patch: send("patch"),
        put: send("put"),
        delete: send("delete"),
        id: async () => (await send("get")("/users/me")).body.id as string,
        async socket() {
          const socket: Socket<ServerToClientEvents, ClientToServerEvents> = connect(url, {
            auth: { token },
            forceNew: true,
            reconnection: false,
          });
          sockets.push(socket as Socket);
          await once(socket, "connect");
          return socket;
        },
      };
    },
    /** Cuts a user's sockets without a goodbye, like a lost network. */
    dropConnections(name: string) {
      const mine = [...io.sockets.sockets.values()].filter(
        (socket) => socket.data.user.clerkId === `user_${name}`,
      );
      for (const socket of mine) socket.conn.close();
      return mine.length;
    },
    async stop() {
      for (const socket of sockets) socket.disconnect();
      await io.close();
      await mongoose.disconnect();
      await mongo.stop();
    },
  };
}

export type TestServer = Awaited<ReturnType<typeof startTestServer>>;
export type TestSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

/** Resolves with the next event of that name, or rejects after two seconds. */
export function once(socket: TestSocket, event: string): Promise<any> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`No "${event}" within 2s`)), 2000);
    socket.once(event as never, ((value: unknown) => {
      clearTimeout(timer);
      resolve(value);
    }) as never);
  });
}

/** True if the event does not arrive within a short window. */
export const stays = (socket: TestSocket, event: string) =>
  Promise.race([
    new Promise<boolean>((resolve) => socket.once(event as never, (() => resolve(false)) as never)),
    new Promise<boolean>((resolve) => setTimeout(() => resolve(true), 250)),
  ]);

type AckResult = Parameters<Ack<any>>[0];

export const emit = (socket: TestSocket, event: string, payload?: unknown): Promise<any> =>
  new Promise<AckResult>((resolve) => {
    const args = payload === undefined ? [resolve] : [payload, resolve];
    (socket as Socket).emit(event, ...args);
  });

export const MEDIA = { audio: true, video: true, screen: false };
export const joinRoom = (socket: TestSocket, code: string, connectionId = "connection-1") =>
  emit(socket, "meeting:join", { code, connectionId, media: MEDIA });
