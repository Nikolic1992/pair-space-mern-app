import type { Types } from "mongoose";
import { Message, type MessageDoc } from "../models/Message.js";
import type { UserDoc } from "../models/User.js";
import type { ChatMessage, Page, PublicUser } from "../types/contracts.js";
import { loadPublicUsers, toPublicUser } from "./user.service.js";

const PAGE_SIZE = 100;

const toMessage = (message: MessageDoc, sender: PublicUser): ChatMessage => ({
  id: message._id.toString(),
  sender,
  body: message.body,
  createdAt: message.createdAt.toISOString(),
});

export async function postMessage(meetingId: Types.ObjectId, sender: UserDoc, body: string) {
  const message = await Message.create({ meeting: meetingId, sender: sender._id, body });
  return toMessage(message, toPublicUser(sender));
}

/** Newest page first. Items inside a page read oldest to newest. */
export async function listMessages(
  meetingId: Types.ObjectId,
  cursor?: string,
): Promise<Page<ChatMessage>> {
  const found = await Message.find({ meeting: meetingId, ...(cursor && { _id: { $lt: cursor } }) })
    .sort({ _id: -1 })
    .limit(PAGE_SIZE + 1);
  const page = found.slice(0, PAGE_SIZE);
  const lookup = await loadPublicUsers(page.map((message) => message.sender));
  return {
    items: page.map((message) => toMessage(message, lookup(message.sender))).reverse(),
    nextCursor: found.length > PAGE_SIZE ? page[page.length - 1]!._id.toString() : null,
  };
}
