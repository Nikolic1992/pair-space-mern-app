import type {
  ApiErrorBody,
  ChatMessage,
  DashboardView,
  IceConfig,
  InterviewQuestion,
  InterviewView,
  JoinRequest,
  MeetingPreview,
  MeetingSummary,
  MeetingType,
  Page,
  PairSessionView,
  Recommendation,
  UserProfile,
} from "@contracts";
import { config } from "./config";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export const errorMessage = (error: unknown) =>
  error instanceof ApiError ? error.message : "Something went wrong. Try again.";

let getSessionToken: () => Promise<string | null> = async () => null;

/** Clerk's token getter is only available inside React, so it is handed over once. */
export const setTokenSource = (source: typeof getSessionToken) => {
  getSessionToken = source;
};
export const sessionToken = () => getSessionToken();

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const token = await getSessionToken();
  let response: Response;
  try {
    response = await fetch(`${config.apiUrl}/api${path}`, {
      method,
      headers: {
        ...(token && { Authorization: `Bearer ${token}` }),
        ...(body !== undefined && { "Content-Type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, "network", "Can't reach PairSpace. Check your connection and try again.");
  }
  const text = await response.text();
  if (response.ok) return (text ? JSON.parse(text) : undefined) as T;
  let error: ApiErrorBody["error"] | undefined;
  try {
    error = (JSON.parse(text) as ApiErrorBody).error;
  } catch {
    // A proxy's HTML error page, for example.
  }
  throw new ApiError(
    response.status,
    error?.code ?? "unknown",
    error?.message ?? "PairSpace is not responding properly. Try again soon.",
  );
}

export interface CreateMeetingInput {
  title?: string;
  type: MeetingType;
  isPrivate?: boolean;
  maxParticipants?: number;
  scheduledFor?: string | null;
  position?: string;
  durationMinutes?: number;
  questions?: string[];
}

export interface InterviewPatch {
  position?: string;
  privateNotes?: string;
  durationMinutes?: number;
  questions?: (Omit<InterviewQuestion, "id"> & { id?: string })[];
}

export interface FeedbackInput {
  technical: number;
  problemSolving: number;
  communication: number;
  recommendation: Recommendation;
  summary: string;
}

const query = (params: Record<string, string | undefined>) => {
  const entries = Object.entries(params).filter((entry): entry is [string, string] => !!entry[1]);
  return entries.length > 0 ? `?${new URLSearchParams(entries)}` : "";
};

export const api = {
  me: () => request<UserProfile>("GET", "/users/me"),
  updateMe: (body: { headline?: string; defaultLanguage?: string }) =>
    request<UserProfile>("PATCH", "/users/me", body),
  updateMyName: (body: { firstName: string; lastName: string }) =>
    request<UserProfile>("PUT", "/users/me/name", body),
  dashboard: () => request<DashboardView>("GET", "/users/me/dashboard"),
  ice: () => request<IceConfig>("GET", "/ice"),

  meetings: (params: { scope: "open" | "history"; type?: MeetingType; cursor?: string }) =>
    request<Page<MeetingSummary>>("GET", `/meetings${query(params)}`),
  createMeeting: (body: CreateMeetingInput) => request<MeetingPreview>("POST", "/meetings", body),
  meeting: (code: string) => request<MeetingPreview>("GET", `/meetings/${code}`),
  summary: (code: string) => request<MeetingSummary>("GET", `/meetings/${code}/summary`),
  messages: (code: string, cursor?: string) =>
    request<Page<ChatMessage>>("GET", `/meetings/${code}/messages${query({ cursor })}`),
  joinMeeting: (code: string) => request<MeetingPreview>("POST", `/meetings/${code}/join`),
  endMeeting: (code: string) => request<MeetingPreview>("POST", `/meetings/${code}/end`),
  invite: (code: string, email: string) =>
    request<void>("POST", `/meetings/${code}/invites`, { email }),
  joinRequests: (code: string) => request<JoinRequest[]>("GET", `/meetings/${code}/requests`),
  decide: (code: string, userId: string, admit: boolean) =>
    request<void>("POST", `/meetings/${code}/requests/${userId}`, { admit }),

  pair: (code: string) => request<PairSessionView>("GET", `/meetings/${code}/pair`),
  addSnippet: (code: string, body: { title: string; language: string; code: string }) =>
    request<PairSessionView>("POST", `/meetings/${code}/pair/snippets`, body),
  removeSnippet: (code: string, id: string) =>
    request<PairSessionView>("DELETE", `/meetings/${code}/pair/snippets/${id}`),

  interview: (code: string) => request<InterviewView>("GET", `/meetings/${code}/interview`),
  updateInterview: (code: string, body: InterviewPatch) =>
    request<InterviewView>("PATCH", `/meetings/${code}/interview`, body),
  timer: (code: string, action: "start" | "pause" | "reset") =>
    request<InterviewView>("POST", `/meetings/${code}/interview/timer`, { action }),
  saveFeedback: (code: string, body: FeedbackInput) =>
    request<InterviewView>("PUT", `/meetings/${code}/interview/feedback`, body),
};
