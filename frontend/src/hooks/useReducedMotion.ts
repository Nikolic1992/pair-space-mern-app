import { useSyncExternalStore } from "react";

const query = () => matchMedia("(prefers-reduced-motion: reduce)");

export const useReducedMotion = () =>
  useSyncExternalStore(
    (onChange) => {
      const media = query();
      media.addEventListener("change", onChange);
      return () => media.removeEventListener("change", onChange);
    },
    () => query().matches,
  );
