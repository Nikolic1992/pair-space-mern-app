import { createServer } from "node:http";
import mongoose from "mongoose";
import { createApp } from "./app.js";
import { type Env, parseEnv } from "./config/env.js";
import { connectDb, isDbReady } from "./lib/db.js";
import { logger } from "./lib/logger.js";
import { createClerkGateway } from "./services/auth.service.js";
import { sweepMeetings } from "./services/meeting.service.js";
import { createSocketServer } from "./sockets/index.js";

const SWEEP_INTERVAL_MS = 60_000;
const SHUTDOWN_TIMEOUT_MS = 10_000;

let env: Env;
try {
  env = parseEnv(process.env);
} catch (error) {
  logger.fatal((error as Error).message);
  process.exit(1);
}

const auth = createClerkGateway(env);
const httpServer = createServer(createApp(env, auth));
const io = createSocketServer(httpServer, env, auth);
const shutdown = new AbortController();

httpServer.on("error", (error) => {
  logger.fatal({ err: error }, "HTTP server failed");
  process.exit(1);
});
httpServer.listen(env.PORT, "0.0.0.0", () => {
  logger.info({ port: env.PORT, env: env.NODE_ENV, allowedOrigins: env.CLIENT_URL }, "Listening");
  if (env.NODE_ENV === "production" && env.TURN_URL.length === 0) {
    logger.warn("TURN is not configured. Calls will fail for people on restrictive networks");
  }
});
void connectDb(env.MONGODB_URI, shutdown.signal);

const sweeper = setInterval(() => {
  if (!isDbReady()) return;
  sweepMeetings().catch((error) => logger.error({ err: error }, "Meeting sweep failed"));
}, SWEEP_INTERVAL_MS);

async function stop(signal: string) {
  if (shutdown.signal.aborted) return;
  shutdown.abort();
  logger.info({ signal }, "Shutting down");
  clearInterval(sweeper);
  setTimeout(() => process.exit(1), SHUTDOWN_TIMEOUT_MS).unref();
  // Closes the HTTP server too. Clients reconnect to the next instance.
  await io.close();
  await mongoose.disconnect();
  process.exit(0);
}

process.on("SIGTERM", () => void stop("SIGTERM"));
process.on("SIGINT", () => void stop("SIGINT"));
process.on("unhandledRejection", (reason) => logger.error({ err: reason }, "Unhandled rejection"));
process.on("uncaughtException", (error) => {
  logger.fatal({ err: error }, "Uncaught exception");
  process.exit(1);
});
