import type { RequestHandler } from "express";
import { z } from "zod";
import { currentUser } from "../middleware/auth.middleware.js";
import * as meetings from "../services/meeting.service.js";
import { listMessages } from "../services/message.service.js";
import {
  codeAndUserParams,
  codeParams,
  createMeetingBody,
  decisionBody,
  inviteBody,
  listMeetingsQuery,
  objectId,
} from "../validation/schemas.js";

export const create: RequestHandler = async (req, res) => {
  const user = currentUser(req);
  const meeting = await meetings.createMeeting(user, createMeetingBody.parse(req.body));
  res.status(201).json(await meetings.toPreview(meeting, user));
};

export const list: RequestHandler = async (req, res) => {
  res.json(await meetings.listMeetings(currentUser(req), listMeetingsQuery.parse(req.query)));
};

/** Safe for anyone holding the link: it carries no participants or content. */
export const lookup: RequestHandler = async (req, res) => {
  const { code } = codeParams.parse(req.params);
  res.json(await meetings.toPreview(await meetings.findMeeting(code), currentUser(req)));
};

export const summary: RequestHandler = async (req, res) => {
  const user = currentUser(req);
  const meeting = await meetings.requireMember(codeParams.parse(req.params).code, user);
  const [result] = await meetings.toSummaries([meeting], user);
  res.json(result);
};

export const join: RequestHandler = async (req, res) => {
  const user = currentUser(req);
  const meeting = await meetings.requestToJoin(user, codeParams.parse(req.params).code);
  res.json(await meetings.toPreview(meeting, user));
};

export const end: RequestHandler = async (req, res) => {
  const user = currentUser(req);
  const meeting = await meetings.requireHost(codeParams.parse(req.params).code, user);
  res.json(await meetings.toPreview(await meetings.endMeeting(meeting), user));
};

export const invite: RequestHandler = async (req, res) => {
  const user = currentUser(req);
  const meeting = await meetings.requireHost(codeParams.parse(req.params).code, user);
  await meetings.inviteByEmail(meeting, user, inviteBody.parse(req.body).email);
  res.status(202).end();
};

export const listRequests: RequestHandler = async (req, res) => {
  const meeting = await meetings.requireHost(codeParams.parse(req.params).code, currentUser(req));
  res.json(await meetings.listJoinRequests(meeting));
};

export const decideRequest: RequestHandler = async (req, res) => {
  const { code, userId } = codeAndUserParams.parse(req.params);
  const meeting = await meetings.requireHost(code, currentUser(req));
  await meetings.decideJoinRequest(meeting, userId, decisionBody.parse(req.body).admit);
  res.status(204).end();
};

const messagesQuery = z.object({ cursor: objectId.optional() });

export const messages: RequestHandler = async (req, res) => {
  const meeting = await meetings.requireMember(codeParams.parse(req.params).code, currentUser(req));
  res.json(await listMessages(meeting._id, messagesQuery.parse(req.query).cursor));
};
