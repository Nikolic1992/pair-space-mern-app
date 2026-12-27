import type { RequestHandler } from "express";
import { currentUser } from "../middleware/auth.middleware.js";
import { getDashboard } from "../services/dashboard.service.js";
import type { AuthGateway } from "../services/auth.service.js";
import { renameUser, toProfile } from "../services/user.service.js";
import { updateNameBody, updateProfileBody } from "../validation/schemas.js";

export const getMe: RequestHandler = (req, res) => {
  res.json(toProfile(currentUser(req)));
};

export const updateMe: RequestHandler = async (req, res) => {
  const user = currentUser(req);
  user.set(updateProfileBody.parse(req.body));
  await user.save();
  res.json(toProfile(user));
};

export const updateMyName =
  (auth: AuthGateway): RequestHandler =>
  async (req, res) => {
    const user = currentUser(req);
    await renameUser(auth, user, updateNameBody.parse(req.body));
    res.json(toProfile(user));
  };

export const getMyDashboard: RequestHandler = async (req, res) => {
  res.json(await getDashboard(currentUser(req)));
};
