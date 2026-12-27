/** The start page's brackets: the logo, drawn with pieces of code that spring back into place. */
const CODE = "asyncfunction(cart){constkey=cart.orderId;returncharge(total,{key})}=>[]&&||??!==</>";
const STEP = 1000 / 60;
const REACH = 130;

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
interface Glyph {
  homeX: number;
  homeY: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  side: 0 | 1;
  sprite: number;
  alpha: number;
  wait: number;
}

/** Both brackets as rectangles: [ sits a little higher, ] a little lower, as in the logo. */
export function bracketRects(w: number, h: number): [Rect[], Rect[]] {
  const small = w < 640;
  const thick = small ? 20 : Math.min(68, w * 0.044);
  const margin = small ? 10 : 28;
  const arm = w * (small ? 0.34 : 0.17);
  const drop = h * 0.14;
  const tall = h - drop - 24;
  const bracket = (y: number, right: boolean): Rect[] => {
    const at = (width: number) => (right ? w - margin - width : margin);
    return [
      { x: at(arm), y, w: arm, h: thick },
      { x: at(thick), y: y + thick, w: thick, h: tall - 2 * thick },
      { x: at(arm), y: y + tall - thick, w: arm, h: thick },
    ];
  };
  return [bracket(12, false), bracket(12 + drop, true)];
}

