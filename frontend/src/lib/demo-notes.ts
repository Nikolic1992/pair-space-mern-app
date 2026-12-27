/**
 * The scripted partner in the start page's notes. They type one character at a
 * time at their own caret, while the visitor may be typing anywhere else.
 */
export interface DemoNotes {
  text: string;
  /** Where the partner's caret is. */
  peerAt: number;
  /** What the partner still has to type. */
  queue: string;
  /** How often the partner has answered. */
  replies: number;
  /** The visitor typed something that hasn't been answered yet. */
  unanswered: boolean;
}

export type DemoAction =
  | { type: "edit"; text: string }
  | { type: "tick"; everything?: boolean }
  | { type: "reply" };

const OPENING = "Bug: some customers are charged twice.\n\n";

export const initialNotes: DemoNotes = {
  text: OPENING,
  peerAt: OPENING.length,
  queue: "- only when the request is retried\n- total is right, the charge runs again\n\nWhat would you check first?\n",
  replies: 0,
  unanswered: false,
};

const answer = (notes: DemoNotes) => {
  if (notes.replies > 0) return "\n(These notes stay with the meeting, by the way.)\n";
  return /key|idempot|token|retr/i.test(notes.text.split("first?")[1] ?? "")
    ? "\nYes! One key per order, not one per attempt.\n"
    : "\nGood thought. I'll look there, you check the retry.\n";
};
export const MAX_REPLIES = 2;

export function demoNotes(notes: DemoNotes, action: DemoAction): DemoNotes {
  switch (action.type) {
    case "edit": {
      const { text: before, peerAt } = notes;
      const { text } = action;
      let start = 0;
      while (start < before.length && start < text.length && before[start] === text[start]) start++;
      // Text ahead of the partner's caret, or right at it, pushes the caret along.
      const moved = start <= peerAt ? Math.max(start, peerAt + text.length - before.length) : peerAt;
      return { ...notes, text, peerAt: moved, unanswered: true };
    }
    case "tick": {
      const next = action.everything ? notes.queue : notes.queue.slice(0, 1);
      return {
        ...notes,
        text: notes.text.slice(0, notes.peerAt) + next + notes.text.slice(notes.peerAt),
        peerAt: notes.peerAt + next.length,
        queue: notes.queue.slice(next.length),
      };
    }
    case "reply":
      return {
        ...notes,
        peerAt: notes.text.length,
        queue: answer(notes),
        replies: notes.replies + 1,
        unanswered: false,
      };
  }
}

/** Keeps the visitor's caret on the same words while the partner inserts text. */
export const shiftCaret = (caret: number, insertedAt: number, length: number) =>
  insertedAt < caret ? caret + length : caret;
