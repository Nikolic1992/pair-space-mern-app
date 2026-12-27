import type { Types } from "mongoose";
import { logger } from "../lib/logger.js";
import { User, type UserDoc } from "../models/User.js";
import type { PublicUser, UserProfile } from "../types/contracts.js";
import type { AuthGateway, PersonName } from "./auth.service.js";

const PROFILE_TTL_MS = 60 * 60 * 1000;

/** Maps a verified Clerk id to our user, copying the profile from Clerk when it is stale. */
export async function resolveUser(auth: AuthGateway, clerkId: string): Promise<UserDoc> {
  const existing = await User.findOne({ clerkId });
  const isFresh = (user: UserDoc) =>
    user.firstName != null && Date.now() - user.syncedAt.getTime() < PROFILE_TTL_MS;
  if (existing && isFresh(existing)) return existing;

  try {
    const profile = await auth.fetchProfile(clerkId);
    const upsert = () =>
      User.findOneAndUpdate(
        { clerkId },
        { $set: { ...profile, syncedAt: new Date() } },
        { upsert: true, returnDocument: "after", setDefaultsOnInsert: true },
      ).orFail();
    // A new user's first REST call and socket connection arrive together, so
    // one of the two inserts can lose the race on the unique index.
    return await upsert().catch((error) => {
      if (error?.code === 11000) return upsert();
      throw error;
    });
  } catch (error) {
    if (!existing) throw error;
    logger.warn({ err: error }, "Could not refresh a profile from Clerk, using the stored copy");
    return existing;
  }
}

/** Clerk owns the name, so it is saved there first. */
export async function renameUser(auth: AuthGateway, user: UserDoc, name: PersonName) {
  await auth.updateName(user.clerkId, name);
  user.set({ ...name, name: `${name.firstName} ${name.lastName}` });
  await user.save();
}

export const toPublicUser = (user: {
  _id: Types.ObjectId;
  name: string;
  imageUrl: string;
}): PublicUser => ({ id: user._id.toString(), name: user.name, imageUrl: user.imageUrl });

export const toProfile = (user: UserDoc): UserProfile => ({
  ...toPublicUser(user),
  firstName: user.firstName ?? "",
  lastName: user.lastName ?? "",
  email: user.email,
  headline: user.headline,
  defaultLanguage: user.defaultLanguage,
  createdAt: user.createdAt.toISOString(),
});

const deletedUser = (id: string): PublicUser => ({ id, name: "Deleted user", imageUrl: "" });

/** Loads many users at once and returns a lookup that never fails. */
export async function loadPublicUsers(ids: Iterable<Types.ObjectId | string>) {
  const unique = [...new Set([...ids].map(String))];
  const users = await User.find({ _id: { $in: unique } }, "name imageUrl").lean();
  const byId = new Map(users.map((user) => [user._id.toString(), toPublicUser(user)]));
  return (id: Types.ObjectId | string) => byId.get(String(id)) ?? deletedUser(String(id));
}
