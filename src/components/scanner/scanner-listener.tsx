"use client";

import { useCardScanner } from "@/hooks/use-card-scanner";
import { useScanNavigation } from "./use-scan-navigation";

/**
 * Écoute permanente d'un lecteur USB (mode clavier) — accueil caisse, fiche carte, carte bloquée, fin de vente d'une carte.
 * N'affiche rien ; ouvre l'écran adapté à la carte lue (vente, alerte, fiche, vente d'une nouvelle carte).
 */
export function ScannerListener({ enabled = true }: { enabled?: boolean }) {
  const { handleScan } = useScanNavigation();
  useCardScanner({ onScan: handleScan, enabled, webNfc: false, keyboard: true });
  return <span data-testid="scanner-listener" hidden />;
}
