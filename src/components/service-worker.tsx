"use client";

import { useEffect } from "react";

/**
 * Enregistre le service worker en production uniquement.
 *
 * En dev, on fait l'inverse : on **désinstalle** tout service worker resté sur l'origine et on vide ses caches.
 * Un SW installé par une image de prod lancée sur le même `localhost:3000` sert `/_next/static` depuis son
 * cache (stratégie « cache d'abord ») ; or en dev Turbopack réutilise les mêmes noms de fichiers pour un
 * contenu qui change. Le navigateur exécutait alors du JS / CSS périmé : erreurs d'hydratation, classes
 * Tailwind manquantes, correctifs sans effet.
 */
export function ServiceWorkerRegistration() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    // Page publique du solde (familles, plan 20) : pas de service worker, donc pas d'installation proposée.
    if (window.location.pathname.startsWith("/s/")) return;
    if (process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
        /* contexte non sécurisé (HTTP) : la PWA ne s'installe pas, l'app fonctionne quand même */
      });
      return;
    }
    void (async () => {
      const registrations = await navigator.serviceWorker.getRegistrations();
      if (registrations.length === 0) return;
      await Promise.all(registrations.map((r) => r.unregister()));
      if ("caches" in window) await Promise.all((await caches.keys()).map((k) => caches.delete(k)));
      // La page courante a été chargée à travers l'ancien SW : on la recharge une fois, sans lui.
      if (navigator.serviceWorker.controller) window.location.reload();
    })().catch(() => {
      /* ignoré : au pire, l'utilisateur vide le cache à la main */
    });
  }, []);
  return null;
}