export function startGlyphField(canvas: HTMLCanvasElement, area: HTMLElement, still: boolean) {
  const context = canvas.getContext("2d");
  if (!context) return () => {};
  let glyphs: Glyph[] = [];
  let atlases: HTMLCanvasElement[] = [];
  let width = 0;
  let height = 0;
  let ratio = 1;
  let size = 13;
  let frame = 0;
  let last = 0;
  let visible = true;
  let hasEntered = still;
  let pointer: { x: number; y: number } | null = null;

  const paintAtlases = () => {
    const style = getComputedStyle(document.documentElement);
    const cell = Math.ceil(size * 1.4 * ratio);
    atlases = ["--primary", "--peer"].map((name) => {
      const atlas = document.createElement("canvas");
      atlas.width = cell * CODE.length;
      atlas.height = cell;
      const ink = atlas.getContext("2d", { willReadFrequently: true })!;
      ink.font = `700 ${size * ratio}px "JetBrains Mono Variable", monospace`;
      ink.textAlign = "center";
      ink.textBaseline = "middle";
      ink.fillStyle = style.getPropertyValue(name);
      [...CODE].forEach((letter, i) => ink.fillText(letter, (i + 0.5) * cell, cell / 2));
      return atlas;
    });
  };

  const layout = () => {
    const box = area.getBoundingClientRect();
    if (box.width === width && box.height === height && glyphs.length) return;
    width = box.width;
    height = box.height;
    ratio = Math.min(2, window.devicePixelRatio || 1);
    size = width < 640 ? 9 : 13;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    paintAtlases();

    const next: Glyph[] = [];
    let letter = 0;
    bracketRects(width, height).forEach((rects, side) => {
      for (const rect of rects) {
        const columns = Math.max(1, Math.round(rect.w / (size * 0.68)));
        const rows = Math.max(1, Math.round(rect.h / (size * 1.02)));
        for (let row = 0; row < rows; row++) {
          for (let column = 0; column < columns; column++) {
            const homeX = rect.x + ((column + 0.5) * rect.w) / columns;
            const homeY = rect.y + ((row + 0.5) * rect.h) / rows;
            const old = glyphs[next.length];
            next.push({
              homeX,
              homeY,
              x: old?.x ?? (hasEntered ? homeX : side ? width * (1 + Math.random() * 0.5) : -width * Math.random() * 0.5),
              y: old?.y ?? (hasEntered ? homeY : Math.random() * height),
              vx: 0,
              vy: 0,
              side: side as 0 | 1,
              sprite: letter++ % CODE.length,
              alpha: 0.72 + Math.random() * 0.28,
              wait: hasEntered ? 0 : (homeY / height) * 22 + Math.random() * 22,
            });
          }
        }
      }
    });
    glyphs = next;
    hasEntered = true;
    wake();
  };

  /** Returns how much everything still moves, so the loop can stop when nothing does. */
  const step = () => {
    // Scrolling away opens the brackets, and lets the room through.
    const open = still ? 0 : Math.min(1, Math.max(0, -area.getBoundingClientRect().top / height)) * width * 0.16;
    let energy = 0;
    for (const glyph of glyphs) {
      if (glyph.wait > 0) {
        glyph.wait--;
        energy++;
        continue;
      }
      const targetX = glyph.homeX + (glyph.side ? open : -open);
      if (still) {
        glyph.x = targetX;
        glyph.y = glyph.homeY;
        continue;
      }
      glyph.vx += (targetX - glyph.x) * 0.028;
      glyph.vy += (glyph.homeY - glyph.y) * 0.028;
      if (pointer) {
        const dx = glyph.x - pointer.x;
        const dy = glyph.y - pointer.y;
        const distance = Math.hypot(dx, dy) || 1;
        if (distance < REACH) {
          const push = (1 - distance / REACH) ** 2 * 5.5;
          glyph.vx += (dx / distance) * push;
          glyph.vy += (dy / distance) * push;
        }
      }
      glyph.vx *= 0.84;
      glyph.vy *= 0.84;
      glyph.x += glyph.vx;
      glyph.y += glyph.vy;
      energy += Math.abs(glyph.vx) + Math.abs(glyph.vy);
    }
    return energy;
  };

  const draw = () => {
    const cell = atlases[0]!.height;
    context.clearRect(0, 0, canvas.width, canvas.height);
    for (const glyph of glyphs) {
      if (glyph.wait > 0) continue;
      context.globalAlpha = glyph.alpha;
      context.drawImage(
        atlases[glyph.side]!,
        glyph.sprite * cell, 0, cell, cell,
        Math.round(glyph.x * ratio - cell / 2), Math.round(glyph.y * ratio - cell / 2), cell, cell,
      );
    }
  };

  const loop = (now: number) => {
    frame = 0;
    // Same speed on every display. A long pause is not caught up on.
    let energy = 1;
    const steps = Math.min(3, Math.max(1, Math.round((now - last) / STEP)));
    if (now - last >= STEP * 0.75) {
      last = now;
      for (let i = 0; i < steps; i++) energy = step();
      draw();
    }
    if (visible && energy > glyphs.length * 0.004) wake();
  };
  const wake = () => {
    if (!frame && visible) frame = requestAnimationFrame(loop);
  };

  const onMove = (event: PointerEvent) => {
    if (still || event.pointerType !== "mouse") return;
    const box = area.getBoundingClientRect();
    pointer = { x: event.clientX - box.left, y: event.clientY - box.top };
    wake();
  };
  const onLeave = () => {
    pointer = null;
    wake();
  };
  /** A click or tap sends a shock wave out from that point. */
  const onDown = (event: PointerEvent) => {
    if (still) return;
    const box = area.getBoundingClientRect();
    for (const glyph of glyphs) {
      const dx = glyph.x - (event.clientX - box.left);
      const dy = glyph.y - (event.clientY - box.top);
      const distance = Math.hypot(dx, dy) || 1;
      const force = 46 * Math.exp(-distance / 260);
      glyph.vx += (dx / distance) * force;
      glyph.vy += (dy / distance) * force;
    }
    wake();
  };

  const resize = new ResizeObserver(layout);
  resize.observe(area);
  const sight = new IntersectionObserver(([entry]) => {
    visible = entry!.isIntersecting;
    wake();
  });
  sight.observe(area);
  const repaint = () => {
    paintAtlases();
    wake();
  };
  const theme = new MutationObserver(repaint);
  theme.observe(document.documentElement, { attributeFilter: ["class"] });
  let stopped = false;
  void document.fonts?.load('700 13px "JetBrains Mono Variable"').then(() => !stopped && glyphs.length && repaint());
  area.addEventListener("pointermove", onMove);
  area.addEventListener("pointerleave", onLeave);
  area.addEventListener("pointerdown", onDown);
  window.addEventListener("scroll", wake, { passive: true });

  return () => {
    stopped = true;
    cancelAnimationFrame(frame);
    resize.disconnect();
    sight.disconnect();
    theme.disconnect();
    area.removeEventListener("pointermove", onMove);
    area.removeEventListener("pointerleave", onLeave);
    area.removeEventListener("pointerdown", onDown);
    window.removeEventListener("scroll", wake);
  };
}
