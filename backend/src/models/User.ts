import { type HydratedDocument, type InferSchemaType, Schema, model } from "mongoose";

const userSchema = new Schema(
  {
    clerkId: { type: String, required: true, unique: true },
    email: { type: String, default: "", lowercase: true, index: true },
    name: { type: String, required: true },
    /** Empty if Clerk has none. Missing on accounts stored before names were asked for. */
    firstName: String,
    lastName: String,
    imageUrl: { type: String, default: "" },
    headline: { type: String, default: "" },
    defaultLanguage: { type: String, default: "typescript" },
    /** When name, email and avatar were last copied from Clerk. */
    syncedAt: { type: Date, required: true },
  },
  { timestamps: true },
);

export type UserDoc = HydratedDocument<InferSchemaType<typeof userSchema>>;
export const User = model("User", userSchema);
