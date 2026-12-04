"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { env } from "@/env";
import { scanHref, unknownCardHref } from "@/lib/card-routes";
import { tryNormalizeUid } from "@/lib/uid";
import { requireAdmin } from "@/server/auth";
import { findCardByNumber, findCardByUid } from "@/server/queries/cards";
import { getCardLink, markCardLinkWritten, syncCardLinkFromScan } from "@/server/services/card-link";

export type ResolveResult =
  | { kind: "found"; cardId: string; number: number; status: string; href: string; linkOk?: boolean }
  | { kind: "unknown"; uid: string; href: string }
  | { kind: "invalid" };

const resolveSchema = z.object({
  rawUid: z.string().max(80),
  source: z.enum(["webnfc", "keyboard"]),
  urls: z.array(z.string().max(300).nullable()).max(8).optional(),
});

/**
 * Lecture d'un tag : normalise l'UID (Web NFC = hex `aa:bb:…` ; lecteur USB = READER_UID_FORMAT),
 * cherche la carte et indique l'écran à ouvrir (fiche, alerte carte bloquée, carte inconnue).
 */
export async function resolveCard(
  rawUid: string,
  source: "webnfc" | "keyboard",
  urls?: (string | null)[],
): Promise<ResolveResult> {
  await requireAdmin();
  const input = resolveSchema.parse({ rawUid, source, urls });
  const uid = tryNormalizeUid(input.rawUid, input.source === "webnfc" ? "hex" : env.READER_UID_FORMAT);
  if (!uid) return { kind: "invalid" };
  const card = await findCardByUid(uid);
  if (!card) return { kind: "unknown", uid, href: unknownCardHref(uid) };
  // Web NFC : le contenu NDEF lu indique si le lien public est à jour (plan 20).
  const linkOk = input.urls ? await syncCardLinkFromScan(card.id, input.urls) : undefined;
  return { kind: "found", cardId: card.id, number: card.number, status: card.status, href: scanHref(card), linkOk };
}

/** Recherche de secours par numéro gravé. */
export async function findCardByNumberAction(number: number): Promise<{ href: string } | { notFound: true }> {
  await requireAdmin();
  const n = z.number().int().positive().max(999_999).parse(number);
  const card = await findCardByNumber(n);
  return card ? { href: scanHref(card) } : { notFound: true };
}

/** Lien attendu d'une carte, pour la programmer (Web NFC). */
export async function getCardLinkAction(cardId: string) {
  await requireAdmin();
  const link = await getCardLink(z.string().uuid().parse(cardId));
  return link ? { url: link.url, token: link.token, uid: link.uid, written: Boolean(link.writtenAt) } : null;
}

/** Confirmation après relecture conforme de la carte : `link_written_at` renseigné (ignoré si le jeton a changé). */
export async function confirmCardLinkAction(cardId: string, token: string) {
  await requireAdmin();
  const ok = await markCardLinkWritten(z.string().uuid().parse(cardId), z.string().max(64).parse(token));
  revalidatePath(`/cards/${cardId}`);
  return ok;
}
