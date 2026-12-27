import { type InferSchemaType, Schema, model } from "mongoose";

const rating = { type: Number, min: 1, max: 5, required: true } as const;

const feedbackSchema = new Schema(
  {
    interview: { type: Schema.Types.ObjectId, ref: "Interview", required: true, unique: true },
    meeting: { type: Schema.Types.ObjectId, ref: "Meeting", required: true },
    author: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    technical: rating,
    problemSolving: rating,
    communication: rating,
    recommendation: {
      type: String,
      enum: ["strong_yes", "yes", "no", "strong_no"],
      required: true,
    },
    summary: { type: String, default: "" },
  },
  { timestamps: true },
);

export type FeedbackFields = InferSchemaType<typeof feedbackSchema>;
export const InterviewFeedback = model("InterviewFeedback", feedbackSchema);
