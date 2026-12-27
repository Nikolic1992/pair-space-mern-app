import { z } from "zod";

/** Drops control characters (keeping tabs and newlines) and outer whitespace. */
const clean = (value: string) =>
  // eslint-disable-next-line no-control-regex
  value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim();

const text = (max: number) => z.string().max(max).transform(clean);
const requiredText = (max: number) =>
  text(max).refine((value) => value.length > 0, "Can't be empty");

export const meetingCode = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z]{4}-[a-z]{4}-[a-z]{4}$/, "Meeting IDs look like abcd-efgh-jkmn");
export const objectId = z.string().regex(/^[a-f\d]{24}$/i, "Invalid id");
const meetingType = z.enum(["meeting", "pair", "interview"]);

export const codeParams = z.object({ code: meetingCode });
export const codeAndUserParams = z.object({ code: meetingCode, userId: objectId });
export const codeAndSnippetParams = z.object({ code: meetingCode, snippetId: objectId });

export const updateNameBody = z.object({
  firstName: requiredText(50),
  lastName: requiredText(50),
});

export const updateProfileBody = z.object({
  headline: text(80).optional(),
  defaultLanguage: z.string().regex(/^[a-z0-9+#-]{1,24}$/).optional(),
});

export const createMeetingBody = z.object({
  title: text(80).optional(),
  type: meetingType.default("meeting"),
  isPrivate: z.boolean().optional(),
  maxParticipants: z.number().int().min(2).max(6).optional(),
  scheduledFor: z.iso
    .datetime({ offset: true })
    .transform((value) => new Date(value))
    .refine((date) => date.getTime() > Date.now() - 60_000, "Pick a time in the future")
    .nullish(),
  position: text(80).optional(),
  durationMinutes: z.number().int().min(5).max(240).optional(),
  questions: z.array(requiredText(500)).max(30).optional(),
});
export type CreateMeetingInput = z.infer<typeof createMeetingBody>;

export const listMeetingsQuery = z.object({
  scope: z.enum(["open", "history"]).default("history"),
  type: meetingType.optional(),
  cursor: objectId.optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export type ListMeetingsInput = z.infer<typeof listMeetingsQuery>;

export const decisionBody = z.object({ admit: z.boolean() });
export const inviteBody = z.object({ email: z.email().max(254).toLowerCase() });

export const createSnippetBody = z.object({
  title: requiredText(80),
  language: z.string().regex(/^[a-z0-9+#-]{1,24}$/),
  // Kept verbatim: leading indentation is meaningful in code.
  code: z
    .string()
    .max(20_000)
    .refine((value) => value.trim().length > 0, "Paste some code first"),
});
export type CreateSnippetInput = z.infer<typeof createSnippetBody>;

export const updateInterviewBody = z.object({
  position: text(80).optional(),
  privateNotes: z.string().max(20_000).optional(),
  durationMinutes: z.number().int().min(5).max(240).optional(),
  questions: z
    .array(
      z.object({
        id: objectId.optional(),
        text: requiredText(500),
        isRevealed: z.boolean().default(false),
        isDone: z.boolean().default(false),
      }),
    )
    .max(30)
    .optional(),
});
export type UpdateInterviewInput = z.infer<typeof updateInterviewBody>;

export const timerBody = z.object({ action: z.enum(["start", "pause", "reset"]) });
export type TimerAction = z.infer<typeof timerBody>["action"];

const rating = z.number().int().min(1).max(5);
export const feedbackBody = z.object({
  technical: rating,
  problemSolving: rating,
  communication: rating,
  recommendation: z.enum(["strong_yes", "yes", "no", "strong_no"]),
  summary: text(5000).default(""),
});
export type FeedbackInput = z.infer<typeof feedbackBody>;

/* Socket payloads */

const mediaState = z.object({ audio: z.boolean(), video: z.boolean(), screen: z.boolean() });
const session = z.string().min(1).max(64);
const round = z.number().int().min(1);
const sdp = z.string().min(1).max(200_000);

export const socketSchemas = {
  join: z.object({ code: meetingCode, connectionId: z.string().min(8).max(64), media: mediaState }),
  media: mediaState,
  signal: z.object({
    to: objectId,
    signal: z.discriminatedUnion("type", [
      z.object({ type: z.literal("offer"), session, round, sdp, fresh: z.boolean() }),
      z.object({ type: z.literal("answer"), session, round, sdp }),
      z.object({
        type: z.literal("candidate"),
        session,
        candidate: z.object({
          candidate: z.string().max(4096),
          sdpMid: z.string().max(64).nullable(),
          sdpMLineIndex: z.number().int().min(0).nullable(),
          usernameFragment: z.string().max(256).nullish(),
        }),
      }),
      z.object({ type: z.literal("restart"), session }),
      z.object({ type: z.literal("reset"), session }),
    ]),
  }),
  chat: z.object({ body: requiredText(2000) }),
  notes: z.object({ text: z.string().max(50_000), baseVersion: z.number().int().min(0) }),
};
