import type { MeetingPreview, RoomParticipant } from "@contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ChevronUp, MonitorUp, MonitorX, PanelRight, PhoneOff } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { toast } from "sonner";
import { CopyButton } from "@/components/CopyButton";
import { FeedbackForm } from "@/components/FeedbackForm";
import { Logo } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { appendMessage, keys, useInterview, useJoinRequests } from "@/hooks/queries";
import { useSocketEvent } from "@/hooks/useSocket";
import { api, errorMessage } from "@/lib/api";
import { type LocalMedia, canShareScreen } from "@/lib/local-media";
import { meetingUrl } from "@/lib/meeting-link";
import type { AppSocket, RoomSession } from "@/lib/room-session";
import { useStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import { ChatPanel } from "./ChatPanel";
import { DeviceControls } from "./DeviceControls";
import { InterviewTimer, PrivateNotes, QuestionsPanel } from "./InterviewPanel";
import { NotesPanel } from "./NotesPanel";
import { PeoplePanel } from "./PeoplePanel";
import { SnippetsPanel } from "./SnippetsPanel";
import { VideoStage } from "./VideoStage";

const isWide = () => window.matchMedia("(min-width: 64rem)").matches;
const FIRST_TAB = { meeting: "chat", pair: "notes", interview: "questions" };

export function Room({
  meeting,
  session,
  self,
  media,
  socket,
}: {
  meeting: MeetingPreview;
  session: RoomSession;
  self: RoomParticipant;
  media: LocalMedia;
  socket: AppSocket;
}) {
  const { code, type, isHost } = meeting;
  const client = useQueryClient();
  const { status, participants } = useStore(session);
  const online = status.phase === "joined";
  const [panelOpen, setPanelOpen] = useState(isWide);
  const [tab, setTab] = useState(FIRST_TAB[type]);
  const [unread, setUnread] = useState(0);
  const chatVisible = panelOpen && tab === "chat";

  useSocketEvent("chat:message", (message) => {
    appendMessage(client, code, message);
    if (!chatVisible) setUnread((count) => count + 1);
  });
  useSocketEvent("snippets:changed", () => {
    void client.invalidateQueries({ queryKey: keys.pair(code) });
  });
  useSocketEvent("interview:changed", () => {
    void client.invalidateQueries({ queryKey: keys.interview(code) });
  });
  useSocketEvent("requests:changed", (event) => {
    if (event.code === code) void client.invalidateQueries({ queryKey: keys.requests(code) });
  });

  const { audio, audioError, videoError } = useStore(media);
  useEffect(() => {
    if (audioError) toast.error(audioError, { id: "audio-error" });
    else toast.dismiss("audio-error");
  }, [audioError]);
  useEffect(() => {
    if (videoError) toast.error(videoError, { id: "video-error" });
    else toast.dismiss("video-error");
  }, [videoError]);

  const { data: requests = [] } = useJoinRequests(code, isHost);
  const openTab = (next: string) => {
    setTab(next);
    if (next === "chat") setUnread(0);
  };
  const togglePanel = () => {
    setPanelOpen(!panelOpen);
    if (!panelOpen && tab === "chat") setUnread(0);
  };

  return (
    <div className="flex h-dvh flex-col bg-stage">
      <header className="flex min-h-13 items-center gap-3 border-b bg-background px-3 py-2">
        <Logo wordmark={false} />
        <h1 className="min-w-0 flex-1 truncate font-medium">{meeting.title}</h1>
        {type === "interview" && <InterviewTimer code={code} />}
        <CopyButton text={meetingUrl(code)} label="Copy link" className="max-sm:hidden" />
      </header>

      {status.phase === "reconnecting" && (
        <p role="status" className="bg-mine-soft px-4 py-2 text-center text-sm">
          Reconnecting to PairSpace. Your call continues if it can.
        </p>
      )}

      <div className="flex min-h-0 flex-1">
        <main className="flex min-w-0 flex-1 flex-col">
          {participants.length === 0 && (
            <p className="px-4 pt-3 text-center text-sm text-muted-foreground">
              You're the only one here. Share the link to bring someone in.
            </p>
          )}
          <VideoStage session={session} self={self} media={media} />
        </main>
        {panelOpen && (
          <aside
            aria-label="Meeting panel"
            className={cn(
              "flex flex-col bg-background max-lg:fixed max-lg:inset-x-0 max-lg:top-13 max-lg:bottom-17 max-lg:z-20 lg:border-l",
              type === "meeting" ? "lg:w-90" : "lg:w-[clamp(24rem,42vw,44rem)]",
            )}
          >
            <Tabs value={tab} onValueChange={openTab} className="min-h-0 flex-1 gap-0">
              <PanelTabs type={type} isHost={isHost} unread={unread} requests={requests.length} />
              <Panel value="chat">
                <ChatPanel code={code} selfId={self.id} online={online} />
              </Panel>
              <Panel value="people">
                <PeoplePanel meeting={meeting} session={session} self={self} micOn={audio} />
              </Panel>
              {type === "pair" && (
                <>
                  <Panel value="notes">
                    <NotesPanel code={code} socket={socket} />
                  </Panel>
                  <Panel value="snippets">
                    <SnippetsPanel code={code} isHost={isHost} />
                  </Panel>
                </>
              )}
              {type === "interview" && (
                <>
                  <Panel value="questions">
                    <QuestionsPanel code={code} />
                  </Panel>
                  {isHost && <InterviewerPanels code={code} />}
                </>
              )}
            </Tabs>
          </aside>
        )}
      </div>

      <footer className="flex min-h-17 items-center justify-center gap-1.5 border-t sm:gap-2 bg-background px-3 py-3">
        <DeviceControls media={media} />
        <ScreenButton media={media} />
        <Button
          size="icon-lg"
          variant={panelOpen ? "secondary" : "ghost"}
          onClick={togglePanel}
          aria-pressed={panelOpen}
          aria-label="Meeting panel"
          title="Meeting panel"
          className="relative"
        >
          <PanelRight />
          {!panelOpen && unread + requests.length > 0 && (
            <span className="absolute top-1 right-1 size-2 rounded-full bg-primary" />
          )}
        </Button>
        <LeaveControls code={code} isHost={isHost} onLeave={() => session.leave()} />
      </footer>
    </div>
  );
}

function PanelTabs({
  type,
  isHost,
  unread,
  requests,
}: {
  type: MeetingPreview["type"];
  isHost: boolean;
  unread: number;
  requests: number;
}) {
  const tabs: [string, string, number?][] = [
    ...(type === "pair" ? ([["notes", "Notes"], ["snippets", "Snippets"]] as [string, string][]) : []),
    ...(type === "interview" ? ([["questions", "Questions"]] as [string, string][]) : []),
    ...(type === "interview" && isHost
      ? ([["private", "My notes"], ["feedback", "Feedback"]] as [string, string][])
      : []),
    ["chat", "Chat", unread],
    ["people", "People", requests],
  ];
  return (
    <TabsList className="h-11 w-full justify-start gap-1 overflow-x-auto rounded-none border-b bg-transparent px-2">
      {tabs.map(([value, label, count]) => (
        <TabsTrigger
          key={value}
          value={value}
          className="flex-none data-[state=active]:bg-accent data-[state=active]:shadow-none dark:data-[state=active]:border-transparent dark:data-[state=active]:bg-accent"
        >
          {label}
          {Boolean(count) && (
            <span className="rounded-full bg-primary px-1.5 text-xs font-medium text-primary-foreground">
              {count}
            </span>
          )}
        </TabsTrigger>
      ))}
    </TabsList>
  );
}

function Panel({ value, children }: { value: string; children: ReactNode }) {
  return (
    <TabsContent value={value} className="min-h-0 overflow-hidden">
      {children}
    </TabsContent>
  );
}

function InterviewerPanels({ code }: { code: string }) {
  const { data } = useInterview(code);
  if (!data || data.viewerRole !== "interviewer") return null;
  return (
    <>
      <Panel value="private">
        <PrivateNotes code={code} initial={data.privateNotes ?? ""} />
      </Panel>
      <Panel value="feedback">
        <div className="h-full overflow-y-auto p-4">
          <FeedbackForm code={code} feedback={data.feedback ?? null} />
        </div>
      </Panel>
    </>
  );
}

function ScreenButton({ media }: { media: LocalMedia }) {
  const { screen } = useStore(media);
  if (!canShareScreen()) return null;
  const label = screen ? "Stop sharing screen" : "Share screen";
  const toggle = async () => {
    if (screen) return media.stopScreen();
    const problem = await media.startScreen();
    if (problem) toast.error(problem);
  };
  return (
    <Button
      size="icon-lg"
      variant={screen ? "default" : "secondary"}
      onClick={() => void toggle()}
      aria-label={label}
      title={label}
    >
      {screen ? <MonitorX /> : <MonitorUp />}
    </Button>
  );
}

function LeaveControls({
  code,
  isHost,
  onLeave,
}: {
  code: string;
  isHost: boolean;
  onLeave: () => void;
}) {
  const end = useMutation({
    mutationFn: () => api.endMeeting(code),
    // The "meeting:ended" event does the rest, for everyone at once.
    onError: (error) => toast.error(errorMessage(error)),
  });
  return (
    <div className="ml-1 flex sm:ml-2">
      <Button
        variant="destructive"
        onClick={onLeave}
        className={cn("h-10", isHost && "rounded-r-none")}
      >
        <PhoneOff /> <span className="max-sm:sr-only">Leave</span>
      </Button>
      {isHost && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="destructive"
              className="h-10 rounded-l-none border-l border-white/25 px-2"
              aria-label="More ways to leave"
            >
              <ChevronUp />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" side="top">
            <DropdownMenuItem
              variant="destructive"
              disabled={end.isPending}
              onSelect={() => end.mutate()}
            >
              <PhoneOff /> End for everyone
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );
}
