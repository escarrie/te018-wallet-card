import "server-only";
import { authenticateBridgeDevice } from "@/server/services/card-link";

/** Réponse texte brut (lue par la passerelle en C / Swift sans analyseur JSON). */
export function plain(body: string, status = 200) {
  return new Response(`${body}\n`, {
    status,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
  });
}

/** Garde des routes `/api/bridge/*` : jeton d'appareil `Authorization: Bearer …` (pas de session). */
export async function requireBridgeDevice(request: Request) {
  const header = request.headers.get("authorization") ?? "";
  const token = /^Bearer\s+(\S+)$/i.exec(header)?.[1];
  return authenticateBridgeDevice(token);
}
