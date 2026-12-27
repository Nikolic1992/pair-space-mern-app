import type { Server as HttpServer } from "node:http";
import { Server } from "socket.io";
import type { Env } from "../config/env.js";
import { assertDbReady, toAppError } from "../middleware/error.middleware.js";
import type { AuthGateway } from "../services/auth.service.js";
import { resolveUser } from "../services/user.service.js";
import { registerCollaborationHandlers } from "./collaboration.handlers.js";
import { type AppServer, setHubServer, userChannel } from "./hub.js";
import { registerRoomHandlers } from "./room.handlers.js";

export function createSocketServer(httpServer: HttpServer, env: Env, auth: AuthGateway) {
  const io: AppServer = new Server(httpServer, {
    cors: { origin: env.CLIENT_URL },
    // Large enough for an SDP offer or a full page of notes, and no more.
    maxHttpBufferSize: 300_000,
    pingInterval: 10_000,
    pingTimeout: 10_000,
  });
  setHubServer(io);

  io.use(async (socket, next) => {
    try {
      assertDbReady();
      const token: unknown = socket.handshake.auth.token;
      const clerkId = await auth.verify(typeof token === "string" ? token : undefined);
      socket.data.user = await resolveUser(auth, clerkId);
      socket.data.code = null;
      socket.data.attempt = 0;
      next();
    } catch (error) {
      const { code, message } = toAppError(error);
      next(Object.assign(new Error(message), { data: { code } }));
    }
  });

  io.on("connection", (socket) => {
    void socket.join(userChannel(socket.data.user._id.toString()));
    registerRoomHandlers(socket);
    registerCollaborationHandlers(socket);
  });

  return io;
}
