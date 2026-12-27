import { useState } from "react";
import { JoinMeetingForm } from "@/components/JoinMeetingForm";
import { parseMeetingCode } from "@/lib/meeting-link";
import { cn } from "@/lib/utils";
import { SignUpButton } from "./SignUpButton";

/** Your half is filled in. The other half fills once there is a room to join. */
export function Finale() {
  const [isPaired, setPaired] = useState(false);
  const title = "text-[clamp(2.75rem,6.6vw,6.5rem)] leading-[0.95] font-extrabold tracking-[-0.05em]";
  return (
    <section className="grid lg:min-h-[80svh] lg:grid-cols-2">
      <div className="flex flex-col justify-between gap-14 bg-primary px-6 py-16 text-primary-foreground sm:px-10 lg:py-20">
        <h2 className={title}>Your half is ready.</h2>
        <SignUpButton className="self-start bg-primary-foreground text-primary hover:bg-primary-foreground/90" />
      </div>
      <div
        className={cn(
          "relative flex flex-col justify-between gap-14 px-6 py-16 transition-colors duration-500 sm:px-10 lg:py-20",
          isPaired && "text-background",
        )}
        onInput={(event) => setPaired(parseMeetingCode((event.target as HTMLInputElement).value) !== null)}
      >
        <div
          aria-hidden="true"
          className={cn(
            "absolute inset-0 origin-right bg-peer transition-transform duration-700 ease-[cubic-bezier(0.2,0.9,0.2,1)]",
            !isPaired && "scale-x-0",
          )}
        />
        <div aria-hidden="true" className="pointer-events-none absolute inset-3 rounded-lg border-2 border-dashed border-muted-foreground/40" />
        <h2 className={cn(title, "relative")}>{isPaired ? "There you are." : "The other half is a link away."}</h2>
        <div className="relative w-full max-w-md rounded-xl border bg-card p-5 text-foreground">
          <JoinMeetingForm />
        </div>
      </div>
    </section>
  );
}
