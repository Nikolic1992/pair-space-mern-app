import type { z } from "zod";
import { AppError } from "../lib/errors.js";
import { logger } from "../lib/logger.js";
import { toAppError } from "../middleware/error.middleware.js";
import type { Ack } from "../types/contracts.js";
import type { AppSocket } from "./hub.js";

/** Allows `limit` calls in any window of `windowMs`. */
export function createThrottle(limit: number, windowMs = 10_000) {
  let count = 0;
  let resetAt = 0;
  return () => {
    const now = Date.now();
    if (now >= resetAt) {
      count = 0;
      resetAt = now + windowMs;
    }
    return ++count <= limit;
  };
}

/** Wraps an event handler with throttling, validation and error reporting. */
export function guarded<Schema extends z.ZodType, Result>(
  socket: AppSocket,
  schema: Schema,
  limit: number,
  run: (input: z.output<Schema>) => Promise<Result> | Result,
) {
  const allow = createThrottle(limit);
  return async (payload: unknown, ack?: Ack<Result>) => {
    const reply = typeof ack === "function" ? ack : undefined;
    try {
      if (!allow()) throw new AppError(429, "rate_limited", "Slow down a little.");
      const data = await run(schema.parse(payload));
      reply?.({ ok: true, data });
    } catch (error) {
      const { status, code, message } = toAppError(error);
      if (status >= 500) logger.error({ err: error, socket: socket.id }, "Socket handler failed");
      reply?.({ ok: false, code, message });
    }
  };
}
