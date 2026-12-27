import { Link } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { useEffect, useEffectEvent, useState } from "react";
import { Logo } from "@/components/Logo";
import { UserAvatar } from "@/components/UserAvatar";
import { Button } from "@/components/ui/button";
import { MEETING_TYPES } from "@/constants/meeting-types";
import { keys, useMe, useMeeting } from "@/hooks/queries";
import { useSocketEvent } from "@/hooks/useSocket";
import { api, errorMessage } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import type { LocalMedia } from "@/lib/local-media";
import { useStore } from "@/lib/store";
import { DeviceControls } from "./DeviceControls";
import { VideoSurface } from "./VideoSurface";

export function Lobby({
  code,
  media,
  onEnter,
}: {
  code: string;
  media: LocalMedia;
  onEnter: () => void;
}) {
  const client = useQueryClient();
  const { data: me } = useMe();
  const [asked, setAsked] = useState(false);
  // The socket delivers the host's answer. Polling covers a missed event.
  const { data: meeting } = useMeeting(code, asked);
  const state = useStore(media);

  const join = useMutation({
    mutationFn: () => api.joinMeeting(code),
    onSuccess: (next) => {
      client.setQueryData(keys.meeting(code), next);
      setAsked(true);
    },
  });
  useSocketEvent("meeting:admission", (event) => {
    if (event.code === code) void client.invalidateQueries({ queryKey: keys.meeting(code) });
  });

  const admission = meeting?.admission;
  const enter = useEffectEvent(onEnter);
  useEffect(() => {
    if (asked && admission === "admitted") enter();
  }, [asked, admission]);

  if (!meeting) return null;
  const waiting = asked && admission === "pending";
  const mustAsk = meeting.isPrivate && (admission === "none" || admission === "pending");
  const problems = [state.videoError, state.audioError].filter(Boolean);

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex items-center justify-between border-b px-4 py-3 sm:px-6">
        <Link to="/dashboard" className="rounded-md">
          <Logo />
        </Link>
        <Button asChild variant="ghost" size="sm">
          <Link to="/dashboard">Back to dashboard</Link>
        </Button>
      </header>
      <main className="mx-auto grid w-full max-w-5xl flex-1 content-center items-center gap-8 px-4 py-8 sm:px-6 lg:grid-cols-[3fr_2fr] lg:gap-12">
        <div className="space-y-3">
          <div className="relative grid aspect-video place-items-center overflow-hidden rounded-xl bg-tile text-white">
            {state.cameraTrack ? (
              <VideoSurface source={state.cameraTrack} mirrored label="Your camera preview" />
            ) : !state.ready ? (
              <p className="px-6 text-center text-sm">Allow your camera and microphone to continue</p>
            ) : (
              me && <UserAvatar user={me} self className="size-20 text-2xl" />
            )}
          </div>
          <div className="flex justify-center gap-2">
            <DeviceControls media={media} />
          </div>
          {problems.length > 0 && (
            <ul role="status" className="space-y-1 text-sm text-muted-foreground">
              {problems.map((problem) => (
                <li key={problem}>{problem}</li>
              ))}
              <li>You can still join without it.</li>
            </ul>
          )}
        </div>

        <div className="space-y-6">
          <div className="space-y-2">
            <p className="text-sm text-muted-foreground">
              {MEETING_TYPES[meeting.type].label}
              {meeting.scheduledFor && `, ${formatDateTime(meeting.scheduledFor)}`}
            </p>
            <h1 className="text-3xl font-semibold tracking-tight wrap-break-word">
              {meeting.title}
            </h1>
            <p className="text-muted-foreground">
              {meeting.isHost ? "You're the host" : `Hosted by ${meeting.host.name}`}
            </p>
          </div>

          {admission === "denied" ? (
            <p role="alert">The host declined this request. Contact them if that's a mistake.</p>
          ) : waiting ? (
            <p role="status" className="flex items-center gap-2.5">
              <Loader2 className="size-4 animate-spin text-peer" aria-hidden="true" />
              Waiting for {meeting.host.name} to let you in
            </p>
          ) : (
            <Button size="lg" disabled={!state.ready || join.isPending} onClick={() => join.mutate()}>
              {mustAsk ? "Ask to join" : "Join now"}
            </Button>
          )}
          {join.isError && (
            <p role="alert" className="text-sm text-destructive">
              {errorMessage(join.error)}
            </p>
          )}
        </div>
      </main>
    </div>
  );
}
