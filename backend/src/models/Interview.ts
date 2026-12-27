import { type HydratedDocument, type InferSchemaType, Schema, model } from "mongoose";

const questionSchema = new Schema({
  text: { type: String, required: true },
  isRevealed: { type: Boolean, default: false },
  isDone: { type: Boolean, default: false },
});

const interviewSchema = new Schema(
  {
    meeting: { type: Schema.Types.ObjectId, ref: "Meeting", required: true, unique: true },
    interviewer: { type: Schema.Types.ObjectId, ref: "User", required: true },
    position: { type: String, default: "" },
    privateNotes: { type: String, default: "" },
    questions: { type: [questionSchema], default: [] },
    durationMinutes: { type: Number, default: 45 },
    /** Seconds counted before the current run. */
    timerElapsed: { type: Number, default: 0 },
    /** Set while the timer runs. */
    timerStartedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

export type InterviewDoc = HydratedDocument<InferSchemaType<typeof interviewSchema>>;
export const Interview = model("Interview", interviewSchema);
