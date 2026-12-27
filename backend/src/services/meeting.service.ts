import type { Types } from "mongoose";
import { generateMeetingCode } from "../lib/code.js";
import { AppError, conflict, forbidden, gone, notFound } from "../lib/errors.js";
import { logger } from "../lib/logger.js";
import { Interview } from "../models/Interview.js";
import { Meeting, type MeetingDoc } from "../models/Meeting.js";
import { PairProgrammingSession } from "../models/PairProgrammingSession.js";
import { User, type UserDoc } from "../models/User.js";
import { closeRoom, presence, toUser } from "../sockets/hub.js";
import type {
  Admission,
  JoinRequest,
  MeetingPreview,
  MeetingRole,
  MeetingSummary,
  Page,
  PublicUser,
} from "../types/contracts.js";
import type { CreateMeetingInput, ListMeetingsInput } from "../validation/schemas.js";
import { stopTimer } from "./interview.service.js";
import { loadPublicUsers, toPublicUser } from "./user.service.js";

const LIVE = ["waiting", "active"] as const;
const ABANDONED_AFTER_MS = 10 * 60 * 1000;
const UNUSED_AFTER_MS = 24 * 60 * 60 * 1000;
const MAX_PEOPLE_PER_MEETING = 100;

const DEFAULTS = {
  meeting: { title: "Untitled meeting", isPrivate: false, maxParticipants: 4 },
  pair: { title: "Pair programming session", isPrivate: false, maxParticipants: 2 },
  // One interviewer, one candidate: anyone else in the room would be a second
  // "candidate" as far as authorization is concerned.
  interview: { title: "Technical interview", isPrivate: true, maxParticipants: 2 },
} as const;

type HasId = { _id: Types.ObjectId };

export const isHost = (meeting: MeetingDoc, user: HasId) => meeting.host.equals(user._id);
export const isLive = (meeting: MeetingDoc) =>
  meeting.status === "waiting" || meeting.status === "active";

const entryFor = (meeting: MeetingDoc, user: HasId) =>
  meeting.participants.find((entry) => entry.user.equals(user._id));

export function roleOf(meeting: MeetingDoc, user: HasId): MeetingRole {
  if (meeting.type === "interview") return isHost(meeting, user) ? "interviewer" : "candidate";
  return isHost(meeting, user) ? "host" : "participant";
}

/* --------------------------------- Views --------------------------------- */

function preview(
  meeting: MeetingDoc,
  viewer: HasId,
  lookup: (id: Types.ObjectId) => PublicUser,
): MeetingPreview {
  return {
    code: meeting.code,
    title: meeting.title,
    type: meeting.type,
    status: meeting.status,
    isPrivate: meeting.isPrivate,
    maxParticipants: meeting.maxParticipants,
    host: lookup(meeting.host),
    isHost: isHost(meeting, viewer),
    admission: (entryFor(meeting, viewer)?.admission ?? "none") as Admission,
    scheduledFor: meeting.scheduledFor?.toISOString() ?? null,
    startedAt: meeting.startedAt?.toISOString() ?? null,
    endedAt: meeting.endedAt?.toISOString() ?? null,
    createdAt: meeting.createdAt.toISOString(),
  };
}

export async function toPreview(meeting: MeetingDoc, viewer: HasId) {
  return preview(meeting, viewer, await loadPublicUsers([meeting.host]));
}

export async function toSummaries(meetings: MeetingDoc[], viewer: HasId): Promise<MeetingSummary[]> {
  const joined = (meeting: MeetingDoc) =>
    meeting.participants.filter((entry) => entry.joinedAt).map((entry) => entry.user);
  const lookup = await loadPublicUsers(meetings.flatMap((m) => [m.host, ...joined(m)]));
  return meetings.map((meeting) => ({
    ...preview(meeting, viewer, lookup),
    participants: joined(meeting).map(lookup),
    durationSeconds:
      meeting.startedAt && meeting.endedAt
        ? Math.round((meeting.endedAt.getTime() - meeting.startedAt.getTime()) / 1000)
        : null,
  }));
}

/* --------------------------------- Access -------------------------------- */

export async function findMeeting(code: string): Promise<MeetingDoc> {
  const meeting = await Meeting.findOne({ code });
  if (!meeting) throw notFound("No meeting has that ID. Check the link or ask the host.");
  return meeting;
}

/** Members can read a meeting's content. Holding the link alone is not enough. */
export function isMember(meeting: MeetingDoc, user: HasId) {
  if (isHost(meeting, user)) return true;
  const entry = entryFor(meeting, user);
  if (entry?.admission !== "admitted") return false;
  return isLive(meeting) || entry.joinedAt !== null;
}

