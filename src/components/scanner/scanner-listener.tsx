"use client";

import { useCardScanner } from "@/hooks/use-card-scanner";
import { useScanNavigation } from "./use-scan-navigation";

/**
 * Écoute permanente d'un lecteur USB (mode clavier) — accueil caisse / tablette.
 * N'affiche rien ; ouvre la fiche de la carte lue.
 */
export function ScannerListener({ enabled = true }: { enabled?: boolean }) {
  const { handleScan } = useScanNavigation();
  useCardScanner({ onScan: handleScan, enabled, webNfc: false, keyboard: true });
  return <span data-testid="scanner-listener" hidden />;
}
