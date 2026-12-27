import { type HydratedDocument, type InferSchemaType, Schema, model } from "mongoose";

const participantSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true },
    admission: { type: String, enum: ["pending", "admitted", "denied"], required: true },
    requestedAt: { type: Date, default: Date.now },
    /** First time they entered the room. Null means they never did. */
    joinedAt: { type: Date, default: null },
  },
  { _id: false },
);

const meetingSchema = new Schema(
  {
    code: { type: String, required: true, unique: true },
    title: { type: String, required: true },
    type: { type: String, enum: ["meeting", "pair", "interview"], required: true },
    host: { type: Schema.Types.ObjectId, ref: "User", required: true },
    isPrivate: { type: Boolean, required: true },
    maxParticipants: { type: Number, required: true },
    status: {
      type: String,
      enum: ["waiting", "active", "ended", "expired"],
      default: "waiting",
    },
    scheduledFor: { type: Date, default: null },
    startedAt: { type: Date, default: null },
    endedAt: { type: Date, default: null },
    /** Set while an active room has nobody in it. Drives abandoned-room cleanup. */
    emptySince: { type: Date, default: null },
    participants: { type: [participantSchema], default: [] },
  },
  { timestamps: true },
);

meetingSchema.index({ "participants.user": 1, _id: -1 });
meetingSchema.index({ status: 1, emptySince: 1 });

export type MeetingDoc = HydratedDocument<InferSchemaType<typeof meetingSchema>>;
export const Meeting = model("Meeting", meetingSchema);
