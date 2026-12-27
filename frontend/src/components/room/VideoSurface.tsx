import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

/** Always muted. Remote sound is played by RemoteAudio, independent of layout. */
export function VideoSurface({
  source,
  mirrored = false,
  contain = false,
  label,
}: {
  source: MediaStream | MediaStreamTrack;
  mirrored?: boolean;
  contain?: boolean;
  label: string;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    element.srcObject = source instanceof MediaStream ? source : new MediaStream([source]);
    return () => {
      element.srcObject = null;
    };
  }, [source]);
  return (
    <video
      ref={ref}
      autoPlay
      playsInline
      muted
      aria-label={label}
      className={cn(
        "absolute inset-0 size-full",
        contain ? "object-contain" : "object-cover",
        mirrored && "-scale-x-100",
      )}
    />
  );
}

export function RemoteAudio({ stream }: { stream: MediaStream }) {
  const ref = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    element.srcObject = stream;
    return () => {
      element.srcObject = null;
    };
  }, [stream]);
  return <audio ref={ref} autoPlay />;
}
