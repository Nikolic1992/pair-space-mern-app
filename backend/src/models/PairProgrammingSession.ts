import { type InferSchemaType, Schema, model } from "mongoose";

const snippetSchema = new Schema(
  {
    title: { type: String, required: true },
    language: { type: String, required: true },
    code: { type: String, required: true },
    author: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

const pairSessionSchema = new Schema(
  {
    meeting: { type: Schema.Types.ObjectId, ref: "Meeting", required: true, unique: true },
    notes: { type: String, default: "" },
    /** Incremented on every accepted edit. Stale writes are rejected against it. */
    notesVersion: { type: Number, default: 0 },
    snippets: { type: [snippetSchema], default: [] },
  },
  { timestamps: true },
);

export type SnippetFields = InferSchemaType<typeof snippetSchema>;
export const PairProgrammingSession = model("PairProgrammingSession", pairSessionSchema);
