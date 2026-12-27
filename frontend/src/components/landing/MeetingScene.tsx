import { MonitorUp, SendHorizontal } from "lucide-react";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { PARTNER } from "./partner";

const DIFF = [
  [" ", "async function checkout(cart) {"],
  [" ", "  const total = await price(cart);"],
  ["-", "  const key = randomUUID();"],
  ["+", "  const key = cart.orderId;"],
  [" ", "  return charge(total, { key });"],
  [" ", "}"],
] as const;

const REPLIES = [
  "Makes sense. Want to take over and share yours?",
  "Shipping it. This chat will be in our history if we forget why.",
];

interface Line {
  mine: boolean;
  body: string;
}

export function MeetingScene() {
  const [lines, setLines] = useState<Line[]>([
    { mine: false, body: "One line fix. Does it read right to you?" },
  ]);
  const [draft, setDraft] = useState("");
  const list = useRef<HTMLUListElement>(null);
  const sent = lines.filter((line) => line.mine).length;
  const answered = lines.length - 1 - sent;
  const reply = sent > 0 && lines.at(-1)!.mine ? REPLIES[answered] : undefined;

  useEffect(() => {
    if (!reply) return;
    const timer = setTimeout(() => setLines((all) => [...all, { mine: false, body: reply }]), 1_200);
    return () => clearTimeout(timer);
  }, [reply]);
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [lines]);

  const send = (event: FormEvent) => {
    event.preventDefault();
    const body = draft.trim();
    if (!body) return;
    setLines((all) => [...all, { mine: true, body }]);
    setDraft("");
  };

  return (
    <div className="grid h-full grid-rows-[auto_1fr]">
      <div className="border-b bg-stage px-4 pt-3 pb-4">
        <p className="mb-2 flex items-center gap-1.5 text-xs text-muted-foreground">
          <MonitorUp className="size-3.5" aria-hidden="true" /> {PARTNER.name} is sharing their screen
        </p>
        <pre className="overflow-hidden font-mono text-[12px] leading-6 sm:text-[13px]">
          {DIFF.map(([sign, code]) => (
            <span
              key={code}
              className={cn(
                "-mx-4 block px-4",
                sign === "+" && "bg-live/20",
                sign === "-" && "bg-destructive/15",
              )}
            >
              {sign} {code}
            </span>
          ))}
        </pre>
      </div>
      <div className="flex min-h-40 flex-col p-3">
        <ul ref={list} aria-label="Chat" className="h-24 flex-1 space-y-1.5 overflow-y-auto text-sm">
          {lines.map((line, index) => (
            <li key={index} className={cn("flex animate-rise", line.mine && "justify-end")}>
              <span
                className={cn(
                  "max-w-[85%] rounded-lg px-3 py-1.5 break-words",
                  line.mine ? "bg-mine-soft" : "bg-peer-soft",
                )}
              >
                {line.body}
              </span>
            </li>
          ))}
        </ul>
        <form onSubmit={send} className="mt-2 flex gap-2">
          <Input
            value={draft}
            maxLength={200}
            autoComplete="off"
            onChange={(event) => setDraft(event.target.value)}
            placeholder={`Answer ${PARTNER.name}`}
            aria-label={`Answer ${PARTNER.name}`}
          />
          <Button type="submit" size="icon" aria-label="Send">
            <SendHorizontal />
          </Button>
        </form>
      </div>
    </div>
  );
}
