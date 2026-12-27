import { describe, expect, it } from "vitest";
import { bracketRects } from "@/lib/glyph-field";

describe("the start page's brackets", () => {
  it.each([[320, 512], [375, 590], [1440, 728], [2560, 864]])("stay inside a %i by %i area without meeting", (w, h) => {
    const [mine, peer] = bracketRects(w, h);
    for (const { x, y, w: width, h: height } of [...mine, ...peer]) {
      expect(Math.min(x, y, width, height)).toBeGreaterThan(0);
      expect(x + width).toBeLessThanOrEqual(w);
      expect(y + height).toBeLessThanOrEqual(h);
    }
    expect(Math.max(...mine.map((r) => r.x + r.w))).toBeLessThan(Math.min(...peer.map((r) => r.x)));
  });
});
