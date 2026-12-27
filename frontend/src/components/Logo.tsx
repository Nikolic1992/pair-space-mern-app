import { cn } from "@/lib/utils";

/** Two brackets that hold one space between them. */
export function Logo({ className, wordmark = true }: { className?: string; wordmark?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2 font-semibold tracking-tight", className)}>
      <svg viewBox="0 0 32 32" fill="none" strokeWidth="4" className="size-6" aria-hidden="true">
        <path d="M15 5H6v16h9" className="stroke-primary" strokeLinecap="square" />
        <path d="M17 11h9v16h-9" className="stroke-peer" strokeLinecap="square" />
      </svg>
      {wordmark ? "PairSpace" : <span className="sr-only">PairSpace</span>}
    </span>
  );
}
