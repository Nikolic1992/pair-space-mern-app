import { Lock, MoveHorizontal } from "lucide-react";
import { type ReactNode, useState } from "react";
import { cn } from "@/lib/utils";

const QUESTION = "How would you stop an order being charged twice?";

/** One interview, two screens. The visitor drags the line between them. */
export function TwoScreens() {
  const [split, setSplit] = useState(46);
  return (
    <section aria-labelledby="screens" className="bg-stage py-24 lg:py-36">
      <div className="mx-auto max-w-[84rem] px-4 sm:px-8">
        <div className="grid items-end gap-5 lg:grid-cols-[2fr_1fr] lg:gap-12">
          <h2 id="screens" className="text-[clamp(2.5rem,6.4vw,6rem)] leading-[0.98] font-extrabold tracking-[-0.045em]">
            Same interview. Different screens.
          </h2>
          <p className="max-w-md text-lg text-muted-foreground">
            Drag the line. Your notes, your next questions and your verdict aren't hidden from the
            candidate's browser. They are never sent to it.
          </p>
        </div>
        <div className="relative mt-12 h-[36rem] overflow-hidden rounded-xl border select-none has-focus-visible:ring-4 has-focus-visible:ring-ring sm:h-[34rem]">
          <Screen className="bg-peer-soft" align="right" label="They see">
            <p className="text-sm text-muted-foreground">Everything else stays with you.</p>
          </Screen>
          <Screen
            className="bg-card"
            label="You see"
            style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}
          >
            <div className="grid gap-5 sm:grid-cols-2">
              <div className="space-y-2">
                <p className="flex items-center gap-1.5 text-sm font-medium">
                  <Lock className="size-3.5" aria-hidden="true" /> Private notes
                </p>
                <p className="rounded-md bg-mine-soft p-3 text-sm leading-relaxed">
                  Went straight to idempotency. Asked about refunds before I did. Strong.
                </p>
              </div>
              <div className="space-y-2">
                <p className="text-sm font-medium">Up next</p>
                <ul className="space-y-1.5 text-sm text-muted-foreground">
                  <li>What would you test first?</li>
                  <li>When is a retry the wrong answer?</li>
                </ul>
                <p className="w-fit rounded-md bg-live/20 px-2 py-1 text-sm font-medium">Verdict: hire</p>
              </div>
            </div>
          </Screen>
          <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 w-1.5 -translate-x-1/2 bg-primary" style={{ left: `${split}%` }}>
            <span className="absolute top-1/2 left-1/2 grid size-14 -translate-1/2 place-items-center rounded-full bg-primary text-primary-foreground shadow-lg">
              <MoveHorizontal className="size-6" />
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={split}
            onChange={(event) => setSplit(Number(event.target.value))}
            aria-label="Compare your screen with the candidate's"
            aria-valuetext={`${split}% your screen`}
            className="absolute inset-0 size-full cursor-ew-resize touch-pan-y opacity-0"
          />
        </div>
      </div>
    </section>
  );
}

function Screen({
  label,
  align = "left",
  className,
  style,
  children,
}: {
  label: string;
  align?: "left" | "right";
  className: string;
  style?: React.CSSProperties;
  children: ReactNode;
}) {
  return (
    <div className={cn("absolute inset-0 flex flex-col gap-6 p-5 sm:p-10", className)} style={style}>
      <div className={cn("flex items-center gap-4", align === "right" && "flex-row-reverse")}>
        <p className={cn("rounded-md px-2.5 py-1 text-sm font-semibold", align === "right" ? "bg-peer text-background" : "bg-primary text-primary-foreground")}>
          {label}
        </p>
      </div>
      {/* In the same place on both, so the line passes through it unchanged. */}
      <div>
        <p className="font-mono text-sm tabular-nums">18:42</p>
        <p className="mt-2 text-3xl leading-tight font-bold tracking-[-0.03em] sm:text-6xl sm:leading-[1.02] lg:text-7xl">
          {QUESTION}
        </p>
      </div>
      <div className={cn("mt-auto max-w-3xl", align === "right" && "self-end text-right")}>{children}</div>
    </div>
  );
}
