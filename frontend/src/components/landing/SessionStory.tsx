import { Check, Code2, Link2, MessageSquare, NotebookPen } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { formatClock } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Portrait } from "./Portrait";

const STEPS = [
  {
    at: 0,
    title: "Send a link.",
    text: "Start a room and paste the link wherever you two already talk. It opens in the browser, with nothing to install.",
  },
  {
    at: 41,
    title: "They walk in.",
    text: "Everyone checks their camera and microphone at the door. Make the room private and nobody enters until you let them.",
  },
  {
    at: 9 * 60 + 20,
    title: "Point at the code.",
    text: "Share your screen. Sharp text wins over smooth motion, so line 40 is readable on the other side.",
  },
  {
    at: 38 * 60 + 5,
    title: "Keep what worked.",
    text: "Save the fix as a snippet, right in the room. Indentation and language stay exactly as you had them.",
  },
  {
    at: 47 * 60 + 12,
    title: "Close the tab.",
    text: "The chat, the notes and the snippets wait in your history, for the two of you only. The video was never recorded.",
  },
];

/** Runs towards `target` instead of jumping, like fast-forwarding a tape. */
function useRunningClock(target: number) {
  const still = useReducedMotion();
  const [shown, setShown] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    const start = performance.now();
    const origin = from.current;
    let frame = requestAnimationFrame(function run(now) {
      const progress = still ? 1 : Math.min(1, (now - start) / 900);
      from.current = origin + (target - origin) * (1 - (1 - progress) ** 3);
      setShown(Math.round(from.current));
      if (progress < 1) frame = requestAnimationFrame(run);
    });
    return () => cancelAnimationFrame(frame);
  }, [target, still]);
  return shown;
}

