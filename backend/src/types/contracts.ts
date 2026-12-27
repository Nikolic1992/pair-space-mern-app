/**
 * The wire contract between the API and the web client.
 *
 * Types only, with no imports, so the frontend can `import type` this file
 * without pulling any server code into its bundle.
 */

export type MeetingType = "meeting" | "pair" | "interview";
export type MeetingStatus = "waiting" | "active" | "ended" | "expired";
export type MeetingRole = "host" | "participant" | "interviewer" | "candidate";
export type Admission = "none" | "pending" | "admitted" | "denied";

export interface PublicUser {
  id: string;
  name: string;
  imageUrl: string;
}

export interface UserProfile extends PublicUser {
  /** Both are empty until the person has given their name. */
  firstName: string;
  lastName: string;
  email: string;
  headline: string;
  defaultLanguage: string;
  createdAt: string;
}

/** Everything someone holding a link may see before they are let in. */
export interface MeetingPreview {
  code: string;
  title: string;
  type: MeetingType;
  status: MeetingStatus;
  isPrivate: boolean;
  maxParticipants: number;
  host: PublicUser;
  isHost: boolean;
  admission: Admission;
  scheduledFor: string | null;
  startedAt: string | null;
  endedAt: string | null;
  createdAt: string;
}

export interface MeetingSummary extends MeetingPreview {
  participants: PublicUser[];
  durationSeconds: number | null;
}

export interface JoinRequest {
  user: PublicUser;
  requestedAt: string;
}

export interface ChatMessage {
  id: string;
  sender: PublicUser;
  body: string;
  createdAt: string;
}

export interface Snippet {
  id: string;
  title: string;
  language: string;
  code: string;
  author: PublicUser;
  createdAt: string;
}

export interface SharedNotes {
  text: string;
  version: number;
}

export interface PairSessionView {
  notes: SharedNotes;
  snippets: Snippet[];
}

export interface InterviewQuestion {
  id: string;
  text: string;
  /** Candidates only ever receive questions where this is true. */
  isRevealed: boolean;
  isDone: boolean;
}

export interface InterviewTimer {
  durationMinutes: number;
  elapsedSeconds: number;
  isRunning: boolean;
}

export type Recommendation = "strong_yes" | "yes" | "no" | "strong_no";

export interface InterviewFeedbackView {
  technical: number;
  problemSolving: number;
  communication: number;
  recommendation: Recommendation;
  summary: string;
  updatedAt: string;
}

export interface InterviewView {
  viewerRole: "interviewer" | "candidate";
  position: string;
  timer: InterviewTimer;
  questions: InterviewQuestion[];
  /** Absent, not empty, for candidates. */
  privateNotes?: string;
  feedback?: InterviewFeedbackView | null;
}

export interface ActivityItem {
  id: string;
  kind: "hosted" | "joined" | "snippet" | "feedback";
  meetingCode: string;
  meetingTitle: string;
  meetingType: MeetingType;
  at: string;
}

export interface DashboardView {
  live: MeetingSummary[];
  upcoming: MeetingSummary[];
  recent: MeetingSummary[];
  activity: ActivityItem[];
}

export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

export interface IceServer {
  urls: string[];
  username?: string;
  credential?: string;
}

export interface IceConfig {
  iceServers: IceServer[];
  hasTurn: boolean;
}

export interface ApiErrorBody {
  error: { code: string; message: string; fields?: Record<string, string> };
}

/* ------------------------------- Real-time ------------------------------- */

export interface MediaState {
  audio: boolean;
  video: boolean;
  screen: boolean;
}

export interface RoomParticipant extends PublicUser {
  role: MeetingRole;
  /** Identifies one page load. It survives a reconnect but not a refresh. */
  connectionId: string;
  online: boolean;
  media: MediaState;
}

/**
 * Signaling payloads. `session` names one RTCPeerConnection, so messages that
 * belong to a connection which has since been replaced can be ignored. `round`
 * counts the offers made on it, so an answer is only ever paired with its offer.
 */
export type PeerSignal =
  | { type: "offer"; session: string; round: number; sdp: string; fresh: boolean }
  | { type: "answer"; session: string; round: number; sdp: string }
  | {
      type: "candidate";
      session: string;
      candidate: {
        candidate: string;
        sdpMid: string | null;
        sdpMLineIndex: number | null;
        usernameFragment?: string | null;
      };
    }
  /** The answering side asks the offering side for an ICE restart. */
  | { type: "restart"; session: string }
  /** The receiver has no such connection. The offerer must start again. */
  | { type: "reset"; session: string };

export type Ack<T = undefined> = (
  result: { ok: true; data: T } | { ok: false; code: string; message: string },
) => void;

export interface IncomingCall {
  meeting: { code: string; title: string; type: MeetingType };
  from: PublicUser;
}

export type EndReason = "host_ended" | "abandoned";

export interface ClientToServerEvents {
  "meeting:join": (
    input: { code: string; connectionId: string; media: MediaState },
    ack: Ack<{ self: RoomParticipant; participants: RoomParticipant[] }>,
  ) => void;
  "meeting:leave": (ack: Ack) => void;
  "media:update": (media: MediaState) => void;
  "webrtc:signal": (input: { to: string; signal: PeerSignal }) => void;
  "chat:send": (input: { body: string }, ack: Ack<ChatMessage>) => void;
  "notes:update": (
    input: { text: string; baseVersion: number },
    ack: Ack<{ accepted: boolean; notes: SharedNotes }>,
  ) => void;
}

export interface ServerToClientEvents {
  "participant:joined": (participant: RoomParticipant) => void;
  "participant:status": (input: { userId: string; online: boolean }) => void;
  "participant:left": (input: { userId: string }) => void;
  "media:updated": (input: { userId: string; media: MediaState }) => void;
  "webrtc:signal": (input: { from: string; signal: PeerSignal }) => void;
  "chat:message": (message: ChatMessage) => void;
  "notes:updated": (notes: SharedNotes) => void;
  "snippets:changed": () => void;
  "interview:changed": () => void;
  "requests:changed": (input: { code: string }) => void;
  "meeting:admission": (input: { code: string; admission: Admission }) => void;
  "meeting:ended": (input: { code: string; reason: EndReason }) => void;
  /** The same account joined from another tab or device. */
  "meeting:replaced": () => void;
  "call:incoming": (call: IncomingCall) => void;
}
