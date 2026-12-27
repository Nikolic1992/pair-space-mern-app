import { AppError } from "../lib/errors.js";
import { logger } from "../lib/logger.js";
import { enterRoom, findMeeting, markRoomEmpty, roleOf } from "../services/meeting.service.js";
import { toPublicUser } from "../services/user.service.js";
import type { RoomParticipant } from "../types/contracts.js";
import { socketSchemas } from "../validation/schemas.js";
import { guarded } from "./guard.js";
import { type AppSocket, presence, roomChannel, toRoom } from "./hub.js";

function announceDeparture(code: string, userId: string) {
  toRoom(code)?.emit("participant:left", { userId });
  if (presence.isOccupied(code)) return;
  markRoomEmpty(code).catch((error) => logger.error({ err: error, code }, "markRoomEmpty failed"));
}

export function registerRoomHandlers(socket: AppSocket) {
  const user = socket.data.user;
  const userId = user._id.toString();

  const leaveCurrentRoom = () => {
    const { code } = socket.data;
    if (!code) return;
    socket.data.code = null;
    void socket.leave(roomChannel(code));
    if (presence.leave(code, userId, socket.id)) announceDeparture(code, userId);
  };

  socket.on(
    "meeting:join",
    guarded(socket, socketSchemas.join, 10, async ({ code, connectionId, media }) => {
      const attempt = ++socket.data.attempt;
      if (socket.data.code && socket.data.code !== code) leaveCurrentRoom();

      const { maxParticipants } = await findMeeting(code);
      if (!presence.reserve(code, userId, maxParticipants)) {
        throw new AppError(409, "meeting_full", "This meeting is full.");
      }

      let self: RoomParticipant;
      try {
        const meeting = await enterRoom(user, code);
        self = {
          ...toPublicUser(user),
          role: roleOf(meeting, user),
          connectionId,
          online: true,
          media,
        };
      } catch (error) {
        presence.release(code, userId);
        throw error;
      }
      if (!socket.connected || attempt !== socket.data.attempt) {
        presence.release(code, userId);
        if (!presence.isOccupied(code)) await markRoomEmpty(code);
        throw new AppError(499, "superseded", "This join was cancelled.");
      }

      // Everything from here to the acknowledgement is synchronous. That gives
      // joins a strict order: of any two people, exactly one sees the other in
      // this list, and that one makes the WebRTC offer.
      const others = presence.list(code).filter((participant) => participant.id !== userId);
      const displaced = presence.join(code, self, socket.id);
      if (displaced) {
        const old = socket.nsp.sockets.get(displaced);
        if (old) {
          old.data.code = null;
          void old.leave(roomChannel(code));
          old.emit("meeting:replaced");
        }
      }
      socket.data.code = code;
      void socket.join(roomChannel(code));
      socket.to(roomChannel(code)).emit("participant:joined", self);
      return { self, participants: others };
    }),
  );

  socket.on("meeting:leave", (ack) => {
    socket.data.attempt++;
    leaveCurrentRoom();
    if (typeof ack === "function") ack({ ok: true, data: undefined });
  });

  socket.on(
    "media:update",
    guarded(socket, socketSchemas.media, 40, (media) => {
      const { code } = socket.data;
      const seat = code ? presence.get(code, userId) : undefined;
      if (!code || !seat || seat.socketId !== socket.id) return;
      seat.participant.media = media;
      socket.to(roomChannel(code)).emit("media:updated", { userId, media });
    }),
  );

  socket.on(
    "webrtc:signal",
    guarded(socket, socketSchemas.signal, 600, ({ to, signal }) => {
      const { code } = socket.data;
      // Relayed only between two people seated in the same room.
      const target = code ? presence.get(code, to) : undefined;
      if (!target) return;
      socket.nsp.to(target.socketId).emit("webrtc:signal", { from: userId, signal });
    }),
  );

  socket.on("disconnect", (reason) => {
    const { code } = socket.data;
    if (!code) return;
    // The tab closed or signed out: free the seat now. Anything else may be a
    // network blip, so hold the seat for a while.
    if (reason === "client namespace disconnect") return leaveCurrentRoom();
    if (presence.suspend(code, userId, socket.id, () => announceDeparture(code, userId))) {
      toRoom(code)?.emit("participant:status", { userId, online: false });
    }
  });
}
