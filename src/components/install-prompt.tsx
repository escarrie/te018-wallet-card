"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { detectInstallState, type InstallState } from "@/lib/pwa";

/** Évènement `beforeinstallprompt` (Chrome / Edge / Android), absent des types DOM standard. */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

interface InstallPromptValue {
  state: InstallState;
  /** Ouvre l'invite native ; renvoie `true` si l'utilisateur a accepté. */
  install(): Promise<boolean>;
}

const InstallPromptContext = createContext<InstallPromptValue>({
  state: "unsupported",
  install: async () => false,
});

function isStandalone() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    window.matchMedia("(display-mode: fullscreen)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

/**
 * Capte `beforeinstallprompt` dès le chargement des écrans connectés (il n'est émis qu'une fois, tôt)
 * pour que le bouton « Installer l'application » de Paramètres puisse le rejouer (plan 23).
 */
export function InstallPromptProvider({ children }: { children: React.ReactNode }) {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [state, setState] = useState<InstallState>("unsupported");

  useEffect(() => {
    const refresh = (prompt: BeforeInstallPromptEvent | null) =>
      setState(
        detectInstallState({
          standalone: isStandalone(),
          userAgent: navigator.userAgent,
          maxTouchPoints: navigator.maxTouchPoints,
          hasPrompt: prompt !== null,
        }),
      );
    refresh(null);
    const onPrompt = (e: Event) => {
      e.preventDefault();
      const p = e as BeforeInstallPromptEvent;
      setDeferred(p);
      refresh(p);
    };
    const onInstalled = () => {
      setDeferred(null);
      setState("installed");
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const install = useCallback(async () => {
    if (!deferred) return false;
    await deferred.prompt();
    const { outcome } = await deferred.userChoice;
    // L'évènement ne peut servir qu'une fois.
    setDeferred(null);
    if (outcome === "accepted") setState("installed");
    else setState("unsupported");
    return outcome === "accepted";
  }, [deferred]);

  return <InstallPromptContext.Provider value={{ state, install }}>{children}</InstallPromptContext.Provider>;
}

export function useInstallPrompt() {
  return useContext(InstallPromptContext);
}
