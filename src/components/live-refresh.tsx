"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

type Topic = "transactions" | "cards";
const DEBOUNCE_MS = 300;

/**
 * Actualisation en direct (plan 16) : écoute `/api/live` (SSE) et relit la page (`router.refresh()`) quand
 * une autre caisse écrit dans le journal ou modifie une carte. Les rafraîchissements sont regroupés ; un
 * onglet masqué est rafraîchi à son retour ; après une reconnexion, on rafraîchit pour rattraper les événements manqués.
 */
export function LiveRefresh({ topics = ["transactions", "cards"] }: { topics?: Topic[] }) {
  const router = useRouter();
  const [connected, setConnected] = useState(false);
  const topicsKey = topics.join(",");
  const timer = useRef<number | undefined>(undefined);
  const pendingWhileHidden = useRef(false);

  useEffect(() => {
    const wanted = new Set(topicsKey.split(","));
    const refresh = () => {
      if (document.visibilityState === "hidden") {
        pendingWhileHidden.current = true;
        return;
      }
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => router.refresh(), DEBOUNCE_MS);
    };
    const source = new EventSource("/api/live");
    let hadError = false;
    source.addEventListener("ready", () => {
      setConnected(true);
      if (hadError) refresh(); // reconnexion : on rattrape ce qui a pu être manqué
      hadError = false;
    });
    source.addEventListener("change", (e) => {
      if (wanted.has((e as MessageEvent<string>).data)) refresh();
    });
    source.onerror = () => {
      hadError = true;
      setConnected(false);
    };
    const onVisible = () => {
      if (document.visibilityState === "visible" && pendingWhileHidden.current) {
        pendingWhileHidden.current = false;
        refresh();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      source.close();
      window.clearTimeout(timer.current);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [router, topicsKey]);

  return (
    <span
      role="status"
      data-testid="live-status"
      data-connected={connected}
      title={connected ? "Mise à jour en direct active" : "Mise à jour en direct indisponible : reconnexion…"}
      className={cn(
        "pointer-events-none fixed right-3 bottom-3 z-40 hidden items-center gap-1.5 rounded-full border border-border bg-surface/90 px-2.5 py-1 text-xs font-semibold shadow-sm backdrop-blur md:flex print:hidden",
        connected ? "text-success" : "text-muted-foreground",
      )}
    >
      <span className={cn("size-2 rounded-full", connected ? "bg-success" : "bg-[#9AA1AE]")} aria-hidden />
      {connected ? "En direct" : "Reconnexion…"}
    </span>
  );
}
