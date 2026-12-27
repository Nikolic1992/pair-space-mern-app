import type { RoomParticipant } from "@contracts";
import { Loader2, MonitorUp } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Button } from "@/components/ui/button";
import type { LocalMedia } from "@/lib/local-media";
import type { RemoteParticipant, RoomSession } from "@/lib/room-session";
import { useStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import { ParticipantTile } from "./ParticipantTile";
import { RemoteAudio } from "./VideoSurface";

const GRID = ["", "grid-cols-1", "sm:grid-cols-2", "grid-cols-2", "grid-cols-2", "grid-cols-2 lg:grid-cols-3", "grid-cols-2 lg:grid-cols-3"];

function connectionOverlay(person: RemoteParticipant, onRetry: () => void): ReactNode {
  if (person.status === "failed") {
    return (
      <>
        <p className="max-w-xs">
          Could not connect to {person.name}. One of your networks may be blocking direct calls.
        </p>
        <Button size="sm" variant="secondary" className="relative z-10" onClick={onRetry}>
          Try again
        </Button>
      </>
    );
  }
  if (person.status === "connected") return null;
  return (
    <p role="status" className="flex items-center gap-2">
      <Loader2 className="size-4 animate-spin" aria-hidden="true" />
      {person.status === "reconnecting" ? "Reconnecting" : "Connecting"}
    </p>
  );
}

export function VideoStage({
  session,
  self,
  media,
}: {
  session: RoomSession;
  self: RoomParticipant;
  media: LocalMedia;
}) {
  const { participants } = useStore(session);
  const local = useStore(media);
  const [pinned, setPinned] = useState<string | null>(null);

  const sharers = participants.filter((person) => person.media.screen);
  // Someone's screen always gets the room. With several, the chosen one wins.
  const spotlight = sharers.find((person) => person.id === pinned) ?? sharers[0];

  const remoteTile = (person: RemoteParticipant, className?: string, onSelect?: () => void) => (
    <ParticipantTile
      key={person.id}
      user={person}
      source={person.media.video || person.media.screen ? person.stream : null}
      muted={!person.media.audio}
      sharing={person.media.screen}
      overlay={connectionOverlay(person, () => session.retryPeer(person.id))}
      onSelect={onSelect}
      className={className}
    />
  );
  const selfTile = (className?: string) => (
    <ParticipantTile
      key="self"
      user={self}
      self
      source={local.screen ? null : local.cameraTrack}
      muted={!local.audio}
      sharing={local.screen}
      overlay={
        local.screen && (
          <>
            <MonitorUp className="size-5" aria-hidden="true" />
            <p>You're sharing your screen</p>
            <Button size="sm" variant="secondary" onClick={media.stopScreen}>
              Stop sharing
            </Button>
          </>
        )
      }
      className={className}
    />
  );

  return (
    <section aria-label="Video" className="flex min-h-0 flex-1 flex-col gap-2 p-2 sm:gap-3 sm:p-3">
      {spotlight ? (
        <>
          {remoteTile(spotlight, "flex-1")}
          <div className="flex h-24 shrink-0 gap-2 overflow-x-auto sm:h-32 sm:gap-3">
            {participants
              .filter((person) => person !== spotlight)
              .map((person) =>
                remoteTile(
                  person,
                  "aspect-video h-full shrink-0",
                  person.media.screen ? () => setPinned(person.id) : undefined,
                ),
              )}
            {selfTile("aspect-video h-full shrink-0")}
          </div>
        </>
      ) : (
        <div
          className={cn(
            "grid min-h-0 flex-1 auto-rows-fr gap-2 sm:gap-3",
            GRID[Math.min(participants.length + 1, GRID.length - 1)],
          )}
        >
          {participants.map((person) => remoteTile(person))}
          {selfTile()}
        </div>
      )}
      {participants.map(
        (person) => person.stream && <RemoteAudio key={person.id} stream={person.stream} />,
      )}
    </section>
  );
}
