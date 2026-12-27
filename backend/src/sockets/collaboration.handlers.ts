import { forbidden } from "../lib/errors.js";
import { assertLive, findMeeting } from "../services/meeting.service.js";
import { postMessage } from "../services/message.service.js";
import { updateNotes } from "../services/pair.service.js";
import { socketSchemas } from "../validation/schemas.js";
import { guarded } from "./guard.js";
import { type AppSocket, roomChannel } from "./hub.js";

/** Being seated in the room is the authorization for everything below. */
async function currentMeeting(socket: AppSocket) {
  if (!socket.data.code) throw forbidden("Join the meeting first.");
  const meeting = await findMeeting(socket.data.code);
  assertLive(meeting);
  return meeting;
}

export function registerCollaborationHandlers(socket: AppSocket) {
  socket.on(
    "chat:send",
    guarded(socket, socketSchemas.chat, 15, async ({ body }) => {
      const meeting = await currentMeeting(socket);
      const message = await postMessage(meeting._id, socket.data.user, body);
      socket.to(roomChannel(meeting.code)).emit("chat:message", message);
      return message;
    }),
  );

  socket.on(
    "notes:update",
    guarded(socket, socketSchemas.notes, 60, async ({ text, baseVersion }) => {
      const meeting = await currentMeeting(socket);
      const result = await updateNotes(meeting._id, text, baseVersion);
      if (result.accepted) {
        socket.to(roomChannel(meeting.code)).emit("notes:updated", result.notes);
      }
      return result;
    }),
  );
}