export async function requireMember(code: string, user: HasId) {
  const meeting = await findMeeting(code);
  if (!isMember(meeting, user)) throw forbidden("Only people in this meeting can see that.");
  return meeting;
}

export async function requireHost(code: string, user: HasId) {
  const meeting = await findMeeting(code);
  if (!isHost(meeting, user)) throw forbidden("Only the host can do that.");
  return meeting;
}

export function assertLive(meeting: MeetingDoc) {
  if (!isLive(meeting)) throw gone("This meeting has ended.");
}

/* -------------------------------- Commands ------------------------------- */

export async function createMeeting(user: UserDoc, input: CreateMeetingInput) {
  const defaults = DEFAULTS[input.type];
  const isInterview = input.type === "interview";
  const fields = {
    title: input.title || (isInterview && input.position) || defaults.title,
    type: input.type,
    host: user._id,
    isPrivate: input.isPrivate ?? defaults.isPrivate,
    maxParticipants: isInterview ? 2 : (input.maxParticipants ?? defaults.maxParticipants),
    scheduledFor: input.scheduledFor ?? null,
    participants: [{ user: user._id, admission: "admitted" as const }],
  };

  const insert = () => Meeting.create({ ...fields, code: generateMeetingCode() });
  const meeting = await insert().catch((error) => {
    if (error?.code === 11000) return insert();
    throw error;
  });

  if (input.type === "pair") await PairProgrammingSession.create({ meeting: meeting._id });
  if (isInterview) {
    await Interview.create({
      meeting: meeting._id,
      interviewer: user._id,
      position: input.position ?? "",
      durationMinutes: input.durationMinutes ?? 45,
      questions: (input.questions ?? []).map((text) => ({ text })),
    });
  }
  return meeting;
}

/** Asks to be let in. Public rooms admit at once, private rooms ask the host. */
export async function requestToJoin(user: UserDoc, code: string): Promise<MeetingDoc> {
  const meeting = await findMeeting(code);
  assertLive(meeting);
  if (entryFor(meeting, user)) return meeting;
  if (meeting.participants.length >= MAX_PEOPLE_PER_MEETING) {
    throw conflict("too_many_requests_to_join", "Too many people have asked to join this meeting.");
  }

  const admission = meeting.isPrivate ? "pending" : "admitted";
  await Meeting.updateOne(
    { _id: meeting._id, "participants.user": { $ne: user._id } },
    { $push: { participants: { user: user._id, admission } } },
  );
  if (admission === "pending") toUser(meeting.host.toString())?.emit("requests:changed", { code });
  return findMeeting(code);
}

export async function listJoinRequests(meeting: MeetingDoc): Promise<JoinRequest[]> {
  const pending = meeting.participants.filter((entry) => entry.admission === "pending");
  const lookup = await loadPublicUsers(pending.map((entry) => entry.user));
  return pending.map((entry) => ({
    user: lookup(entry.user),
    requestedAt: entry.requestedAt.toISOString(),
  }));
}

export async function decideJoinRequest(meeting: MeetingDoc, userId: string, admit: boolean) {
  const admission = admit ? "admitted" : "denied";
  const result = await Meeting.updateOne(
    { _id: meeting._id, participants: { $elemMatch: { user: userId, admission: "pending" } } },
    { $set: { "participants.$.admission": admission } },
  );
  if (result.matchedCount === 0) throw notFound("That request is no longer waiting.");
  toUser(userId)?.emit("meeting:admission", { code: meeting.code, admission });
  toUser(meeting.host.toString())?.emit("requests:changed", { code: meeting.code });
}

/**
 * Admits a PairSpace user by email and rings them if they are online. Says
 * nothing about whether the account exists, so it can't be used to probe emails.
 */
export async function inviteByEmail(meeting: MeetingDoc, host: UserDoc, email: string) {
  assertLive(meeting);
  const invitee = await User.findOne({ email });
  if (!invitee || invitee._id.equals(host._id)) return;

  const updated = await Meeting.updateOne(
    { _id: meeting._id, "participants.user": invitee._id },
    { $set: { "participants.$.admission": "admitted" } },
  );
  if (updated.matchedCount === 0) {
    await Meeting.updateOne(
      { _id: meeting._id, "participants.user": { $ne: invitee._id } },
      { $push: { participants: { user: invitee._id, admission: "admitted" } } },
    );
  }

  const target = toUser(invitee._id.toString());
  target?.emit("meeting:admission", { code: meeting.code, admission: "admitted" });
  target?.emit("call:incoming", {
    meeting: { code: meeting.code, title: meeting.title, type: meeting.type },
    from: toPublicUser(host),
  });
}

