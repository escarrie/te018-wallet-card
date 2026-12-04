import { z } from "zod";
import { plain, requireBridgeDevice } from "@/server/bridge-auth";
import { bridgeCardLink } from "@/server/services/card-link";

const bodySchema = z.object({
  uid: z.string().min(8).max(40),
  // Zone utilisateur NTAG213 : 144 octets au plus (288 caractères hex).
  ndef: z.string().max(288),
});

/**
 * Passerelle ACR122U (plan 20). Corps `application/x-www-form-urlencoded` : `uid`, `ndef` (pages 4 et suivantes, hex).
 * Réponses (texte brut) : `ok` (lien conforme, carte marquée programmée), `write <cc> <octets hex>`,
 * `unknown` (404 : carte inconnue ou en stock), `unauthorized` (401), `invalid` (400).
 */
export async function POST(request: Request) {
  const device = await requireBridgeDevice(request);
  if (!device) return plain("unauthorized", 401);
  const form = await request.formData().catch(() => null);
  const parsed = bodySchema.safeParse({ uid: form?.get("uid"), ndef: form?.get("ndef") ?? "" });
  if (!parsed.success) return plain("invalid", 400);
  try {
    const res = await bridgeCardLink(parsed.data);
    if (res.status === "unknown") return plain("unknown", 404);
    if (res.status === "ok") return plain("ok");
    return plain(`write ${res.cc} ${res.data}`);
  } catch {
    return plain("invalid", 400);
  }
}
