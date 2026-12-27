import type { InterviewQuestion, InterviewView } from "@contracts";
import { ClipboardList, Eye, EyeOff, Pause, Play, Plus, RotateCcw, Trash2 } from "lucide-react";
import { type FormEvent, useEffect, useEffectEvent, useRef, useState } from "react";
import { toast } from "sonner";
import { EmptyState, ErrorState, PageLoader } from "@/components/Feedback";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useInterview, useInterviewMutation } from "@/hooks/queries";
import { useNow } from "@/hooks/useNow";
import { type InterviewPatch, api, errorMessage } from "@/lib/api";
import { formatClock } from "@/lib/format";
import { cn } from "@/lib/utils";

export function InterviewTimer({ code }: { code: string }) {
  const { data, dataUpdatedAt } = useInterview(code);
  const running = data?.timer.isRunning ?? false;
  const now = useNow(running);
  const control = useInterviewMutation(code, (action: "start" | "pause" | "reset") =>
    api.timer(code, action),
  );
  if (!data) return null;

  const { elapsedSeconds, durationMinutes } = data.timer;
  const elapsed = elapsedSeconds + (running ? Math.max(0, (now - dataUpdatedAt) / 1000) : 0);
  const over = elapsed > durationMinutes * 60;
  return (
    <div className="flex items-center gap-1">
      <p
        role="timer"
        aria-label="Interview timer"
        className={cn("font-mono text-sm tabular-nums", over && "text-destructive")}
      >
        {formatClock(elapsed)}
        <span className="text-muted-foreground"> / {durationMinutes}:00</span>
      </p>
      {data.viewerRole === "interviewer" && (
        <>
          <Button
            size="icon-sm"
            variant="ghost"
            disabled={control.isPending}
            onClick={() => control.mutate(running ? "pause" : "start")}
            aria-label={running ? "Pause timer" : "Start timer"}
          >
            {running ? <Pause /> : <Play />}
          </Button>
          <Button
            size="icon-sm"
            variant="ghost"
            disabled={control.isPending}
            onClick={() => control.mutate("reset")}
            aria-label="Reset timer"
          >
            <RotateCcw />
          </Button>
        </>
      )}
    </div>
  );
}

export function QuestionsPanel({ code }: { code: string }) {
  const { data, error, refetch } = useInterview(code);
  if (error) return <ErrorState error={error} onRetry={() => void refetch()} />;
  if (!data) return <PageLoader label="Loading questions" />;
  return (
    <div className="h-full overflow-y-auto p-4">
      {data.viewerRole === "interviewer" ? (
        <QuestionEditor code={code} view={data} />
      ) : (
        <CandidateQuestions questions={data.questions} />
      )}
    </div>
  );
}

function CandidateQuestions({ questions }: { questions: InterviewQuestion[] }) {
  if (questions.length === 0) {
    return (
      <EmptyState icon={ClipboardList} title="No questions yet">
        Each question shows up here when your interviewer shares it.
      </EmptyState>
    );
  }
  return (
    <ol className="space-y-3" aria-live="polite">
      {questions.map((question) => (
        <li key={question.id} className="rounded-lg border bg-card p-3 text-sm whitespace-pre-wrap">
          {question.text}
        </li>
      ))}
    </ol>
  );
}

