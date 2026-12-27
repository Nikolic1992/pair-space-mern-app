import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { startGlyphField } from "@/lib/glyph-field";
import { cn } from "@/lib/utils";
import type { Mode } from "./DemoRoom";
import { SignUpButton } from "./SignUpButton";

const VERBS: [Mode, string][] = [
  ["pair", "Code"],
  ["interview", "Think"],
  ["meeting", "Build"],
];

/** The logo at full size, holding the tagline. */
export function Hero({ mode, onModeChange }: { mode: Mode; onModeChange: (mode: Mode) => void }) {
  const area = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const still = useReducedMotion();
  useEffect(() => startGlyphField(canvas.current!, area.current!, still), [still]);

  // One pass through the tagline on arrival, then it rests until clicked.
  const [intro, setIntro] = useState(0);
  useEffect(() => {
    if (still || intro >= VERBS.length) return;
    const timer = setTimeout(() => setIntro(intro + 1), intro === 0 ? 1_500 : 1_100);
    return () => clearTimeout(timer);
  }, [intro, still]);
  const chosen = VERBS.findIndex(([value]) => value === mode);
  const current = still || intro >= VERBS.length ? chosen : intro;

  const next = () => {
    setIntro(VERBS.length);
    onModeChange(VERBS[(current + 1) % VERBS.length]![0]);
  };

  return (
    <section
      ref={area}
      className="relative grid h-[calc(88svh-4rem)] max-h-[54rem] min-h-[32rem] place-content-center justify-items-center px-10 text-center"
    >
      <canvas ref={canvas} aria-hidden="true" className="pointer-events-none absolute inset-0 size-full" />
      <h1 className="sr-only">Code together. Think together. Build together.</h1>
      <div className="relative flex flex-col items-center text-[17.5vw] leading-[0.98] font-extrabold tracking-[-0.055em] sm:flex-row sm:items-baseline sm:gap-[0.22em] sm:text-[min(11.4vw,11.5rem)]">
        <button
          type="button"
          onClick={next}
          aria-label="Show the next way to use PairSpace"
          className="-mx-[0.08em] grid overflow-clip rounded-xl px-[0.08em] py-[0.08em] outline-none hover:text-peer focus-visible:ring-4 focus-visible:ring-ring"
        >
          {VERBS.map(([value, verb], index) => (
            <span key={value} aria-hidden="true" className="col-start-1 row-start-1 text-center sm:text-right">
              {[...verb].map((letter, position) => (
                <span
                  key={position}
                  style={{ transitionDelay: `${position * 35}ms` }}
                  className={cn(
                    "inline-block transition-[translate,opacity] duration-500 ease-[cubic-bezier(0.2,0.9,0.2,1)]",
                    index !== current && "opacity-0",
                    index === current ? "translate-y-0" : index < current ? "-translate-y-full" : "translate-y-full",
                  )}
                >
                  {letter}
                </span>
              ))}
            </span>
          ))}
        </button>
        <span aria-hidden="true">
          together
          <span className="text-peer">.</span>
        </span>
      </div>
      <p className="relative mt-6 max-w-xl animate-rise text-lg text-balance text-muted-foreground sm:text-xl">
        Video rooms for two developers and one problem. The call, the notes and the code share one space.
      </p>
      <div className="relative mt-7 animate-rise [animation-delay:120ms]">
        <SignUpButton />
      </div>
    </section>
  );
}
