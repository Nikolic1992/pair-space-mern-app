import { Server, Unplug } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Portrait } from "./Portrait";

/** Shows that a running call doesn't depend on the server. */
export function ConnectionDemo() {
  const [online, setOnline] = useState(true);
  const line = "[vector-effect:non-scaling-stroke]";
  const face = "absolute top-[72%] size-28 -translate-1/2 overflow-hidden rounded-full bg-tile ring-8 ring-background sm:size-52";
  return (
    <section aria-labelledby="direct" className="mx-auto max-w-[84rem] px-4 py-28 sm:px-8 lg:py-40">
      <h2 id="direct" className="text-center text-[clamp(2.5rem,6.4vw,6rem)] leading-[0.98] font-extrabold tracking-[-0.045em]">
        Pull the plug on us. <br /> Keep talking.
      </h2>
      <div className="relative mt-14 h-80 sm:h-[30rem]" aria-hidden="true">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" fill="none" className="absolute inset-0 size-full">
          <g
            strokeWidth="2"
            strokeDasharray="3 7"
            className={cn("stroke-muted-foreground transition-opacity duration-500", !online && "opacity-0")}
          >
            <path d="M16 70 L50 10" className={line} />
            <path d="M84 70 L50 10" className={line} />
          </g>
          <path d="M16 69.5 H84" strokeWidth={online ? 8 : 12} strokeDasharray="20 16" className={cn(line, "animate-flow stroke-primary transition-all duration-500")} />
          <path d="M84 74.5 H16" strokeWidth={online ? 8 : 12} strokeDasharray="20 16" className={cn(line, "animate-flow stroke-peer transition-all duration-500")} />
        </svg>
        <div
          className={cn(
            "absolute top-0 left-1/2 flex -translate-x-1/2 items-center gap-3 rounded-xl border bg-card px-5 py-3.5 font-medium whitespace-nowrap transition-all duration-700 sm:text-xl",
            !online && "translate-y-6 rotate-[-7deg] border-dashed opacity-50",
          )}
        >
          {online ? <Server className="size-5" /> : <Unplug className="size-5" />} PairSpace server
        </div>
        <div className={cn(face, "left-[16%]")}>
          <Portrait who="you" className="absolute bottom-0 left-1/2 max-w-none -translate-x-1/2 h-[90%]" />
        </div>
        <div className={cn(face, "left-[84%]")}>
          <Portrait who="mira" className="absolute bottom-0 left-1/2 max-w-none -translate-x-1/2 h-[90%]" />
        </div>
      </div>
      <div className="mt-6 flex flex-col items-center gap-5 text-center">
        <p role="status" className="text-xl font-medium">
          {online ? "The server introduced you. The call runs between you." : "Server gone. You're still talking."}
        </p>
        <Button variant="outline" size="lg" onClick={() => setOnline(!online)} className="h-12 px-7 text-base">
          {online ? "Unplug the server" : "Plug it back in"}
        </Button>
        <p className="max-w-lg text-muted-foreground">
          Video and sound go from browser to browser, encrypted. When a network won't allow that, a relay
          passes them on, still encrypted.
        </p>
      </div>
    </section>
  );
}
