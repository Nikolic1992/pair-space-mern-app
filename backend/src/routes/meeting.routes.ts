import { Router } from "express";
import * as interviews from "../controllers/interview.controller.js";
import * as meetings from "../controllers/meeting.controller.js";
import * as pair from "../controllers/pair.controller.js";
import { sensitiveLimiter } from "../middleware/rateLimit.middleware.js";

export const meetingRoutes = Router()
  .get("/", meetings.list)
  .post("/", sensitiveLimiter(20), meetings.create)

  .get("/:code", sensitiveLimiter(90), meetings.lookup)
  .get("/:code/summary", meetings.summary)
  .get("/:code/messages", meetings.messages)
  .post("/:code/join", sensitiveLimiter(30), meetings.join)
  .post("/:code/end", meetings.end)
  .post("/:code/invites", sensitiveLimiter(10), meetings.invite)
  .get("/:code/requests", meetings.listRequests)
  .post("/:code/requests/:userId", meetings.decideRequest)

  .get("/:code/pair", pair.getSession)
  .post("/:code/pair/snippets", sensitiveLimiter(30), pair.createSnippet)
  .delete("/:code/pair/snippets/:snippetId", pair.deleteSnippet)

  .get("/:code/interview", interviews.get)
  .patch("/:code/interview", interviews.update)
  .post("/:code/interview/timer", interviews.timer)
  .put("/:code/interview/feedback", interviews.feedback);
