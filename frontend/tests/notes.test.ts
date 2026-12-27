import type { SharedNotes } from "@contracts";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { merge, shiftCaret } from "@/lib/merge";
import { NotesSync } from "@/lib/notes-sync";

describe("merge", () => {
  it.each([
    ["only mine changed", "abc", "abXc", "abc", "abXc"],
    ["only theirs changed", "abc", "abc", "aYbc", "aYbc"],
    ["same change", "abc", "abcd", "abcd", "abcd"],
    ["separate places", "one two", "ONE two", "one TWO", "ONE TWO"],
    ["separate places, other order", "one two", "one TWO", "ONE two", "ONE TWO"],
    ["both append to nothing", "", "mine", "theirs", "minetheirs"],
  ])("%s", (_name, base, mine, theirs, expected) => {
    expect(merge(base, mine, theirs)).toBe(expected);
  });

  it("keeps both versions when the same words were changed", () => {
    const result = merge("color: red", "color: blue", "color: green");
    expect(result).toContain("blue");
    expect(result).toContain("green");
  });
});

it("shiftCaret follows the text around it", () => {
  expect(shiftCaret(5, "hello", "XX hello")).toBe(8);
  expect(shiftCaret(2, "hello", "hello world")).toBe(2);
});

describe("NotesSync", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  /** The server's rule: accept only edits based on the current version. */
  function server() {
    let notes: SharedNotes = { text: "", version: 0 };
    const clients: NotesSync[] = [];
    let offline = false;
    return {
      connect() {
        const client: NotesSync = new NotesSync(notes, async (text, baseVersion) => {
          await new Promise((resolve) => setTimeout(resolve, 40));
          if (offline) throw new Error("offline");
          const accepted = baseVersion === notes.version;
          if (accepted) {
            notes = { text, version: notes.version + 1 };
            const next = notes;
            for (const other of clients) {
              if (other !== client) setTimeout(() => other.receive(next), 40);
            }
          }
          return { accepted, notes };
        });
        clients.push(client);
        return client;
      },
      text: () => notes.text,
      setOffline: (value: boolean) => (offline = value),
    };
  }

  it("converges with nothing lost while two people type", async () => {
    const hub = server();
    const [a, b] = [hub.connect(), hub.connect()];
    a.edit("start\nend");
    await vi.advanceTimersByTimeAsync(2_000);
    for (let i = 0; i < 20; i++) {
      a.edit(`a${a.state.text}`);
      b.edit(`${b.state.text}b`);
      await vi.advanceTimersByTimeAsync(90);
    }
    await vi.advanceTimersByTimeAsync(10_000);
    expect(hub.text()).toBe(`${"a".repeat(20)}start\nend${"b".repeat(20)}`);
    expect(a.state).toEqual({ text: hub.text(), status: "saved" });
    expect(b.state).toEqual({ text: hub.text(), status: "saved" });
  });

  it("keeps edits made offline and sends them later", async () => {
    const hub = server();
    const a = hub.connect();
    hub.setOffline(true);
    a.edit("draft");
    await vi.advanceTimersByTimeAsync(1_000);
    expect(a.state).toEqual({ text: "draft", status: "offline" });
    hub.setOffline(false);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(hub.text()).toBe("draft");
    expect(a.state.status).toBe("saved");
  });

  it("sends the last edit when closed", async () => {
    const hub = server();
    const a = hub.connect();
    a.edit("bye");
    a.close();
    await vi.advanceTimersByTimeAsync(100);
    expect(hub.text()).toBe("bye");
  });
});
