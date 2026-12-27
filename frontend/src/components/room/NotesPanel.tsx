import type { SharedNotes } from "@contracts";
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { ErrorState, PageLoader } from "@/components/Feedback";
import { usePairSession } from "@/hooks/queries";
import { useSocketEvent } from "@/hooks/useSocket";
import { shiftCaret } from "@/lib/merge";
import { NotesSync } from "@/lib/notes-sync";
import type { AppSocket } from "@/lib/room-session";
import { useStore } from "@/lib/store";

const STATUS = { saved: "Saved", saving: "Saving", offline: "Offline, will retry" };

export function NotesPanel({ code, socket }: { code: string; socket: AppSocket }) {
  const { data, error, refetch } = usePairSession(code);
  if (error) return <ErrorState error={error} onRetry={() => void refetch()} />;
  if (!data) return <PageLoader label="Loading notes" />;
  return <NotesEditor socket={socket} notes={data.notes} />;
}

function NotesEditor({ socket, notes }: { socket: AppSocket; notes: SharedNotes }) {
  const [sync] = useState(
    () =>
      new NotesSync(notes, async (text, baseVersion) => {
        const result = await socket
          .timeout(8000)
          .emitWithAck("notes:update", { text, baseVersion });
        if (!result.ok) throw new Error(result.message);
        return result.data;
      }),
  );
  const { text, status } = useStore(sync);
  const field = useRef<HTMLTextAreaElement>(null);
  const rendered = useRef(text);

  useSocketEvent("notes:updated", (next) => sync.receive(next));
  // A refetch after reconnecting may hold edits we missed.
  useEffect(() => sync.receive(notes), [sync, notes]);
  const close = useEffectEvent(() => sync.close());
  useEffect(() => () => close(), []);

  // When someone else's edit lands, keep the caret next to the same words.
  useLayoutEffect(() => {
    const element = field.current;
    if (!element || element.value === text) return;
    const { selectionStart, selectionEnd } = element;
    const before = rendered.current;
    element.value = text;
    if (document.activeElement === element) {
      element.setSelectionRange(
        shiftCaret(selectionStart, before, text),
        shiftCaret(selectionEnd, before, text),
      );
    }
    rendered.current = text;
  }, [text]);

  return (
    <div className="flex h-full flex-col">
      <textarea
        ref={field}
        defaultValue={text}
        onChange={(event) => {
          rendered.current = event.target.value;
          sync.edit(event.target.value);
        }}
        maxLength={50_000}
        spellCheck={false}
        aria-label="Shared notes"
        placeholder="Plan the change, paste an error, keep a to-do list. Everyone in the room can edit this."
        className="min-h-0 flex-1 resize-none bg-transparent p-4 font-mono text-sm leading-relaxed outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-inset"
      />
      <p role="status" className="border-t px-4 py-2 text-xs text-muted-foreground">
        {STATUS[status]}
      </p>
    </div>
  );
}
