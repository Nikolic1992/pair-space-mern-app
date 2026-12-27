import { Eye, Lock } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useNow } from "@/hooks/useNow";
import { formatClock } from "@/lib/format";
import { PARTNER } from "./partner";

const QUESTIONS = [
  "Walk me through a bug you're proud of finding.",
  "How would you stop an order being charged twice?",
  "What would you test first, and why?",
];

/** Both sides of an interview at once, to show what does and doesn't cross over. */
export function InterviewScene() {
  const [shown, setShown] = useState<number | null>(null);
  const [startedAt] = useState(() => Date.now());
  const now = useNow();
  return (
    <div className="grid h-full sm:grid-cols-[3fr_2fr]">
      <div className="space-y-3 p-4">
        <p className="text-sm font-medium">Your side</p>
        <ol className="space-y-2">
          {QUESTIONS.map((question, index) => (
            <li key={question} className="flex items-center justify-between gap-3 text-sm">
              <span className={shown === index ? "font-medium" : "text-muted-foreground"}>{question}</span>
              <Button
                size="xs"
                variant={shown === index ? "default" : "outline"}
                aria-pressed={shown === index}
                aria-label={`Show "${question}"`}
                onClick={() => setShown(shown === index ? null : index)}
              >
                <Eye /> {shown === index ? "Shown" : "Show"}
              </Button>
            </li>
          ))}
        </ol>
        <label className="block space-y-1.5 text-sm">
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <Lock className="size-3.5" aria-hidden="true" /> Private notes. Write something, then look
            at {PARTNER.name}'s screen.
          </span>
          <textarea
            rows={2}
            maxLength={200}
            className="w-full resize-none rounded-md border border-input bg-transparent px-3 py-2 outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
          />
        </label>
      </div>
      <div className="flex flex-col gap-3 border-t bg-peer-soft p-4 sm:border-t-0 sm:border-l">
        <div className="flex items-baseline justify-between text-sm">
          <p className="font-medium">{PARTNER.name}'s screen</p>
          <span className="font-mono tabular-nums">{formatClock((now - startedAt) / 1000)}</span>
        </div>
        <div className="grid flex-1 content-center py-4" aria-live="polite">
          {shown === null ? (
            <p className="text-sm">Waiting for the first question.</p>
          ) : (
            <p key={shown} className="animate-rise text-lg leading-snug font-medium text-balance">
              {QUESTIONS[shown]}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
