import type { Request, RequestHandler } from "express";
import { unauthorized } from "../lib/errors.js";
import type { UserDoc } from "../models/User.js";
import type { AuthGateway } from "../services/auth.service.js";
import { assertDbReady } from "./error.middleware.js";
import { resolveUser } from "../services/user.service.js";

declare module "express-serve-static-core" {
  interface Request {
    user?: UserDoc;
  }
}

/** Identity comes from the verified token and from nowhere else in the request. */
export const requireAuth =
  (auth: AuthGateway): RequestHandler =>
  async (req, _res, next) => {
    assertDbReady();
    const token = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
    req.user = await resolveUser(auth, await auth.verify(token));
    next();
  };

export function currentUser(req: Request): UserDoc {
  if (!req.user) throw unauthorized();
  return req.user;
}
