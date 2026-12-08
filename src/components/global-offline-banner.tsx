"use client";

import { useEffect, useState } from "react";
import { OfflineBanner } from "@/components/states";
import { useIsOnline } from "@/hooks/use-online-status";
import { formatTime } from "@/lib/dates";

/** Bandeau hors connexion affiché en haut de toutes les pages de l'application. */
export function GlobalOfflineBanner() {
  const online = useIsOnline();
  const [lastOnlineAt, setLastOnlineAt] = useState<string>();
  useEffect(() => {
    // Heure de la perte de réseau = dernier moment où les données affichées étaient à jour.
    const onOffline = () => setLastOnlineAt(formatTime(new Date()));
    window.addEventListener("offline", onOffline);
    return () => window.removeEventListener("offline", onOffline);
  }, []);
  if (online) return null;
  return (
    <div className="sticky top-safe z-40 px-5 pt-3 md:px-8">
      <div className="mx-auto max-w-[480px] md:max-w-[680px]">
        <OfflineBanner lastLoadedAt={lastOnlineAt} />
      </div>
    </div>
  );
}
