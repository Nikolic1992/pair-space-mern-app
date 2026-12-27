import type { MeetingSummary } from "@contracts";
import { Link, useParams } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { FeedbackForm } from "@/components/FeedbackForm";
import { ErrorState, PageLoader } from "@/components/Feedback";
import { Page, Section } from "@/components/Layout";
import { UserAvatar } from "@/components/UserAvatar";
import { MessageList } from "@/components/room/ChatPanel";
import { PrivateNotes } from "@/components/room/InterviewPanel";
import { SnippetCard } from "@/components/room/SnippetsPanel";
import { Button } from "@/components/ui/button";
import { MEETING_TYPES } from "@/constants/meeting-types";
import { useInterview, useMe, usePairSession, useSummary } from "@/hooks/queries";
import { formatClock, formatDateTime, formatDuration } from "@/lib/format";

export default function HistoryDetailPage() {
  const { code } = useParams({ from: "/protected/app/history/$code" });
  const { data: meeting, error, refetch } = useSummary(code);
  const { data: me } = useMe();

  if (error) {
    return (
      <Page title="Meeting">
        <ErrorState error={error} onRetry={() => void refetch()} />
      </Page>
    );
  }
  if (!meeting) return <PageLoader label="Loading meeting" />;
  const open = meeting.status === "waiting" || meeting.status === "active";
  return (
    <Page
      title={meeting.title}
      description={MEETING_TYPES[meeting.type].label}
      action={
        open && (
          <Button asChild>
            <Link to="/m/$code" params={{ code }}>
              Open room
            </Link>
          </Button>
        )
      }
    >
      <Facts meeting={meeting} />
      {meeting.type === "pair" && <PairRecord code={code} />}
      {meeting.type === "interview" && <InterviewRecord code={code} />}
      <Section title="Chat">
        <div className="max-h-128 overflow-y-auto rounded-lg border bg-card p-4">
          <MessageList code={code} selfId={me?.id} />
        </div>
      </Section>
    </Page>
  );
}

function Facts({ meeting }: { meeting: MeetingSummary }) {
  const facts: [string, ReactNode][] = [
    ["Started", meeting.startedAt ? formatDateTime(meeting.startedAt) : "Not started"],
    ["Ended", meeting.endedAt ? formatDateTime(meeting.endedAt) : "Still open"],
    ["Length", meeting.durationSeconds === null ? "–" : formatDuration(meeting.durationSeconds)],
    ["Host", meeting.host.name],
    ["Meeting ID", <code key="code">{meeting.code}</code>],
  ];
  return (
    <div className="space-y-5 rounded-lg border bg-card p-5">
      <dl className="grid grid-cols-2 gap-x-6 gap-y-4 text-sm sm:grid-cols-3 lg:grid-cols-5">
        {facts.map(([term, value]) => (
          <div key={term} className="space-y-0.5">
            <dt className="text-muted-foreground">{term}</dt>
            <dd className="font-medium wrap-anywhere">{value}</dd>
          </div>
        ))}
      </dl>
      <ul aria-label="Participants" className="flex flex-wrap gap-x-5 gap-y-2 border-t pt-4 text-sm">
        {meeting.participants.map((user) => (
          <li key={user.id} className="flex items-center gap-2">
            <UserAvatar user={user} className="size-6 text-[10px]" /> {user.name}
          </li>
        ))}
      </ul>
    </div>
  );
}

function PairRecord({ code }: { code: string }) {
  const { data, error } = usePairSession(code);
  if (error) return <ErrorState error={error} />;
  if (!data) return null;
  return (
    <>
      <Section title="Shared notes">
        {data.notes.text ? (
          <pre className="overflow-x-auto rounded-lg border bg-card p-4 text-sm leading-relaxed whitespace-pre-wrap">
            {data.notes.text}
          </pre>
        ) : (
          <p className="text-sm text-muted-foreground">No notes were written.</p>
        )}
      </Section>
      {data.snippets.length > 0 && (
        <Section title="Snippets">
          <div className="grid gap-4">
            {data.snippets.map((snippet) => (
              <SnippetCard key={snippet.id} snippet={snippet} />
            ))}
          </div>
        </Section>
      )}
    </>
  );
}

function InterviewRecord({ code }: { code: string }) {
  const { data, error } = useInterview(code);
  if (error) return <ErrorState error={error} />;
  if (!data) return null;
  return (
    <>
      <Section title="Questions">
        {data.questions.length > 0 ? (
          <ol className="list-inside list-decimal space-y-1.5 text-sm">
            {data.questions.map((question) => (
              <li key={question.id}>{question.text}</li>
            ))}
          </ol>
        ) : (
          <p className="text-sm text-muted-foreground">No questions were shared.</p>
        )}
        <p className="text-sm text-muted-foreground">
          Time used: {formatClock(data.timer.elapsedSeconds)} of {data.timer.durationMinutes}:00
        </p>
      </Section>
      {data.viewerRole === "interviewer" && (
        <div className="grid items-start gap-8 lg:grid-cols-2">
          <Section title="Private notes">
            <div className="h-80 overflow-hidden rounded-lg border bg-card">
              <PrivateNotes code={code} initial={data.privateNotes ?? ""} />
            </div>
          </Section>
          <Section title="Feedback">
            <FeedbackForm code={code} feedback={data.feedback ?? null} />
          </Section>
        </div>
      )}
    </>
  );
}