/** One session from link to history. Scrolling moves the clock. */
export function SessionStory() {
  const [step, setStep] = useState(0);
  const items = useRef<(HTMLLIElement | null)[]>([]);
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setStep(items.current.indexOf(entry.target as HTMLLIElement));
        }
      },
      // A step counts once it crosses a line somewhat below the middle.
      { rootMargin: "-58% 0px -41% 0px" },
    );
    for (const item of items.current) if (item) observer.observe(item);
    return () => observer.disconnect();
  }, []);
  const clock = useRunningClock(STEPS[step]!.at);

  return (
    <section aria-labelledby="story" className="mx-auto max-w-[84rem] px-4 pt-28 sm:px-8 lg:pt-40">
      <h2 id="story" className="text-[clamp(2.35rem,6.4vw,6rem)] leading-[0.98] font-extrabold tracking-[-0.045em]">
        Forty-seven minutes. <br />
        One bug less.
      </h2>
      <div className="mt-6 lg:mt-0 lg:grid lg:grid-cols-[2fr_3fr] lg:gap-16">
        <div className="sticky top-16 z-10 bg-background py-3 lg:order-last lg:flex lg:h-[calc(100svh-4rem)] lg:flex-col lg:justify-center">
          <p aria-hidden="true" className="font-mono text-4xl font-bold tracking-tighter tabular-nums sm:text-6xl lg:text-8xl">
            {formatClock(clock)}
          </p>
          <Stage step={step} />
        </div>
        <ol>
          {STEPS.map(({ title, text }, index) => (
            <li
              key={title}
              ref={(element) => {
                items.current[index] = element;
              }}
              className="flex min-h-[52svh] flex-col justify-end gap-3 pb-10 lg:min-h-[76svh] lg:justify-center lg:pb-0"
            >
              <h3 className={cn("text-3xl font-bold tracking-[-0.03em] transition-colors duration-500 sm:text-5xl", index !== step && "text-muted-foreground")}>
                {title}
              </h3>
              <p className="max-w-md text-lg text-muted-foreground">{text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

const MOVE = "absolute transition-all duration-700 ease-[cubic-bezier(0.3,0.9,0.2,1)]";

function Person({ who, className }: { who: "you" | "mira"; className: string }) {
  return (
    <div className={cn(MOVE, "overflow-hidden rounded-lg bg-tile", className)}>
      <Portrait who={who} className="absolute bottom-0 left-1/2 max-w-none -translate-x-1/2 h-[88%]" />
      <span className={cn("absolute bottom-0 left-0 h-1 w-full", who === "you" ? "bg-primary" : "bg-peer")} />
    </div>
  );
}

/** One set of objects that rearranges itself, so every step grows out of the last. */
function Stage({ step }: { step: number }) {
  const small = step === 2 || step === 3;
  return (
    <div aria-hidden="true" className="relative mt-3 h-[32svh] overflow-hidden rounded-xl border bg-stage lg:h-[54svh]">
      <div
        className={cn(
          MOVE,
          "rounded-lg border-2 border-dashed border-muted-foreground/40",
          "top-[16%] left-[52%] h-[68%] w-[42%]",
          step > 0 && "opacity-0",
        )}
      />
      <Person
        who="you"
        className={cn(
          step === 0 && "top-[16%] left-[6%] h-[68%] w-[42%]",
          step === 1 && "top-[8%] left-[3%] h-[84%] w-[46%]",
          small && "top-[6%] left-[80%] h-[42%] w-[17%]",
          step === 4 && "top-[35%] left-[30%] h-[30%] w-[12%] scale-50 opacity-0",
        )}
      />
      <Person
        who="mira"
        className={cn(
          step === 0 && "top-[16%] left-[110%] h-[68%] w-[42%]",
          step === 1 && "top-[8%] left-[51%] h-[84%] w-[46%]",
          small && "top-[52%] left-[80%] h-[42%] w-[17%]",
          step === 4 && "top-[35%] left-[60%] h-[30%] w-[12%] scale-50 opacity-0",
        )}
      />
      <div
        className={cn(
          MOVE,
          "top-[84%] left-1/2 flex -translate-1/2 items-center gap-2 whitespace-nowrap rounded-lg border bg-card px-4 py-2.5 font-mono text-xs font-medium shadow-lg sm:text-base",
          step > 0 && "left-[120%] opacity-0",
        )}
      >
        <Link2 className="size-4 text-peer" /> /m/bcdf-ghjk-mnpq
      </div>
      <pre
        className={cn(
          MOVE,
          "top-[6%] left-[3%] h-[88%] w-[75%] overflow-hidden rounded-lg border bg-card p-3 font-mono text-[10px] leading-relaxed sm:p-5 sm:text-sm sm:leading-loose lg:text-lg lg:leading-[2.1]",
          step < 2 && "translate-y-[110%] opacity-0",
          step === 3 && "scale-[0.96] opacity-35",
          step === 4 && "scale-75 opacity-0",
        )}
      >
        <Code n={36}>{"async function checkout(cart) {"}</Code>
        <Code n={37}>{"  // runs again on every retry"}</Code>
        <Code n={38}>  const total = await price(cart);</Code>
        <Code n={39}> </Code>
        <Code n={40} marked>{"  const key = randomUUID();"}</Code>
        <Code n={41}>{"  return charge(total, { key });"}</Code>
        <Code n={42}>{"}"}</Code>
      </pre>
      <div
        className={cn(
          MOVE,
          "top-1/2 left-[40.5%] w-[62%] -translate-1/2 rounded-lg border-2 border-live bg-card p-3 shadow-xl sm:p-5",
          step < 3 && "scale-90 opacity-0",
          step === 4 && "top-[20%] left-1/2 w-[80%] scale-90 opacity-0",
        )}
      >
        <p className="flex items-center gap-2 text-xs font-medium sm:text-sm">
          <Check className="size-4 text-live" /> Snippet saved
        </p>
        <pre className="mt-2 overflow-hidden font-mono text-[10px] sm:text-sm lg:text-xl">const key = cart.orderId;</pre>
      </div>
      <div
        className={cn(
          MOVE,
          "top-1/2 left-1/2 w-[86%] -translate-1/2 rounded-xl border bg-card p-4 shadow-xl sm:p-6",
          step < 4 && "translate-y-[60%] opacity-0",
        )}
      >
        <p className="text-base font-semibold sm:text-2xl">Checkout charges twice</p>
        <p className="text-xs text-muted-foreground sm:text-sm">You and Mira, 47 min</p>
        <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-xs sm:mt-5 sm:text-sm">
          <Kept icon={<MessageSquare />}>12 messages</Kept>
          <Kept icon={<NotebookPen />}>Shared notes</Kept>
          <Kept icon={<Code2 />}>1 snippet</Kept>
        </ul>
      </div>
    </div>
  );
}

const Code = ({ n, marked, children }: { n: number; marked?: boolean; children: string }) => (
  <span className={cn("block", marked && "-mx-5 bg-mine-soft px-5")}>
    <span className="mr-3 text-muted-foreground">{n}</span>
    {children}
  </span>
);

const Kept = ({ icon, children }: { icon: ReactNode; children: string }) => (
  <li className="flex items-center gap-1.5 [&_svg]:size-4 [&_svg]:text-peer">
    {icon} {children}
  </li>
);
