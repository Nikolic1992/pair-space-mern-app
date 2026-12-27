import { setTimeout as sleep } from "node:timers/promises";
import mongoose from "mongoose";
import { logger } from "./logger.js";

export const isDbReady = () => mongoose.connection.readyState === 1;

/**
 * Keeps trying until MongoDB answers. The HTTP server is already listening at
 * this point, so the host sees an open port and /api/health reports why the
 * instance is not ready, instead of the process silently restarting forever.
 */
export async function connectDb(uri: string, signal?: AbortSignal) {
  for (let attempt = 1; !signal?.aborted; attempt++) {
    try {
      await mongoose.connect(uri, { serverSelectionTimeoutMS: 8000 });
      // Mongoose's automatic index build gives up if the first connection is
      // slow. The unique indexes matter for correctness, so build them here.
      await Promise.all(Object.values(mongoose.models).map((model) => model.createIndexes()));
      logger.info("MongoDB connected");
      return;
    } catch (error) {
      logger.error(
        { attempt, reason: error instanceof Error ? error.message : String(error) },
        "MongoDB connection failed. Check MONGODB_URI and the Atlas Network Access list",
      );
      await sleep(Math.min(attempt * 2000, 15_000), undefined, { signal }).catch(() => {});
    }
  }
}
