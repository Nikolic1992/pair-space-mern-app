import type { MeetingPreview, MeetingRole, RoomParticipant } from "@contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Mic, MicOff } from "lucide-react";
import { type FormEvent, useState } from "react";
import { toast } from "sonner";
import { CopyButton } from "@/components/CopyButton";
import { Field } from "@/components/Field";
import { UserAvatar } from "@/components/UserAvatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { keys, useJoinRequests } from "@/hooks/queries";
import { api, errorMessage } from "@/lib/api";
import { meetingUrl } from "@/lib/meeting-link";
import type { RoomSession } from "@/lib/room-session";
import { useStore } from "@/lib/store";

const ROLE: Record<MeetingRole, string> = {
  host: "Host",
  participant: "Participant",
  interviewer: "Interviewer",
  candidate: "Candidate",
};
const STATUS = {
  connecting: "Connecting",
  connected: "Connected",
  reconnecting: "Reconnecting",
  failed: "Can't connect",
};

export function PeoplePanel({
  meeting,
  session,
  self,
  micOn,
}: {
  meeting: MeetingPreview;
  session: RoomSession;
  self: RoomParticipant;
  micOn: boolean;
}) {
  const { participants } = useStore(session);
  return (
    <div className="h-full space-y-6 overflow-y-auto p-4">
      {meeting.isHost && <JoinRequests code={meeting.code} />}
      <section className="space-y-2">
        <h3 className="text-sm font-medium">
          In the room ({participants.length + 1} of {meeting.maxParticipants})
        </h3>
        <ul className="space-y-1">
          <Person user={self} self detail={ROLE[self.role]} micOn={micOn} />
          {participants.map((person) => (
            <Person
              key={person.id}
              user={person}
              detail={`${ROLE[person.role]} · ${person.online ? STATUS[person.status] : "Offline"}`}
              micOn={person.media.audio}
            />
          ))}
        </ul>
      </section>
      <section className="space-y-3">
        <h3 className="text-sm font-medium">Invite</h3>
        <div className="flex items-center gap-2 rounded-md bg-muted py-1.5 pr-1.5 pl-3">
          <code className="min-w-0 flex-1 truncate text-sm">{meeting.code}</code>
          <CopyButton text={meetingUrl(meeting.code)} label="Copy link" />
        </div>
        {meeting.isHost && <InviteForm code={meeting.code} />}
      </section>
    </div>
  );
}

function Person({
  user,
  self = false,
  detail,
  micOn,
}: {
  user: RoomParticipant;
  self?: boolean;
  detail: string;
  micOn: boolean;
}) {
  const Icon = micOn ? Mic : MicOff;
  return (
    <li className="flex items-center gap-3 py-1.5">
      <UserAvatar user={user} self={self} className="size-8 text-xs" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{self ? `${user.name} (you)` : user.name}</p>
        <p className="text-xs text-muted-foreground">{detail}</p>
      </div>
      <Icon className="size-4 text-muted-foreground" aria-label={micOn ? "Mic on" : "Muted"} />
    </li>
  );
}

function JoinRequests({ code }: { code: string }) {
  const client = useQueryClient();
  const { data: requests = [] } = useJoinRequests(code, true);
  const decide = useMutation({
    mutationFn: ({ id, admit }: { id: string; admit: boolean }) => api.decide(code, id, admit),
    onSettled: () => client.invalidateQueries({ queryKey: keys.requests(code) }),
    onError: (error) => toast.error(errorMessage(error)),
  });
  if (requests.length === 0) return null;
  return (
    <section className="space-y-2 rounded-lg bg-mine-soft p-3">
      <h3 className="text-sm font-medium">Waiting to join</h3>
      <ul className="space-y-2">
        {requests.map(({ user }) => (
          <li key={user.id} className="flex items-center gap-2">
            <UserAvatar user={user} className="size-7 text-xs" />
            <span className="min-w-0 flex-1 truncate text-sm">{user.name}</span>
            <Button
              size="sm"
              variant="ghost"
              disabled={decide.isPending}
              onClick={() => decide.mutate({ id: user.id, admit: false })}
            >
              Decline
            </Button>
            <Button
              size="sm"
              disabled={decide.isPending}
              onClick={() => decide.mutate({ id: user.id, admit: true })}
            >
              Admit
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function InviteForm({ code }: { code: string }) {
  const [email, setEmail] = useState("");
  const invite = useMutation({
    mutationFn: () => api.invite(code, email.trim()),
    onSuccess: () => {
      toast.success(`If ${email.trim()} has a PairSpace account, they can now join`);
      setEmail("");
    },
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    invite.mutate();
  };
  return (
    <form onSubmit={submit}>
      <Field
        id="invite-email"
        label="Ring someone on PairSpace"
        hint="They get a notification if they're online."
        error={invite.isError ? errorMessage(invite.error) : undefined}
      >
        <div className="flex gap-2">
          <Input
            id="invite-email"
            type="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="name@company.com"
            aria-describedby="invite-email-note"
          />
          <Button type="submit" variant="outline" disabled={invite.isPending}>
            Invite
          </Button>
        </div>
      </Field>
    </form>
  );
}
