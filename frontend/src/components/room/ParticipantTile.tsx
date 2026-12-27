import type { PublicUser } from "@contracts";
import { MicOff, MonitorUp } from "lucide-react";
import type { ReactNode } from "react";
import { UserAvatar } from "@/components/UserAvatar";
import { cn } from "@/lib/utils";
import { VideoSurface } from "./VideoSurface";

interface TileProps {
  user: PublicUser;
  self?: boolean;
  source: MediaStream | MediaStreamTrack | null;
  muted: boolean;
  sharing: boolean;
  /** Covers the video, e.g. while reconnecting. */
  overlay?: ReactNode;
  onSelect?: () => void;
  className?: string;
}

export function ParticipantTile(props: TileProps) {
  const { user, self = false, source, muted, sharing, overlay, onSelect, className } = props;
  const name = self ? `${user.name} (you)` : user.name;
  return (
    <figure
      data-testid={self ? "self-tile" : "remote-tile"}
      className={cn(
        "relative grid min-h-0 min-w-0 place-items-center overflow-hidden rounded-xl bg-tile text-white",
        className,
      )}
    >
      {source ? (
        <VideoSurface
          source={source}
          mirrored={self && !sharing}
          contain={sharing}
          label={sharing ? `${name}'s screen` : `${name}'s camera`}
        />
      ) : (
        !overlay && <UserAvatar user={user} self={self} className="size-16 text-xl sm:size-20 sm:text-2xl" />
      )}
      {overlay && (
        <div className="absolute inset-0 grid place-content-center justify-items-center gap-3 bg-black/65 p-4 text-center text-sm">
          {overlay}
        </div>
      )}
      <figcaption
        className={cn(
          "pointer-events-none absolute bottom-2 left-2 flex max-w-[calc(100%-1rem)] items-center gap-1.5 rounded-md border-l-2 bg-black/65 px-2 py-1 text-xs",
          self ? "border-primary" : "border-peer",
        )}
      >
        <span className="truncate">{name}</span>
        {muted && <MicOff className="size-3.5 shrink-0" aria-label="Muted" />}
        {sharing && <MonitorUp className="size-3.5 shrink-0" aria-label="Sharing their screen" />}
      </figcaption>
      {onSelect && (
        <button
          type="button"
          onClick={onSelect}
          aria-label={`Show ${name} large`}
          className="absolute inset-0 rounded-xl outline-none focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:ring-inset"
        />
      )}
    </figure>
  );
}