function QuestionEditor({ code, view }: { code: string; view: InterviewView }) {
  const [text, setText] = useState("");
  const save = useInterviewMutation(code, (questions: InterviewPatch["questions"]) =>
    api.updateInterview(code, { questions }),
  );
  const { questions } = view;
  const submit = (next: InterviewPatch["questions"], onSuccess?: () => void) =>
    save.mutate(next, { onSuccess, onError: (error) => toast.error(errorMessage(error)) });
  const change = (id: string, patch: Partial<InterviewQuestion>) =>
    submit(questions.map((q) => (q.id === id ? { ...q, ...patch } : q)));
  const add = (event: FormEvent) => {
    event.preventDefault();
    submit([...questions, { text: text.trim(), isRevealed: false, isDone: false }], () =>
      setText(""),
    );
  };

  return (
    <div className="space-y-4">
      {questions.length === 0 && (
        <EmptyState icon={ClipboardList} title="No questions yet">
          Add what you plan to ask. The candidate sees a question only after you reveal it.
        </EmptyState>
      )}
      <ol className="space-y-2">
        {questions.map((question) => (
          <li
            key={question.id}
            className={cn("rounded-lg border bg-card p-3", question.isRevealed && "border-peer")}
          >
            <label className="flex items-start gap-2.5 text-sm">
              <input
                type="checkbox"
                className="mt-0.5 size-4 accent-peer"
                checked={question.isDone}
                disabled={save.isPending}
                onChange={(event) => change(question.id, { isDone: event.target.checked })}
              />
              <span className={cn("wrap-anywhere", question.isDone && "text-muted-foreground line-through")}>
                {question.text}
              </span>
            </label>
            <div className="mt-2 flex justify-end gap-1">
              <Button
                size="sm"
                variant="ghost"
                disabled={save.isPending}
                onClick={() => change(question.id, { isRevealed: !question.isRevealed })}
              >
                {question.isRevealed ? <EyeOff /> : <Eye />}
                {question.isRevealed ? "Hide from candidate" : "Reveal to candidate"}
              </Button>
              <Button
                size="icon-sm"
                variant="ghost"
                disabled={save.isPending}
                onClick={() => submit(questions.filter((q) => q.id !== question.id))}
                aria-label="Delete question"
              >
                <Trash2 />
              </Button>
            </div>
          </li>
        ))}
      </ol>
      <form onSubmit={add} className="flex gap-2">
        <Input
          value={text}
          maxLength={500}
          onChange={(event) => setText(event.target.value)}
          placeholder="Add a question"
          aria-label="New question"
        />
        <Button type="submit" size="icon" variant="outline" disabled={!text.trim() || save.isPending} aria-label="Add question">
          <Plus />
        </Button>
      </form>
    </div>
  );
}

const SAVE_DELAY_MS = 800;

/** Only rendered for the interviewer. The API doesn't send this to anyone else. */
export function PrivateNotes({ code, initial }: { code: string; initial: string }) {
  const [text, setText] = useState(initial);
  const save = useInterviewMutation(code, (privateNotes: string) =>
    api.updateInterview(code, { privateNotes }),
  );
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const saved = useRef(initial);
  const flush = () => {
    clearTimeout(timer.current);
    if (text === saved.current) return;
    const previous = saved.current;
    saved.current = text;
    save.mutate(text, {
      onError: () => {
        saved.current = previous;
      },
    });
  };
  const onTick = useEffectEvent(flush);
  useEffect(() => {
    timer.current = setTimeout(() => onTick(), SAVE_DELAY_MS);
    return () => clearTimeout(timer.current);
  }, [text]);
  useEffect(() => () => onTick(), []);

  return (
    <div className="flex h-full min-h-48 flex-col">
      <Textarea
        value={text}
        maxLength={20_000}
        onChange={(event) => setText(event.target.value)}
        onBlur={flush}
        aria-label="Private notes"
        placeholder="Only you can see these notes, during the interview and after it."
        className="min-h-0 flex-1 resize-none rounded-none border-0 p-4 shadow-none focus-visible:ring-2 focus-visible:ring-inset dark:bg-transparent"
      />
      <p role="status" className="border-t px-4 py-2 text-xs text-muted-foreground">
        {save.isError ? (
          <button type="button" className="text-destructive underline" onClick={flush}>
            Not saved. Try again
          </button>
        ) : save.isPending || text !== (save.data?.privateNotes ?? initial) ? (
          "Saving"
        ) : (
          "Saved, visible only to you"
        )}
      </p>
    </div>
  );
}
