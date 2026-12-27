import type { SharedNotes } from "@contracts";
import { merge } from "./merge";
import { Store } from "./store";

type Send = (
  text: string,
  baseVersion: number,
) => Promise<{ accepted: boolean; notes: SharedNotes }>;

export interface NotesState {
  text: string;
  status: "saved" | "saving" | "offline";
}

const SEND_DELAY_MS = 250;
const RETRY_DELAY_MS = 2_000;

/**
 * Keeps one shared text in step with the server. Typing is never blocked:
 * local edits go out in the background, and anyone else's edits are merged in.
 */
export class NotesSync extends Store<NotesState> {
  private inFlight = false;
  private closed = false;
  /** A remote version that arrived while our own edit was in flight. */
  private waiting: SharedNotes | null = null;
  private timer?: ReturnType<typeof setTimeout>;

  constructor(
    private synced: SharedNotes,
    private readonly send: Send,
  ) {
    super({ text: synced.text, status: "saved" });
  }

  edit(text: string) {
    this.patch({ text, status: "saving" });
    this.schedule(SEND_DELAY_MS);
  }

  /** Call with every version the server announces, in any order. */
  receive(notes: SharedNotes) {
    if (this.inFlight) {
      // Our edit may already be part of this one. Wait to find out.
      if (notes.version > (this.waiting?.version ?? 0)) this.waiting = notes;
      return;
    }
    if (notes.version <= this.synced.version) return;
    const text = merge(this.synced.text, this.state.text, notes.text);
    this.synced = notes;
    this.patch({ text });
    if (text !== notes.text) this.schedule(SEND_DELAY_MS);
  }

  /** Sends anything unsent and stops retrying. */
  close() {
    this.closed = true;
    clearTimeout(this.timer);
    if (this.dirty && !this.inFlight) {
      void this.send(this.state.text, this.synced.version).catch(() => {});
    }
  }

  private get dirty() {
    return this.state.text !== this.synced.text;
  }

  private schedule(delay: number) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), delay);
  }

  private async flush() {
    if (this.inFlight) return;
    if (!this.dirty) return this.patch({ status: "saved" });

    this.inFlight = true;
    const sent = this.state.text;
    let failed = false;
    try {
      const { accepted, notes } = await this.send(sent, this.synced.version);
      if (accepted) this.synced = { text: sent, version: notes.version };
      else this.waiting = notes.version > (this.waiting?.version ?? 0) ? notes : this.waiting;
    } catch {
      failed = true;
    }
    this.inFlight = false;

    const { waiting } = this;
    this.waiting = null;
    if (waiting) this.receive(waiting);
    if (failed) {
      if (this.closed) return;
      this.patch({ status: "offline" });
      this.schedule(RETRY_DELAY_MS);
    } else if (this.dirty) {
      this.schedule(0);
    } else {
      this.patch({ status: "saved" });
    }
  }
}
