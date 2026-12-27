import { cn } from "@/lib/utils";

/** The two people on the start page, each drawn in their own ink. */
export function Portrait({ who, className }: { who: "mira" | "you"; className?: string }) {
  const isMira = who === "mira";
  // The same in both themes, because the tiles behind them are always dark.
  const ink = isMira ? "oklch(0.76 0.11 248)" : "oklch(0.82 0.15 82)";
  return (
    <svg viewBox="0 0 120 120" aria-hidden="true" className={cn("aspect-square", className)}>
      <g className="animate-nod [transform-box:fill-box] [transform-origin:50%_100%]" style={{ animationDelay: isMira ? "-2s" : "0s" }}>
        {isMira && <path d="M34 46c0-19 11-30 26-30s26 11 26 30v34H34z" fill="oklch(0.33 0.08 255)" />}
        <rect x="51" y="62" width="18" height="26" fill={ink} opacity="0.72" />
        <path d="M14 122c0-26 18-38 37-39 5 6 13 6 18 0 19 1 37 13 37 39z" fill={isMira ? "oklch(0.45 0.12 252)" : "oklch(0.56 0.13 66)"} />
        <rect x="41" y="27" width="38" height="46" rx="19" fill={ink} />
        {isMira ? (
          <path d="M39 47c0-17 9-26 22-26 12 0 20 8 20 24-13 0-24-4-29-12-2 7-6 11-13 14z" fill="oklch(0.33 0.08 255)" />
        ) : (
          <path d="M39 43c-3-17 8-26 22-26 13 0 23 7 20 25-4-3-6-7-7-11-10 3-21 3-28 0-1 5-3 9-7 12z" fill="oklch(0.36 0.07 60)" />
        )}
        <g fill="oklch(0.22 0.03 262)" className="animate-blink [transform-box:fill-box] [transform-origin:center]" style={{ animationDelay: isMira ? "-1.4s" : "0s" }}>
          <circle cx="52" cy="50" r="2.4" />
          <circle cx="68" cy="50" r="2.4" />
        </g>
        <path d="M54 61q6 5 12 0" fill="none" stroke="oklch(0.22 0.03 262)" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M37 47a23 25 0 0 1 46 0" fill="none" stroke="oklch(0.95 0.01 255)" strokeWidth="4" />
        <rect x="33" y="43" width="8" height="17" rx="4" fill="oklch(0.95 0.01 255)" />
        <rect x="79" y="43" width="8" height="17" rx="4" fill="oklch(0.95 0.01 255)" />
      </g>
    </svg>
  );
}
