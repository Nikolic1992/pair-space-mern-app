/** Replaces `base.slice(start, end)` with `insert`. */
export interface Splice {
  start: number;
  end: number;
  insert: string;
}

/** The smallest single splice that turns `from` into `to`. */
export function diff(from: string, to: string): Splice {
  const limit = Math.min(from.length, to.length);
  let start = 0;
  while (start < limit && from[start] === to[start]) start++;
  let tail = 0;
  while (tail < limit - start && from[from.length - 1 - tail] === to[to.length - 1 - tail]) tail++;
  return { start, end: from.length - tail, insert: to.slice(start, to.length - tail) };
}

/**
 * Combines two edits of the same text. Edits in different places both apply.
 * If they touch the same spot, both versions are kept, one after the other:
 * a duplicate is easy to clean up, lost text is not.
 */
export function merge(base: string, mine: string, theirs: string): string {
  if (mine === base || mine === theirs) return theirs;
  if (theirs === base) return mine;

  const a = diff(base, mine);
  const b = diff(base, theirs);
  const join = (first: Splice, second: Splice) =>
    base.slice(0, first.start) +
    first.insert +
    base.slice(first.end, second.start) +
    second.insert +
    base.slice(second.end);
  if (a.end <= b.start) return join(a, b);
  if (b.end <= a.start) return join(b, a);

  const start = Math.min(a.start, b.start);
  const end = Math.max(a.end, b.end);
  const region = (edit: Splice) =>
    base.slice(start, edit.start) + edit.insert + base.slice(edit.end, end);
  const kept = region(b);
  const separator = kept && !kept.endsWith("\n") ? "\n" : "";
  return base.slice(0, start) + kept + separator + region(a) + base.slice(end);
}

/** Where a caret at `position` belongs after `from` became `to`. */
export function shiftCaret(position: number, from: string, to: string): number {
  const { start, end, insert } = diff(from, to);
  if (position <= start) return position;
  if (position >= end) return position + insert.length - (end - start);
  return start + insert.length;
}
