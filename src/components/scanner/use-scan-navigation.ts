"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState, useTransition } from "react";
import { toast } from "sonner";
import { findCardByNumberAction, resolveCard } from "@/app/(app)/cards/actions";
import type { ScanSource } from "@/hooks/use-card-scanner";

/** Résout un UID lu (ou un numéro saisi) côté serveur puis ouvre l'écran adapté. */
export function useScanNavigation() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [searchError, setSearchError] = useState<string>();

  const handleScan = useCallback(
    (raw: string, source: ScanSource) => {
      startTransition(async () => {
        const res = await resolveCard(raw, source);
        if (res.kind === "invalid") {
          toast.error("Lecture invalide : rapprochez à nouveau la carte.");
          return;
        }
        router.push(res.href);
      });
    },
    [router],
  );

  const handleNumber = useCallback(
    (number: number) => {
      setSearchError(undefined);
      startTransition(async () => {
        const res = await findCardByNumberAction(number);
        if ("notFound" in res) setSearchError(`Carte #${String(number).padStart(3, "0")} introuvable.`);
        else router.push(res.href);
      });
    },
    [router],
  );

  return { handleScan, handleNumber, pending, searchError };
}
