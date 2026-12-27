import type { ActivityItem, MeetingType } from "@contracts";
import { Link } from "@tanstack/react-router";
import { Activity, CalendarClock, Plus } from "lucide-react";
import { CreateMeetingDialog } from "@/components/CreateMeetingDialog";
import { EmptyState, ErrorState, PageLoader } from "@/components/Feedback";
import { JoinMeetingForm } from "@/components/JoinMeetingForm";
import { Page, Section } from "@/components/Layout";
import { MeetingList } from "@/components/MeetingRow";
import { UserAvatar } from "@/components/UserAvatar";
import { Button } from "@/components/ui/button";
import { MEETING_TYPES } from "@/constants/meeting-types";
import { useCreateMeeting, useDashboard, useMe } from "@/hooks/queries";
import { useGreeting } from "@/hooks/useGreeting";
import { errorMessage } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";

export default function DashboardPage() {
  const { data: me } = useMe();
  const hello = useGreeting();
  const { data, error, refetch } = useDashboard();
  const isNew =
    data && !data.live.length && !data.upcoming.length && !data.recent.length && !data.activity.length;

  return (
    <Page
      title={me ? `${hello}, ${me.firstName || me.name}` : hello}
      description={me?.headline || "Start a room, or pick up where you left off."}
      action={
        me && (
          <Link to="/profile" className="rounded-full" aria-label="Your profile">
            <UserAvatar user={me} self className="size-11" />
          </Link>
        )
      }
    >
      <QuickActions />
      {error && <ErrorState error={error} onRetry={() => void refetch()} />}
      {!data && !error && <PageLoader />}
      {isNew && (
        <EmptyState icon={CalendarClock} title="Your meetings will show up here">
          Start one above and send the link to someone. When it ends, the people, the chat and any
          shared code are kept in your history.
        </EmptyState>
      )}
      {data && data.live.length > 0 && (
        <Section title="Open rooms">
          <MeetingList meetings={data.live} />
        </Section>
      )}
      {data && data.upcoming.length > 0 && (
        <Section title="Upcoming">
          <MeetingList meetings={data.upcoming} />
        </Section>
      )}
      {data && !isNew && (
        <div className="grid items-start gap-8 lg:grid-cols-[3fr_2fr]">
          <Section title="Recent meetings">
            {data.recent.length > 0 ? (
              <MeetingList meetings={data.recent} />
            ) : (
              <p className="text-sm text-muted-foreground">Meetings appear here once they end.</p>
            )}
          </Section>
          <Section title="Recent activity">
            <ActivityList items={data.activity} />
          </Section>
        </div>
      )}
    </Page>
  );
}

function QuickActions() {
  const navigate = useNavigate();
  const create = useCreateMeeting();
  const startNow = () =>
    create.mutate(
      { type: "meeting" },
      {
        onSuccess: ({ code }) => void navigate({ to: "/m/$code", params: { code } }),
        onError: (error) => toast.error(errorMessage(error)),
      },
    );
  return (
    <section aria-label="Quick actions" className="grid gap-6 rounded-lg border bg-card p-5 lg:grid-cols-2">
      <div className="space-y-3">
        <p className="text-sm leading-none font-medium">Start something</p>
        <div className="flex flex-wrap gap-2">
          <Button onClick={startNow} disabled={create.isPending}>
            <MEETING_TYPES.meeting.icon /> Start meeting now
          </Button>
          <CreateMeetingDialog type="meeting">
            <Button variant="outline">
              <Plus /> Create meeting
            </Button>
          </CreateMeetingDialog>
          {(["pair", "interview"] satisfies MeetingType[]).map((type) => {
            const { icon: Icon, start } = MEETING_TYPES[type];
            return (
              <CreateMeetingDialog key={type} type={type}>
                <Button variant="outline">
                  <Icon /> {start}
                </Button>
              </CreateMeetingDialog>
            );
          })}
        </div>
      </div>
      <JoinMeetingForm />
    </section>
  );
}

const VERB: Record<ActivityItem["kind"], string> = {
  hosted: "Hosted",
  joined: "Joined",
  snippet: "Shared a snippet in",
  feedback: "Wrote feedback for",
};

function ActivityList({ items }: { items: ActivityItem[] }) {
  if (items.length === 0) {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Activity className="size-4" aria-hidden="true" /> Nothing yet
      </p>
    );
  }
  return (
    <ol className="space-y-3 text-sm">
      {items.map((item) => (
        <li key={item.id}>
          <p>
            {VERB[item.kind]}{" "}
            <Link
              to="/history/$code"
              params={{ code: item.meetingCode }}
              className="font-medium text-peer underline-offset-4 hover:underline"
            >
              {item.meetingTitle}
            </Link>
          </p>
          <time dateTime={item.at} className="text-xs text-muted-foreground">
            {formatDateTime(item.at)}
          </time>
        </li>
      ))}
    </ol>
  );
}
