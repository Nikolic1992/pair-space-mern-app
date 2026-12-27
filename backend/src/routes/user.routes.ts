import { Router } from "express";
import * as users from "../controllers/user.controller.js";
import type { AuthGateway } from "../services/auth.service.js";

export const userRoutes = (auth: AuthGateway) =>
  Router()
    .get("/me", users.getMe)
    .patch("/me", users.updateMe)
    .put("/me/name", users.updateMyName(auth))
    .get("/me/dashboard", users.getMyDashboard);
