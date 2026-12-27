import type { Types } from "mongoose";
import { forbidden, notFound } from "../lib/errors.js";
import { Interview, type InterviewDoc } from "../models/Interview.js";
import { type FeedbackFields, InterviewFeedback } from "../models/InterviewFeedback.js";
import type { UserDoc } from "../models/User.js";
import type { InterviewFeedbackView, InterviewView } from "../types/contracts.js";
import type { FeedbackInput, TimerAction, UpdateInterviewInput } from "../validation/schemas.js";

export async function findInterview(meetingId: Types.ObjectId): Promise<InterviewDoc> {
  const interview = await Interview.findOne({ meeting: meetingId });
  if (!interview) throw notFound("This meeting is not an interview.");
  return interview;
}

export async function requireInterviewer(meetingId: Types.ObjectId, user: UserDoc) {
  const interview = await findInterview(meetingId);
  if (!interview.interviewer.equals(user._id)) {
    throw forbidden("Only the interviewer can do that.");
  }
  return interview;
}

const elapsedSeconds = (interview: InterviewDoc) =>
  interview.timerElapsed +
  (interview.timerStartedAt ? (Date.now() - interview.timerStartedAt.getTime()) / 1000 : 0);

const toFeedback = (feedback: FeedbackFields): InterviewFeedbackView => ({
  technical: feedback.technical,
  problemSolving: feedback.problemSolving,
  communication: feedback.communication,
  recommendation: feedback.recommendation,
  summary: feedback.summary,
  updatedAt: feedback.updatedAt.toISOString(),
});

/** The only place interview data leaves the server. Candidates get a narrower shape. */
export async function viewInterview(
  interview: InterviewDoc,
  viewer: UserDoc,
): Promise<InterviewView> {
  const isInterviewer = interview.interviewer.equals(viewer._id);
  const shared: InterviewView = {
    viewerRole: isInterviewer ? "interviewer" : "candidate",
    position: interview.position,
    timer: {
      durationMinutes: interview.durationMinutes,
      elapsedSeconds: Math.floor(elapsedSeconds(interview)),
      isRunning: interview.timerStartedAt !== null,
    },
    questions: interview.questions
      .filter((question) => isInterviewer || question.isRevealed)
      .map((question) => ({
        id: question._id.toString(),
        text: question.text,
        isRevealed: question.isRevealed,
        isDone: question.isDone,
      })),
  };
  if (!isInterviewer) return shared;

  const feedback = await InterviewFeedback.findOne({ interview: interview._id });
  return {
    ...shared,
    privateNotes: interview.privateNotes,
    feedback: feedback ? toFeedback(feedback) : null,
  };
}

export async function updateInterview(interview: InterviewDoc, input: UpdateInterviewInput) {
  if (input.position !== undefined) interview.position = input.position;
  if (input.privateNotes !== undefined) interview.privateNotes = input.privateNotes;
  if (input.durationMinutes !== undefined) interview.durationMinutes = input.durationMinutes;
  if (input.questions) {
    interview.set(
      "questions",
      input.questions.map(({ id, ...question }) => ({ ...question, ...(id && { _id: id }) })),
    );
  }
  await interview.save();
}

export async function controlTimer(interview: InterviewDoc, action: TimerAction) {
  if (action === "start") {
    interview.timerStartedAt ??= new Date();
  } else {
    interview.timerElapsed = action === "reset" ? 0 : elapsedSeconds(interview);
    interview.timerStartedAt = null;
  }
  await interview.save();
}

export async function stopTimer(meetingId: Types.ObjectId) {
  const interview = await Interview.findOne({ meeting: meetingId });
  if (interview?.timerStartedAt) await controlTimer(interview, "pause");
}

export async function saveFeedback(interview: InterviewDoc, author: UserDoc, input: FeedbackInput) {
  await InterviewFeedback.updateOne(
    { interview: interview._id },
    { $set: { ...input, meeting: interview.meeting, author: author._id } },
    { upsert: true, runValidators: true },
  );
}
