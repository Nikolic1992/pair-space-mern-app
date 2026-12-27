import type { MeetingType } from "@contracts";
import { ClipboardCheck, Code2, type LucideIcon, Video } from "lucide-react";

export const MEETING_TYPES: Record<
  MeetingType,
  { label: string; icon: LucideIcon; start: string; summary: string }
> = {
  meeting: {
    label: "Meeting",
    icon: Video,
    start: "New meeting",
    summary: "Video, screen sharing and chat",
  },
  pair: {
    label: "Pair session",
    icon: Code2,
    start: "New pair session",
    summary: "Adds shared notes and code snippets",
  },
  interview: {
    label: "Interview",
    icon: ClipboardCheck,
    start: "New interview",
    summary: "Adds questions, a timer and private notes",
  },
};
