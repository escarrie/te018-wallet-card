"use client";

import { useCallback, useSyncExternalStore } from "react";

const EVENT = "stored-choice";

/**
 * Préférence d'affichage mémorisée sur l'appareil (localStorage), limitée à une liste de valeurs.
 * Côté serveur et au premier rendu, renvoie `fallback` (pas d'écart d'hydratation).
 */
export function useStoredChoice<T extends string>(
  key: string,
  values: readonly T[],
  fallback: T,
): [T, (value: T) => void] {
  const value = useSyncExternalStore(
    (cb) => {
      window.addEventListener("storage", cb);
      window.addEventListener(EVENT, cb);
      return () => {
        window.removeEventListener("storage", cb);
        window.removeEventListener(EVENT, cb);
      };
    },
    () => {
      try {
        const v = window.localStorage.getItem(key);
        return values.includes(v as T) ? (v as T) : fallback;
      } catch {
        return fallback;
      }
    },
    () => fallback,
  );

  const set = useCallback(
    (next: T) => {
      try {
        window.localStorage.setItem(key, next);
      } catch {
        // Stockage indisponible (navigation privée) : le choix n'est pas mémorisé.
      }
      window.dispatchEvent(new Event(EVENT));
    },
    [key],
  );

  return [value, set];
}
