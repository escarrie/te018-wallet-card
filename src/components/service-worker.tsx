"use client";

import { useEffect } from "react";

/** Enregistre le service worker (production uniquement : en dev il gênerait le rechargement à chaud). */
export function ServiceWorkerRegistration() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
      /* contexte non sécurisé (HTTP) : la PWA ne s'installe pas, l'app fonctionne quand même */
    });
  }, []);
  return null;
}
