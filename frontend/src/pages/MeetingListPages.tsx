import type { MeetingType } from "@contracts";
import { Plus } from "lucide-react";
import { useState } from "react";
import { CreateMeetingDialog } from "@/components/CreateMeetingDialog";
import { EmptyState, ErrorState, PageLoader } from "@/components/Feedback";
import { JoinMeetingForm } from "@/components/JoinMeetingForm";
import { Page, Section } from "@/components/Layout";
import { MeetingList } from "@/components/MeetingRow";
import { Button } from "@/components/ui/button";
import { MEETING_TYPES } from "@/constants/meeting-types";
import { useMeetings } from "@/hooks/queries";

function Meetings({
  scope,
  type,
  empty,
}: {
  scope: "open" | "history";
  type?: MeetingType;
  empty: { title: string; text: string };
}) {
  const { data, error, refetch, hasNextPage, fetchNextPage, isFetchingNextPage } = useMeetings(scope, type);
  const meetings = data?.pages.flatMap((page) => page.items);
  if (error) return <ErrorState error={error} onRetry={() => void refetch()} />;
  if (!meetings) return <PageLoader />;
  if (meetings.length === 0) {
    const { icon } = MEETING_TYPES[type ?? "meeting"];
    return (
      <EmptyState icon={icon} title={empty.title}>
        {empty.text}
      </EmptyState>
    );
  }
  return (
    <div className="space-y-3">
      <MeetingList meetings={meetings} />
      {hasNextPage && (
        <Button variant="outline" disabled={isFetchingNextPage} onClick={() => void fetchNextPage()}>
          Show more
        </Button>
      )}
    </div>
  );
}

const newButton = (type: MeetingType) => (
  <CreateMeetingDialog type={type}>
    <Button>
      <Plus /> {MEETING_TYPES[type].start}
    </Button>
  </CreateMeetingDialog>
);

export function MeetingsPage() {
  return (
    <Page title="Meetings" description="Every room you can join right now." action={newButton("meeting")}>
      <div className="max-w-md">
        <JoinMeetingForm />
      </div>
      <Section title="Open rooms">
        <Meetings
          scope="open"
          empty={{
            title: "No open rooms",
            text: "Rooms you create or get invited to stay here until they end.",
          }}
        />
      </Section>
    </Page>
  );
}

export function PairPage() {
  return (
    <Page
      title="Pair programming"
      description="A call with notes you both edit and a place to swap code. Everything you write is kept with the session."
      action={newButton("pair")}
    >
      <Section title="Open sessions">
        <Meetings
          scope="open"
          type="pair"
          empty={{
            title: "No open sessions",
            text: "Create one and send your pair the link. Notes and snippets open beside the video.",
          }}
        />
      </Section>
      <Section title="Past sessions">
        <Meetings
          scope="history"
          type="pair"
          empty={{ title: "No past sessions", text: "Finished sessions keep their notes and snippets." }}
        />
      </Section>
    </Page>
  );
}

export function InterviewsPage() {
  return (
    <Page
      title="Interviews"
      description="Prepare your questions, run the conversation on time, and write feedback while it's fresh."
      action={newButton("interview")}
    >
      <Section title="Planned and open">
        <Meetings
          scope="open"
          type="interview"
          empty={{
            title: "No interviews planned",
            text: "Create one, add your questions, and send the candidate the link. You approve them before they enter.",
          }}
        />
      </Section>
      <Section title="Past interviews">
        <Meetings
          scope="history"
          type="interview"
          empty={{ title: "No past interviews", text: "Your notes and feedback stay available here." }}
        />
      </Section>
    </Page>
  );
}

const FILTERS = [
  ["all", "All"],
  ["meeting", "Meetings"],
  ["pair", "Pair sessions"],
  ["interview", "Interviews"],
] as const;

export function HistoryPage() {
  const [filter, setFilter] = useState<string>("all");
  const type = filter === "all" ? undefined : (filter as MeetingType);
  return (
    <Page
      title="Meeting history"
      description="Meetings you attended. Only the people who were there can see them. Audio and video are never recorded."
    >
      <div className="space-y-4">
        <div role="group" aria-label="Filter by type" className="flex flex-wrap gap-1">
          {FILTERS.map(([value, label]) => (
            <Button
              key={value}
              size="sm"
              variant={filter === value ? "secondary" : "ghost"}
              aria-pressed={filter === value}
              onClick={() => setFilter(value)}
            >
              {label}
            </Button>
          ))}
        </div>
        <Meetings
          scope="history"
          type={type}
          empty={{
            title: "Nothing here yet",
            text: "A meeting is added when the host ends it, or ten minutes after everyone has left.",
          }}
        />
      </div>
    </Page>
  );
}
