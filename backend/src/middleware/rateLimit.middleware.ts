import type { Request } from "express";
import { rateLimit } from "express-rate-limit";
import type { ApiErrorBody } from "../types/contracts.js";

const body: ApiErrorBody = {
  error: { code: "rate_limited", message: "Too many requests. Wait a moment and try again." },
};
const base = { standardHeaders: "draft-8", legacyHeaders: false, message: body } as const;

/** Broad per-IP ceiling, applied before authentication. */
export const apiLimiter = (limit: number) => rateLimit({ ...base, windowMs: 60_000, limit });

/** Per-user ceiling for actions that create things or could be used to guess. */
export const sensitiveLimiter = (limit: number) =>
  rateLimit({
    ...base,
    windowMs: 60_000,
    limit,
    keyGenerator: (req: Request) => req.user?._id.toString() ?? "anonymous",
  });
