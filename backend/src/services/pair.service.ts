import type { Types } from "mongoose";
import { conflict, forbidden, notFound } from "../lib/errors.js";
import type { MeetingDoc } from "../models/Meeting.js";
import { PairProgrammingSession } from "../models/PairProgrammingSession.js";
import type { UserDoc } from "../models/User.js";
import type { PairSessionView, SharedNotes } from "../types/contracts.js";
import type { CreateSnippetInput } from "../validation/schemas.js";
import { loadPublicUsers } from "./user.service.js";

const MAX_SNIPPETS = 50;

const missing = () => notFound("This meeting has no pair programming workspace.");

export async function getPairSession(meetingId: Types.ObjectId): Promise<PairSessionView> {
  const session = await PairProgrammingSession.findOne({ meeting: meetingId });
  if (!session) throw missing();
  const lookup = await loadPublicUsers(session.snippets.map((snippet) => snippet.author));
  return {
    notes: { text: session.notes, version: session.notesVersion },
    snippets: session.snippets
      .map((snippet) => ({
        id: snippet._id.toString(),
        title: snippet.title,
        language: snippet.language,
        code: snippet.code,
        author: lookup(snippet.author),
        createdAt: snippet.createdAt.toISOString(),
      }))
      .reverse(),
  };
}

/**
 * Accepts an edit only if it was based on the current version. Otherwise the
 * caller gets the current notes back, merges, and tries again. Nobody's text
 * is ever silently overwritten.
 */
export async function updateNotes(
  meetingId: Types.ObjectId,
  text: string,
  baseVersion: number,
): Promise<{ accepted: boolean; notes: SharedNotes }> {
  const updated = await PairProgrammingSession.findOneAndUpdate(
    { meeting: meetingId, notesVersion: baseVersion },
    { $set: { notes: text }, $inc: { notesVersion: 1 } },
    { returnDocument: "after" },
  );
  const session = updated ?? (await PairProgrammingSession.findOne({ meeting: meetingId }));
  if (!session) throw missing();
  return {
    accepted: updated !== null,
    notes: { text: session.notes, version: session.notesVersion },
  };
}

export async function addSnippet(meeting: MeetingDoc, author: UserDoc, input: CreateSnippetInput) {
  const result = await PairProgrammingSession.updateOne(
    { meeting: meeting._id, [`snippets.${MAX_SNIPPETS - 1}`]: { $exists: false } },
    { $push: { snippets: { ...input, author: author._id } } },
  );
  if (result.matchedCount > 0) return;
  if (!(await PairProgrammingSession.exists({ meeting: meeting._id }))) throw missing();
  throw conflict("too_many_snippets", `A session can hold ${MAX_SNIPPETS} snippets.`);
}

export async function removeSnippet(meeting: MeetingDoc, user: UserDoc, snippetId: string) {
  const session = await PairProgrammingSession.findOne({ meeting: meeting._id });
  const snippet = session?.snippets.id(snippetId);
  if (!snippet) throw notFound("That snippet was already removed.");
  if (!snippet.author.equals(user._id) && !meeting.host.equals(user._id)) {
    throw forbidden("Only the author or the host can remove a snippet.");
  }
  await PairProgrammingSession.updateOne(
    { meeting: meeting._id },
    { $pull: { snippets: { _id: snippetId } } },
  );
}
