import type { Request, RequestHandler } from "express";
import { currentUser } from "../middleware/auth.middleware.js";
import * as interviews from "../services/interview.service.js";
import { assertLive, requireMember } from "../services/meeting.service.js";
import { toRoom } from "../sockets/hub.js";
import { codeParams, feedbackBody, timerBody, updateInterviewBody } from "../validation/schemas.js";

async function loadAsInterviewer(req: Request) {
  const user = currentUser(req);
  const meeting = await requireMember(codeParams.parse(req.params).code, user);
  return { user, meeting, interview: await interviews.requireInterviewer(meeting._id, user) };
}

/**
 * Tells the room that something changed, without saying what. Each client then
 * fetches its own view, so private fields can't leak through a broadcast.
 */
const announce = (code: string) => toRoom(code)?.emit("interview:changed");

export const get: RequestHandler = async (req, res) => {
  const user = currentUser(req);
  const meeting = await requireMember(codeParams.parse(req.params).code, user);
  res.json(await interviews.viewInterview(await interviews.findInterview(meeting._id), user));
};

export const update: RequestHandler = async (req, res) => {
  const { user, meeting, interview } = await loadAsInterviewer(req);
  const input = updateInterviewBody.parse(req.body);
  await interviews.updateInterview(interview, input);
  const { privateNotes: _private, ...shared } = input;
  if (Object.keys(shared).length > 0) announce(meeting.code);
  res.json(await interviews.viewInterview(interview, user));
};

export const timer: RequestHandler = async (req, res) => {
  const { user, meeting, interview } = await loadAsInterviewer(req);
  assertLive(meeting);
  await interviews.controlTimer(interview, timerBody.parse(req.body).action);
  announce(meeting.code);
  res.json(await interviews.viewInterview(interview, user));
};

export const feedback: RequestHandler = async (req, res) => {
  const { user, interview } = await loadAsInterviewer(req);
  await interviews.saveFeedback(interview, user, feedbackBody.parse(req.body));
  res.json(await interviews.viewInterview(interview, user));
};
