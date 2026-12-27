import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { MEETING_TYPES } from "@/constants/meeting-types";
import { useSocketEvent } from "@/hooks/useSocket";

const RING_FOR_MS = 30_000;

/** Someone invited you by email and you are online: offer to join right away. */
export function IncomingCalls() {
  const navigate = useNavigate();
  useSocketEvent("call:incoming", ({ meeting, from }) => {
    toast(`${from.name} is inviting you`, {
      id: `call-${meeting.code}`,
      description: `${MEETING_TYPES[meeting.type].label}: ${meeting.title}`,
      duration: RING_FOR_MS,
      action: {
        label: "Join",
        onClick: () => void navigate({ to: "/m/$code", params: { code: meeting.code } }),
      },
      cancel: { label: "Not now", onClick: () => {} },
    });
  });
  return null;
}
