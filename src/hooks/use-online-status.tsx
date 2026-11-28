"use client";

import { createContext, useContext, useSyncExternalStore } from "react";

function subscribe(callback: () => void) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

/** `true` si le navigateur est en ligne (rendu serveur : en ligne). */
export function useOnlineStatus(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  );
}

const OnlineContext = createContext<boolean>(true);

/** Fournit l'état de connexion à toute l'application (désactive ventes / recharges hors ligne). */
export function OnlineStatusProvider({ children }: { children: React.ReactNode }) {
  const online = useOnlineStatus();
  return <OnlineContext.Provider value={online}>{children}</OnlineContext.Provider>;
}

export function useIsOnline(): boolean {
  return useContext(OnlineContext);
}
