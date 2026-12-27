import type { RequestHandler } from "express";
import { currentUser } from "../middleware/auth.middleware.js";
import { assertLive, requireMember } from "../services/meeting.service.js";
import { addSnippet, getPairSession, removeSnippet } from "../services/pair.service.js";
import { toRoom } from "../sockets/hub.js";
import { codeAndSnippetParams, codeParams, createSnippetBody } from "../validation/schemas.js";

export const getSession: RequestHandler = async (req, res) => {
  const meeting = await requireMember(codeParams.parse(req.params).code, currentUser(req));
  res.json(await getPairSession(meeting._id));
};

export const createSnippet: RequestHandler = async (req, res) => {
  const user = currentUser(req);
  const meeting = await requireMember(codeParams.parse(req.params).code, user);
  assertLive(meeting);
  await addSnippet(meeting, user, createSnippetBody.parse(req.body));
  toRoom(meeting.code)?.emit("snippets:changed");
  res.status(201).json(await getPairSession(meeting._id));
};

export const deleteSnippet: RequestHandler = async (req, res) => {
  const user = currentUser(req);
  const { code, snippetId } = codeAndSnippetParams.parse(req.params);
  const meeting = await requireMember(code, user);
  assertLive(meeting);
  await removeSnippet(meeting, user, snippetId);
  toRoom(code)?.emit("snippets:changed");
  res.json(await getPairSession(meeting._id));
};
