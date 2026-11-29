"use client";

import { Maximize, Minimize } from "lucide-react";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { cn } from "@/lib/utils";

const subscribe = (cb: () => void) => {
  document.addEventListener("fullscreenchange", cb);
  return () => document.removeEventListener("fullscreenchange", cb);
};

/**
 * « Mode caisse » : plein écran (Fullscreen API) + écran maintenu allumé (Wake Lock API) tant qu'il est actif.
 * Le verrou est repris au retour sur l'onglet (le navigateur le libère quand la page est masquée).
 */
export function KioskToggle({ compact = false, className }: { compact?: boolean; className?: string }) {
  const supported = useSyncExternalStore(
    () => () => {},
    () => typeof document.documentElement.requestFullscreen === "function",
    () => false,
  );
  const fullscreen = useSyncExternalStore(
    subscribe,
    () => document.fullscreenElement !== null,
    () => false,
  );
  const lock = useRef<WakeLockSentinel | null>(null);
  const [error, setError] = useState<string>();

  const acquire = useCallback(async () => {
    if (!("wakeLock" in navigator) || lock.current) return;
    try {
      lock.current = await navigator.wakeLock.request("screen");
      lock.current.addEventListener("release", () => {
        lock.current = null;
      });
    } catch {
      /* refusé (batterie faible, onglet masqué) : le plein écran reste actif */
    }
  }, []);

  useEffect(() => {
    if (!fullscreen) {
      void lock.current?.release();
      return;
    }
    void acquire();
    const onVisible = () => document.visibilityState === "visible" && void acquire();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [fullscreen, acquire]);

  if (!supported) return null;
  const Icon = fullscreen ? Minimize : Maximize;
  const label = fullscreen ? "Quitter le mode caisse" : "Mode caisse (plein écran)";
  return (
    <div className={cn("flex flex-col gap-1", className)}>
      <button
        type="button"
        aria-pressed={fullscreen}
        aria-label={compact ? label : undefined}
        title={label}
        onClick={async () => {
          setError(undefined);
          try {
            if (fullscreen) await document.exitFullscreen();
            else await document.documentElement.requestFullscreen({ navigationUI: "hide" });
          } catch {
            setError("Plein écran refusé par le navigateur.");
          }
        }}
        className={cn(
          "flex items-center justify-center gap-2 rounded-[14px] border border-border bg-surface text-sm font-semibold",
          compact ? "size-11" : "h-11 px-4",
        )}
      >
        <Icon className="size-[18px]" aria-hidden />
        {!compact && label}
      </button>
      {error && <span className="text-xs text-danger">{error}</span>}
    </div>
  );
}
