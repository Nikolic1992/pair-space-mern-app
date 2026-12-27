import { Mic, MicOff, Settings2, Video, VideoOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { LocalMedia } from "@/lib/local-media";
import { useStore } from "@/lib/store";

export function DeviceControls({ media }: { media: LocalMedia }) {
  const { audio, video, devices, micId, cameraId } = useStore(media);
  const groups = [
    { kind: "audio", title: "Microphone", input: "audioinput", selected: micId },
    { kind: "video", title: "Camera", input: "videoinput", selected: cameraId },
  ] as const;

  return (
    <>
      <Button
        size="icon-lg"
        variant={audio ? "secondary" : "destructive"}
        onClick={() => void media.setAudio(!audio)}
        aria-label={audio ? "Mute microphone" : "Unmute microphone"}
        title={audio ? "Mute microphone" : "Unmute microphone"}
      >
        {audio ? <Mic /> : <MicOff />}
      </Button>
      <Button
        size="icon-lg"
        variant={video ? "secondary" : "destructive"}
        onClick={() => void media.setVideo(!video)}
        aria-label={video ? "Turn camera off" : "Turn camera on"}
        title={video ? "Turn camera off" : "Turn camera on"}
      >
        {video ? <Video /> : <VideoOff />}
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button size="icon-lg" variant="ghost" aria-label="Choose devices" title="Choose devices">
            <Settings2 />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent className="max-w-80">
          {groups.map(({ kind, title, input, selected }) => {
            const options = devices.filter((device) => device.kind === input);
            return (
              <div key={kind}>
                <DropdownMenuLabel>{title}</DropdownMenuLabel>
                {options.length === 0 && (
                  <p className="px-2 pb-2 text-sm text-muted-foreground">None found</p>
                )}
                <DropdownMenuRadioGroup
                  value={selected ?? ""}
                  onValueChange={(id) => void media.selectDevice(kind, id)}
                >
                  {options.map((device) => (
                    <DropdownMenuRadioItem key={device.deviceId} value={device.deviceId}>
                      <span className="truncate">{device.label}</span>
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </div>
            );
          })}
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}
