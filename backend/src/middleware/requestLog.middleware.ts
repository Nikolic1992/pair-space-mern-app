import type { RequestHandler } from "express";
import { logger } from "../lib/logger.js";

/** Method, path, status and time. Never headers, query strings or bodies. */
export const requestLog: RequestHandler = (req, res, next) => {
  const startedAt = performance.now();
  const { method, path } = req;
  res.on("finish", () => {
    if (path === "/api/health") return;
    logger.info({ method, path, status: res.statusCode, ms: Math.round(performance.now() - startedAt) }, "request");
  });
  next();
};
