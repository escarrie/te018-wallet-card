"use client";

import { useSyncExternalStore } from "react";

/** `true` si la media query correspond (false côté serveur). */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (cb) => {
      const mql = window.matchMedia(query);
      mql.addEventListener("change", cb);
      return () => mql.removeEventListener("change", cb);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/** Tablette paysage / PC (≥ 1024 px) : panneaux latéraux des maquettes *Desk. */
export const DESKTOP_QUERY = "(min-width: 1024px)";