export async function endMeeting(meeting: MeetingDoc) {
  const ended = await Meeting.findOneAndUpdate(
    { _id: meeting._id, status: { $in: LIVE } },
    { $set: { status: "ended", endedAt: new Date(), emptySince: null } },
    { returnDocument: "after" },
  );
  if (!ended) throw gone("This meeting has already ended.");
  if (ended.type === "interview") await stopTimer(ended._id);
  closeRoom(ended.code, "host_ended");
  return ended;
}

/* --------------------------------- Lists --------------------------------- */

export async function listMeetings(
  user: UserDoc,
  { scope, type, cursor, limit }: ListMeetingsInput,
): Promise<Page<MeetingSummary>> {
  const mine =
    scope === "open"
      ? { user: user._id, admission: "admitted" }
      : { user: user._id, joinedAt: { $ne: null } };
  const meetings = await Meeting.find({
    participants: { $elemMatch: mine },
    status: scope === "open" ? { $in: LIVE } : "ended",
    ...(type && { type }),
    ...(cursor && { _id: { $lt: cursor } }),
  })
    .sort({ _id: -1 })
    .limit(limit + 1);

  const page = meetings.slice(0, limit);
  return {
    items: await toSummaries(page, user),
    nextCursor: meetings.length > limit ? page[page.length - 1]!._id.toString() : null,
  };
}

/* ----------------------------- Room lifecycle ---------------------------- */

/** Records that someone is entering, or explains why they can't. */
export async function enterRoom(user: UserDoc, code: string): Promise<MeetingDoc> {
  const now = new Date();
  await Meeting.updateOne(
    { code, participants: { $elemMatch: { user: user._id, admission: "admitted", joinedAt: null } } },
    { $set: { "participants.$.joinedAt": now } },
  );
  await Meeting.updateOne(
    {
      code,
      status: "waiting",
      startedAt: null,
      participants: { $elemMatch: { user: user._id, admission: "admitted" } },
    },
    { $set: { startedAt: now } },
  );
  const meeting = await Meeting.findOneAndUpdate(
    {
      code,
      status: { $in: LIVE },
      participants: { $elemMatch: { user: user._id, admission: "admitted" } },
    },
    { $set: { status: "active", emptySince: null } },
    { returnDocument: "after" },
  );
  if (meeting) return meeting;

  assertLive(await findMeeting(code));
  throw new AppError(403, "not_admitted", "The host hasn't let you in yet.");
}

export const markRoomEmpty = (code: string) =>
  Meeting.updateOne({ code, status: "active" }, { $set: { emptySince: new Date() } });

/** Ends rooms everyone walked away from and expires ones nobody ever used. */
export async function sweepMeetings(now = Date.now()) {
  const active = await Meeting.find({ status: "active" }, "code emptySince type");
  const activeCodes = new Set(active.map((meeting) => meeting.code));

  for (const meeting of active) {
    if (presence.isOccupied(meeting.code)) {
      if (meeting.emptySince) {
        await Meeting.updateOne({ _id: meeting._id }, { $set: { emptySince: null } });
      }
    } else if (!meeting.emptySince) {
      // The server restarted while people were inside and nobody came back.
      await markRoomEmpty(meeting.code);
    } else if (now - meeting.emptySince.getTime() > ABANDONED_AFTER_MS) {
      await Meeting.updateOne(
        { _id: meeting._id, status: "active", emptySince: meeting.emptySince },
        { $set: { status: "ended", endedAt: meeting.emptySince, emptySince: null } },
      );
      if (meeting.type === "interview") await stopTimer(meeting._id);
      closeRoom(meeting.code, "abandoned");
      logger.info({ code: meeting.code }, "Ended an abandoned meeting");
    }
  }

  for (const code of presence.codes()) {
    if (!activeCodes.has(code) && !(await Meeting.exists({ code, status: "active" }))) {
      closeRoom(code, "abandoned");
    }
  }

  const cutoff = new Date(now - UNUSED_AFTER_MS);
  await Meeting.updateMany(
    {
      status: "waiting",
      $or: [
        { scheduledFor: null, createdAt: { $lt: cutoff } },
        { scheduledFor: { $ne: null, $lt: cutoff } },
      ],
    },
    { $set: { status: "expired" } },
  );
}

