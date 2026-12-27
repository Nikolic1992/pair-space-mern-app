import type { Server, Socket } from "socket.io";
import type { UserDoc } from "../models/User.js";
import type {
  ClientToServerEvents,
  EndReason,
  ServerToClientEvents,
} from "../types/contracts.js";
import { PresenceRegistry } from "./presence.js";

export interface SocketData {
  user: UserDoc;
  /** The room this socket is seated in. */
  code: string | null;
  /** Bumped by every join and leave, so a slow join can tell it was overtaken. */
  attempt: number;
}

export type AppServer = Server<
  ClientToServerEvents,
  ServerToClientEvents,
  Record<string, never>,
  SocketData
>;
export type AppSocket = Socket<
  ClientToServerEvents,
  ServerToClientEvents,
  Record<string, never>,
  SocketData
>;

const RECONNECT_GRACE_MS = 20_000;

let io: AppServer | undefined;
export const presence = new PresenceRegistry(RECONNECT_GRACE_MS);

export const setHubServer = (server: AppServer) => {
  io = server;
};

export const roomChannel = (code: string) => `meeting:${code}`;
export const userChannel = (userId: string) => `user:${userId}`;

/** Lets REST handlers push events without knowing how sockets are set up. */
export const toRoom = (code: string) => io?.to(roomChannel(code));
export const toUser = (userId: string) => io?.to(userChannel(userId));

export function closeRoom(code: string, reason: EndReason) {
  toRoom(code)?.emit("meeting:ended", { code, reason });
  io?.in(roomChannel(code)).socketsLeave(roomChannel(code));
  presence.closeRoom(code);
}
