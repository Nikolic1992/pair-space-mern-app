import type { MeetingPreview } from "@contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useParams } from "@tanstack/react-router";
import { type ReactNode, useEffect, useState } from "react";
import { ErrorState, PageLoader } from "@/components/Feedback";
import { Logo } from "@/components/Logo";
import { Lobby } from "@/components/room/Lobby";
import { Room } from "@/components/room/Room";
import { Button } from "@/components/ui/button";
import { keys, useMeeting } from "@/hooks/queries";
import { useSocket } from "@/hooks/useSocket";
import { api } from "@/lib/api";
import { LocalMedia } from "@/lib/local-media";
import { type AppSocket, RoomSession, type RoomStatus } from "@/lib/room-session";
import { useStore } from "@/lib/store";

export default function MeetingRoomPage() {
  const { code } = useParams({ from: "/protected/m/$code" });
  // Remounting per code guarantees that one room is left before the next is entered.
  return <MeetingGate key={code} code={code.toLowerCase()} />;
}

function MeetingGate({ code }: { code: string }) {
  const { data: meeting, error, refetch } = useMeeting(code);
  const [visit, setVisit] = useState(0);

  if (!meeting) {
    if (!error) return <PageLoader label="Loading meeting" />;
    return (
      <Notice title="This meeting can't be opened">
        <ErrorState error={error} onRetry={() => void refetch()} />
      </Notice>
    );
  }
  if (visit === 0 && (meeting.status === "ended" || meeting.status === "expired")) {
    return (
      <Notice title={meeting.status === "ended" ? "This meeting has ended" : "This link has expired"}>
        {meeting.status === "ended" && meeting.admission === "admitted" && <DetailsLink code={code} />}
      </Notice>
    );
  }
  return <Visit key={visit} meeting={meeting} onRejoin={() => setVisit(visit + 1)} />;
}

/** From the lobby to leaving. Local devices live exactly as long as this does. */
function Visit({ meeting, onRejoin }: { meeting: MeetingPreview; onRejoin: () => void }) {
  const [media] = useState(() => new LocalMedia());
  const [entered, setEntered] = useState(false);
  const socket = useSocket();

  useEffect(() => {
    void media.start();
    return () => media.stop();
  }, [media]);

  if (!entered) {
    return <Lobby code={meeting.code} media={media} onEnter={() => setEntered(true)} />;
  }
  if (!socket) return <PageLoader label="Connecting" />;
  return <Call meeting={meeting} media={media} socket={socket} onRejoin={onRejoin} />;
}

function Call({
  meeting,
  media,
  socket,
  onRejoin,
}: {
  meeting: MeetingPreview;
  media: LocalMedia;
  socket: AppSocket;
  onRejoin: () => void;
}) {
  const { code } = meeting;
  const ice = useQuery({ queryKey: ["ice"], queryFn: api.ice, staleTime: Infinity });
  const [session, setSession] = useState<RoomSession | null>(null);
  const iceServers = ice.data?.iceServers;

  useEffect(() => {
    if (!iceServers) return;
    const next = new RoomSession({ socket, code, media, iceServers });
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the session needs a matching cleanup
    setSession(next);
    return () => next.dispose();
  }, [socket, code, media, iceServers]);

  if (ice.error) {
    return (
      <Notice title="Can't start the call">
        <ErrorState error={ice.error} onRetry={() => void ice.refetch()} />
      </Notice>
    );
  }
  if (!session) return <PageLoader label="Joining" />;
  return (
    <CallView
      meeting={meeting}
      session={session}
      media={media}
      socket={socket}
      onRejoin={onRejoin}
    />
  );
}

function CallView({
  meeting,
  session,
  media,
  socket,
  onRejoin,
}: {
  meeting: MeetingPreview;
  session: RoomSession;
  media: LocalMedia;
  socket: AppSocket;
  onRejoin: () => void;
}) {
  const client = useQueryClient();
  const { status, self } = useStore(session);
  const { phase } = status;

  useEffect(() => {
    if (phase === "joined") {
      // Covers anything that happened before joining or while disconnected.
      void client.invalidateQueries({ queryKey: keys.meeting(meeting.code) });
    }
    if (phase === "left" || phase === "ended") {
      void client.invalidateQueries({ queryKey: keys.dashboard });
      void client.invalidateQueries({ queryKey: keys.meetings });
      void client.invalidateQueries({ queryKey: keys.meeting(meeting.code) });
    }
  }, [phase, client, meeting.code]);

  if (self && (phase === "joined" || phase === "reconnecting")) {
    return <Room meeting={meeting} session={session} self={self} media={media} socket={socket} />;
  }
  return <CallNotice status={status} code={meeting.code} onRejoin={onRejoin} onRetry={() => session.retryJoin()} />;
}

function CallNotice({
  status,
  code,
  onRejoin,
  onRetry,
}: {
  status: RoomStatus;
  code: string;
  onRejoin: () => void;
  onRetry: () => void;
}) {
  switch (status.phase) {
    case "left":
      return (
        <Notice title="You left the meeting">
          <Button onClick={onRejoin}>Rejoin</Button>
        </Notice>
      );
    case "replaced":
      return (
        <Notice title="You joined from another tab">
          <p className="text-muted-foreground">Your call moved there. You can bring it back here.</p>
          <Button onClick={onRejoin}>Use this tab</Button>
        </Notice>
      );
    case "ended":
      return (
        <Notice title="This meeting has ended">
          <DetailsLink code={code} />
        </Notice>
      );
    case "error":
      return (
        <Notice title="Can't join right now">
          <p role="alert" className="text-muted-foreground">
            {status.message}
          </p>
          <Button onClick={onRetry}>Try again</Button>
        </Notice>
      );
    default:
      return <PageLoader label="Joining" />;
  }
}

const DetailsLink = ({ code }: { code: string }) => (
  <Button asChild>
    <Link to="/history/$code" params={{ code }}>
      See details
    </Link>
  </Button>
);

function Notice({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-start justify-center gap-4 p-6">
      <Logo />
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      {children}
      <Button asChild variant="outline">
        <Link to="/dashboard">Back to dashboard</Link>
      </Button>
    </main>
  );
}
