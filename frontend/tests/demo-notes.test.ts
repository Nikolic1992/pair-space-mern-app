import { describe, expect, it } from "vitest";
import { type DemoNotes, demoNotes, initialNotes, shiftCaret } from "@/lib/demo-notes";

const notes = (text: string, peerAt: number, queue = ""): DemoNotes => ({
  ...initialNotes,
  text,
  peerAt,
  queue,
});

describe("the start page's scripted partner", () => {
  it("keeps typing in its own place while the visitor edits elsewhere", () => {
    let state = notes("ab|cd", 2, "XY");
    state = demoNotes(state, { type: "tick" });
    state = demoNotes(state, { type: "edit", text: `>> ${state.text}` });
    state = demoNotes(state, { type: "edit", text: `${state.text}!` });
    state = demoNotes(state, { type: "tick" });
    expect(state).toMatchObject({ text: ">> abXY|cd!", queue: "" });
  });

  it("survives the visitor deleting everything", () => {
    let state = demoNotes(notes("hello", 4, "X"), { type: "edit", text: "" });
    expect(state.peerAt).toBe(0);
    state = demoNotes(state, { type: "tick" });
    expect(state.text).toBe("X");
  });

  it("answers below what the visitor wrote", () => {
    let state = demoNotes(initialNotes, { type: "tick", everything: true });
    state = demoNotes(state, { type: "edit", text: `${state.text}the retry key` });
    state = demoNotes(demoNotes(state, { type: "reply" }), { type: "tick", everything: true });
    expect(state.text).toMatch(/the retry key\nYes! One key per order/);
    expect(state.unanswered).toBe(false);
  });

  it("moves the visitor's caret only for text inserted before it", () => {
    expect([shiftCaret(5, 2, 1), shiftCaret(5, 5, 1), shiftCaret(5, 9, 1)]).toEqual([6, 5, 5]);
  });
});
