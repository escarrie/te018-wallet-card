"use client";

import { useEffect } from "react";
import { KeystrokeDetector } from "@/lib/keystroke-detector";
import { isTextField } from "@/hooks/use-card-scanner";

/**
 * Un lecteur termine sa frappe par Entrée : sur un écran qui n'écoute pas les scans (vente, recharge…), cette
 * touche activerait le bouton qui a le focus (« Encaisser », un produit…). On neutralise cette seule touche.
 */
export function ReaderEnterGuard() {
  useEffect(() => {
    const detector = new KeystrokeDetector();
    const controller = new AbortController();
    window.addEventListener(
      "keydown",
      (e) => {
        if (isTextField(e.target)) return;
        if (detector.feed(e.key, e.timeStamp || performance.now())) e.preventDefault();
      },
      { capture: true, signal: controller.signal },
    );
    return () => controller.abort();
  }, []);
  return null;
}
