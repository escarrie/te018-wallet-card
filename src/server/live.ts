import "server-only";
import { sql } from "@/db";

/** Tables qui déclenchent une actualisation (cf. migration 0004_live_events). */
export type LiveTopic = "transactions" | "cards";
export const LIVE_CHANNEL = "wallet_events";

type Listener = (topic: LiveTopic) => void;

interface LiveHub {
  listeners: Set<Listener>;
  ready: Promise<unknown> | null;
}

// Un seul `LISTEN` par processus (conservé entre les rechargements à chaud en dev), réparti entre les clients SSE.
const globalForLive = globalThis as unknown as { liveHub?: LiveHub };
const hub: LiveHub = (globalForLive.liveHub ??= { listeners: new Set(), ready: null });

function ensureListening() {
  hub.ready ??= sql
    .listen(LIVE_CHANNEL, (payload) => {
      if (payload !== "transactions" && payload !== "cards") return;
      for (const l of hub.listeners) l(payload);
    })
    .catch((err) => {
      hub.ready = null; // nouvelle tentative au prochain abonnement
      throw err;
    });
  return hub.ready;
}

/** S'abonne aux événements de la base ; renvoie la fonction de désabonnement. */
export async function subscribeLive(listener: Listener): Promise<() => void> {
  await ensureListening();
  hub.listeners.add(listener);
  return () => {
    hub.listeners.delete(listener);
  };
}
