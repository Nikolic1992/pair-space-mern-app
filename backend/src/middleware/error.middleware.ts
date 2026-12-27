import type { ErrorRequestHandler, RequestHandler } from "express";
import { ZodError } from "zod";
import { AppError, notFound } from "../lib/errors.js";
import { isDbReady } from "../lib/db.js";
import { logger } from "../lib/logger.js";
import type { ApiErrorBody } from "../types/contracts.js";

const databaseUnavailable = () =>
  new AppError(503, "database_unavailable", "The service is starting up. Try again soon.");

/** Fails at once while MongoDB is away, instead of letting queries queue up. */
export function assertDbReady() {
  if (!isDbReady()) throw databaseUnavailable();
}

export function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error;
  if (error instanceof ZodError) {
    const fields = Object.fromEntries(
      error.issues.map((issue) => [issue.path.join(".") || "form", issue.message]),
    );
    return new AppError(400, "invalid_input", Object.values(fields)[0] ?? "Invalid input", fields);
  }
  // Raised by express.json() for malformed or oversized bodies.
  const status = (error as { status?: unknown } | null)?.status;
  if (status === 400) return new AppError(400, "invalid_json", "The request body isn't valid JSON.");
  if (status === 413) return new AppError(413, "too_large", "That's too much data at once.");
  if (!isDbReady()) return databaseUnavailable();
  return new AppError(500, "internal", "Something went wrong on our side. Try again.");
}

export const notFoundHandler: RequestHandler = () => {
  throw notFound("No such endpoint.");
};

export const errorHandler: ErrorRequestHandler = (error, req, res, next) => {
  if (res.headersSent) return next(error);
  const { status, code, message, fields } = toAppError(error);
  if (status >= 500) logger.error({ err: error, method: req.method, path: req.path }, message);
  res.status(status).json({ error: { code, message, fields } } satisfies ApiErrorBody);
};
