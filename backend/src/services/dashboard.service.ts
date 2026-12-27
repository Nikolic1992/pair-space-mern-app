import { InterviewFeedback } from "../models/InterviewFeedback.js";
import { Meeting } from "../models/Meeting.js";
import { PairProgrammingSession } from "../models/PairProgrammingSession.js";
import type { UserDoc } from "../models/User.js";
import type { ActivityItem, DashboardView } from "../types/contracts.js";
import { listMeetings } from "./meeting.service.js";

const ACTIVITY_LIMIT = 8;

/** Built from stored records only, so it is empty until something has happened. */
async function recentActivity(user: UserDoc): Promise<ActivityItem[]> {
  const [joined, sessions, feedback] = await Promise.all([
    Meeting.find({ participants: { $elemMatch: { user: user._id, joinedAt: { $ne: null } } } })
      .sort({ _id: -1 })
      .limit(ACTIVITY_LIMIT),
    PairProgrammingSession.find({ "snippets.author": user._id }).sort({ updatedAt: -1 }).limit(5),
    InterviewFeedback.find({ author: user._id }).sort({ updatedAt: -1 }).limit(ACTIVITY_LIMIT),
  ]);
  const related = await Meeting.find(
    { _id: { $in: [...sessions, ...feedback].map((record) => record.meeting) } },
    "code title type",
  );
  const byId = new Map([...joined, ...related].map((m) => [m._id.toString(), m]));

  const item = (id: string, kind: ActivityItem["kind"], meetingId: string, at: Date) => {
    const meeting = byId.get(meetingId);
    if (!meeting) return [];
    return [
      {
        id,
        kind,
        meetingCode: meeting.code,
        meetingTitle: meeting.title,
        meetingType: meeting.type,
        at: at.toISOString(),
      },
    ];
  };

  return [
    ...joined.flatMap((meeting) => {
      const id = meeting._id.toString();
      const entry = meeting.participants.find((p) => p.user.equals(user._id));
      const kind = meeting.host.equals(user._id) ? "hosted" : "joined";
      return entry?.joinedAt ? item(`join-${id}`, kind, id, entry.joinedAt) : [];
    }),
    ...sessions.flatMap((session) =>
      session.snippets
        .filter((snippet) => snippet.author.equals(user._id))
        .flatMap((s) => item(`snippet-${s._id}`, "snippet", String(session.meeting), s.createdAt)),
    ),
    ...feedback.flatMap((record) =>
      item(`feedback-${record._id}`, "feedback", String(record.meeting), record.updatedAt),
    ),
  ]
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, ACTIVITY_LIMIT);
}

export async function getDashboard(user: UserDoc): Promise<DashboardView> {
  const [open, recent, activity] = await Promise.all([
    listMeetings(user, { scope: "open", limit: 50 }),
    listMeetings(user, { scope: "history", limit: 5 }),
    recentActivity(user),
  ]);
  const isUpcoming = (scheduledFor: string | null, status: string) =>
    status === "waiting" && scheduledFor !== null;
  return {
    live: open.items.filter((m) => !isUpcoming(m.scheduledFor, m.status)),
    upcoming: open.items
      .filter((m) => isUpcoming(m.scheduledFor, m.status))
      .sort((a, b) => a.scheduledFor!.localeCompare(b.scheduledFor!)),
    recent: recent.items,
    activity,
  };
}
