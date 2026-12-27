import type { RequestHandler } from "express";
import type { Env } from "../config/env.js";
import { isDbReady } from "../lib/db.js";
import type { IceConfig } from "../types/contracts.js";

export const health: RequestHandler = (_req, res) => {
  const ready = isDbReady();
  res.status(ready ? 200 : 503).json({
    status: ready ? "ok" : "starting",
    database: ready ? "connected" : "disconnected",
    uptimeSeconds: Math.round(process.uptime()),
  });
};

/** Served to signed-in users only, so TURN credentials stay out of the public bundle. */
export function iceConfig(env: Env): RequestHandler {
  const config: IceConfig = { iceServers: [], hasTurn: env.TURN_URL.length > 0 };
  if (env.STUN_URL.length > 0) config.iceServers.push({ urls: env.STUN_URL });
  if (config.hasTurn) {
    config.iceServers.push({
      urls: env.TURN_URL,
      username: env.TURN_USERNAME,
      credential: env.TURN_CREDENTIAL,
    });
  }
  return (_req, res) => {
    res.set("Cache-Control", "no-store").json(config);
  };
}
