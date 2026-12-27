import { useEffect, useLayoutEffect, useReducer, useRef } from "react";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { MAX_REPLIES, demoNotes, initialNotes, shiftCaret } from "@/lib/demo-notes";
import { cn } from "@/lib/utils";
import { PARTNER } from "./partner";

const TYPING = "p-4 font-mono text-[13px] leading-6 lg:p-6 lg:text-base lg:leading-7 break-words whitespace-pre-wrap";

/** Notes the visitor and a scripted partner can type into at the same time. */
export function NotesScene() {
  const reducedMotion = useReducedMotion();
  const [notes, dispatch] = useReducer(demoNotes, initialNotes);
  const field = useRef<HTMLTextAreaElement>(null);
  const mirror = useRef<HTMLDivElement>(null);
  const previous = useRef(notes);
  const caret = useRef(0);
  const { text, peerAt, queue, replies, unanswered } = notes;

  // The partner types.
  useEffect(() => {
    if (!queue) return;
    const isPause = queue.startsWith("\n") || queue.startsWith("-");
    const timer = setTimeout(
      () => dispatch({ type: "tick", everything: reducedMotion }),
      reducedMotion ? 0 : isPause ? 260 : 34,
    );
    return () => clearTimeout(timer);
  }, [queue, text, reducedMotion]);

  // The partner answers once the visitor stops typing for a moment.
  useEffect(() => {
    if (!unanswered || queue || replies >= MAX_REPLIES) return;
    const timer = setTimeout(() => dispatch({ type: "reply" }), 1_300);
    return () => clearTimeout(timer);
  }, [unanswered, queue, replies, text]);

  // Replacing the text would throw the visitor's caret to the end.
  useLayoutEffect(() => {
    const before = previous.current;
    previous.current = notes;
    const element = field.current;
    const typed = before.queue.length - queue.length;
    if (!element || typed <= 0 || document.activeElement !== element) return;
    caret.current = shiftCaret(caret.current, before.peerAt, typed);
    element.setSelectionRange(caret.current, caret.current);
  }, [notes, queue]);

  return (
    <div className="relative h-full min-h-72">
      <div
        ref={mirror}
        aria-hidden="true"
        className={cn(TYPING, "pointer-events-none absolute inset-0 overflow-hidden text-transparent")}
      >
        {text.slice(0, peerAt)}
        <span className="relative inline-block h-[1.2em] w-0.5 bg-peer align-text-bottom">
          <span className="absolute top-0 left-1.5 rounded-sm bg-peer px-1.5 py-1 font-sans text-[11px] leading-none font-medium whitespace-nowrap text-background">
            {PARTNER.name}
          </span>
        </span>
        {text.slice(peerAt)}
      </div>
      <textarea
        ref={field}
        value={text}
        spellCheck={false}
        aria-label="Shared notes. Try typing here"
        onChange={(event) => {
          caret.current = event.target.selectionStart;
          dispatch({ type: "edit", text: event.target.value });
        }}
        onSelect={(event) => (caret.current = event.currentTarget.selectionStart)}
        onScroll={(event) => {
          if (mirror.current) mirror.current.scrollTop = event.currentTarget.scrollTop;
        }}
        className={cn(
          TYPING,
          "absolute inset-0 size-full resize-none [scrollbar-width:none] bg-transparent caret-primary outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-inset",
        )}
      />
      <p
        className={cn(
          "pointer-events-none absolute right-3 bottom-3 rounded-md bg-primary px-2.5 py-1.5 text-xs font-medium text-primary-foreground transition-opacity duration-300",
          (queue || replies > 0 || unanswered) && "opacity-0",
        )}
      >
        Your turn. Type anywhere.
      </p>
    </div>
  );
}
