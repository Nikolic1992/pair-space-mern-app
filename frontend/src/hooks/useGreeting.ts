import { useEffect, useState } from "react";
import { greeting } from "@/lib/format";

/** Moves on by itself when a dashboard stays open from morning into afternoon. */
export function useGreeting() {
  const [text, setText] = useState(() => greeting());
  useEffect(() => {
    const timer = setInterval(() => setText(greeting()), 60_000);
    return () => clearInterval(timer);
  }, []);
  return text;
}
