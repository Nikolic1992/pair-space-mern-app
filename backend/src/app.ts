import cors from "cors";
import express from "express";
import helmet from "helmet";
import type { Env } from "./config/env.js";
import { health, iceConfig } from "./controllers/system.controller.js";
import { requireAuth } from "./middleware/auth.middleware.js";
import { errorHandler, notFoundHandler } from "./middleware/error.middleware.js";
import { apiLimiter } from "./middleware/rateLimit.middleware.js";
import { requestLog } from "./middleware/requestLog.middleware.js";
import { meetingRoutes } from "./routes/meeting.routes.js";
import { userRoutes } from "./routes/user.routes.js";
import type { AuthGateway } from "./services/auth.service.js";

export function createApp(env: Env, auth: AuthGateway, requestsPerMinute = 300) {
  const app = express();
  // Render and Railway put exactly one proxy in front, so req.ip is the client.
  app.set("trust proxy", 1);
  app.use(requestLog);
  app.use(helmet());
  app.use(cors({ origin: env.CLIENT_URL, maxAge: 600 }));

  app.get("/api/health", health);

  app.use("/api", apiLimiter(requestsPerMinute), express.json({ limit: "200kb" }), requireAuth(auth));
  app.get("/api/ice", iceConfig(env));
  app.use("/api/users", userRoutes(auth));
  app.use("/api/meetings", meetingRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
