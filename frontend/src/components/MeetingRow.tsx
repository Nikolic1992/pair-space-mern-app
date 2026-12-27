import type { MeetingSummary } from "@contracts";
import { Link } from "@tanstack/react-router";
import { Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { UserAvatar } from "@/components/UserAvatar";
import { MEETING_TYPES } from "@/constants/meeting-types";
import { formatDateTime, formatDuration } from "@/lib/format";
import { cn } from "@/lib/utils";
import { CopyButton } from "./CopyButton";
import { meetingUrl } from "@/lib/meeting-link";

function when(meeting: MeetingSummary) {
  if (meeting.status === "ended") {
    const length = meeting.durationSeconds;
    return `${formatDateTime(meeting.startedAt ?? meeting.createdAt)}${length === null ? "" : `, ${formatDuration(length)}`}`;
  }
  if (meeting.status === "active") return "In progress";
  if (meeting.scheduledFor) return formatDateTime(meeting.scheduledFor);
  return "Ready to start";
}

export function MeetingRow({ meeting }: { meeting: MeetingSummary }) {
  const { icon: Icon, label } = MEETING_TYPES[meeting.type];
  const ended = meeting.status === "ended";
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3">
      <Icon className="size-4 shrink-0 text-muted-foreground" aria-label={label} />
      <div className="min-w-0 flex-1 basis-48">
        <p className="flex items-center gap-1.5 truncate font-medium">
          <span className="truncate">{meeting.title}</span>
          {meeting.isPrivate && (
            <Lock className="size-3 shrink-0 text-muted-foreground" aria-label="Private" />
          )}
        </p>
        <p className="truncate text-sm text-muted-foreground">
          <span className={cn(meeting.status === "active" && "font-medium text-live")}>
            {when(meeting)}
          </span>
          {!meeting.isHost && ` · Hosted by ${meeting.host.name}`}
        </p>
      </div>
      {ended && (
        <ul className="flex -space-x-1.5" aria-label="Participants">
          {meeting.participants.slice(0, 4).map((user) => (
            <li key={user.id} title={user.name}>
              <UserAvatar user={user} className="size-6 text-[10px] ring-2 ring-card" />
              <span className="sr-only">{user.name}</span>
            </li>
          ))}
        </ul>
      )}
      <div className="flex gap-2">
        {ended ? (
          <Button asChild size="sm" variant="outline">
            <Link to="/history/$code" params={{ code: meeting.code }}>
              Details
            </Link>
          </Button>
        ) : (
          <>
            <CopyButton text={meetingUrl(meeting.code)} label="Copy link" variant="ghost" />
            <Button asChild size="sm" variant={meeting.status === "active" ? "default" : "outline"}>
              <Link to="/m/$code" params={{ code: meeting.code }}>
                {meeting.status === "active" ? "Join" : "Open"}
              </Link>
            </Button>
          </>
        )}
      </div>
    </li>
  );
}

export function MeetingList({ meetings }: { meetings: MeetingSummary[] }) {
  return (
    <ul className="divide-y rounded-lg border bg-card">
      {meetings.map((meeting) => (
        <MeetingRow key={meeting.code} meeting={meeting} />
      ))}
    </ul>
  );
}
