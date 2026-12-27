import { Camera, CameraOff } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { VideoSurface } from "@/components/room/VideoSurface";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { describeMediaError } from "@/lib/local-media";
import { cn } from "@/lib/utils";
import { InterviewScene } from "./InterviewScene";
import { MeetingScene } from "./MeetingScene";
import { NotesScene } from "./NotesScene";
import { Portrait } from "./Portrait";
import { PARTNER, VISITOR } from "./partner";

export type Mode = "pair" | "interview" | "meeting";

const SCENES: [Mode, string, () => ReactNode][] = [
  ["pair", "Pair session", NotesScene],
  ["interview", "Interview", InterviewScene],
  ["meeting", "Meeting", MeetingScene],
];

/** A room the visitor can use before having an account. Nothing leaves the page. */
export function DemoRoom({ mode, onModeChange }: { mode: Mode; onModeChange: (mode: Mode) => void }) {
  return (
    <Tabs
      value={mode}
      onValueChange={(value) => onModeChange(value as Mode)}
      aria-label="Demo room"
      role="region"
      className="gap-0 overflow-hidden rounded-xl border bg-card shadow-xl shadow-black/10"
    >
      <div className="flex items-center justify-between gap-3 border-b px-3 py-2">
        <TabsList>
          {SCENES.map(([value, label]) => (
            <TabsTrigger key={value} value={value}>
              {label}
            </TabsTrigger>
          ))}
        </TabsList>
        <span className="hidden text-xs text-muted-foreground sm:block">
          Live demo with a scripted partner
        </span>
      </div>
      <div className="grid sm:h-[26rem] sm:grid-cols-[11rem_1fr] lg:h-[34rem] lg:grid-cols-[17rem_1fr]">
        <div className="grid grid-cols-2 gap-2 border-b bg-stage p-2 sm:grid-cols-1 sm:grid-rows-2 sm:border-r sm:border-b-0">
          <Tile name={PARTNER.name}>
            <Portrait who="mira" className="absolute bottom-0 left-1/2 max-w-none -translate-x-1/2 h-[88%]" />
          </Tile>
          <VisitorTile />
        </div>
        {SCENES.map(([value, , Scene]) => (
          <TabsContent key={value} value={value} className="min-h-0 min-w-0 animate-in duration-300 fade-in">
            <Scene />
          </TabsContent>
        ))}
      </div>
    </Tabs>
  );
}

function Tile({ name, mine = false, children }: { name: string; mine?: boolean; children: ReactNode }) {
  return (
    <div className="relative grid min-h-28 place-items-center overflow-hidden rounded-lg bg-tile text-white">
      {children}
      <span
        className={cn(
          "absolute bottom-1.5 left-1.5 rounded-md border-l-2 bg-black/65 px-1.5 py-0.5 text-xs",
          mine ? "border-primary" : "border-peer",
        )}
      >
        {name}
      </span>
    </div>
  );
}

/** The visitor's own camera, only when asked for, and only shown to them. */
function VisitorTile() {
  const [wanted, setWanted] = useState(false);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (!wanted) return;
    let active: MediaStream | null = null;
    let cancelled = false;
    const release = (media: MediaStream) => media.getTracks().forEach((track) => track.stop());
    const open = async () => {
      try {
        if (!navigator.mediaDevices) throw new DOMException("", "NotFoundError");
        const media = await navigator.mediaDevices.getUserMedia({ video: true });
        if (cancelled) return release(media);
        active = media;
        setStream(media);
      } catch (reason) {
        if (cancelled) return;
        setError(describeMediaError(reason, "video"));
        setWanted(false);
      }
    };
    void open();
    return () => {
      cancelled = true;
      if (active) release(active);
      setStream(null);
    };
  }, [wanted]);

  const toggle = () => {
    setError(undefined);
    setWanted(!wanted);
  };
  return (
    <Tile name={VISITOR.name} mine>
      {stream ? (
        <VideoSurface source={stream} mirrored label="Your camera" />
      ) : (
        <span role={error ? "alert" : undefined} className="px-2 pb-6 text-center text-[11px] leading-tight text-white/85">
          {error ?? "Only you will see it."}
        </span>
      )}
      <Button
        size="xs"
        variant={stream ? "secondary" : "default"}
        onClick={toggle}
        className={cn("absolute", stream ? "top-1.5 right-1.5" : "mt-6")}
        aria-label={wanted ? "Turn my camera off" : "Try my camera"}
      >
        {wanted ? <CameraOff /> : <Camera />} {!wanted && "Try my camera"}
      </Button>
    </Tile>
  );
}
