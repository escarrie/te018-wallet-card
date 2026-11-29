"use server";

import { z } from "zod";
import { env } from "@/env";
import { cardHref, unknownCardHref } from "@/lib/card-routes";
import { tryNormalizeUid } from "@/lib/uid";
import { requireAdmin } from "@/server/auth";
import { findCardByNumber, findCardByUid } from "@/server/queries/cards";

export type ResolveResult =
  | { kind: "found"; cardId: string; number: number; status: string; href: string }
  | { kind: "unknown"; uid: string; href: string }
  | { kind: "invalid" };

const resolveSchema = z.object({ rawUid: z.string().max(80), source: z.enum(["webnfc", "keyboard"]) });

/**
 * Lecture d'un tag : normalise l'UID (Web NFC = hex `aa:bb:…` ; lecteur USB = READER_UID_FORMAT),
 * cherche la carte et indique l'écran à ouvrir (fiche, alerte carte bloquée, carte inconnue).
 */
export async function resolveCard(rawUid: string, source: "webnfc" | "keyboard"): Promise<ResolveResult> {
  await requireAdmin();
  const input = resolveSchema.parse({ rawUid, source });
  const uid = tryNormalizeUid(input.rawUid, input.source === "webnfc" ? "hex" : env.READER_UID_FORMAT);
  if (!uid) return { kind: "invalid" };
  const card = await findCardByUid(uid);
  if (!card) return { kind: "unknown", uid, href: unknownCardHref(uid) };
  return { kind: "found", cardId: card.id, number: card.number, status: card.status, href: cardHref(card) };
}

/** Recherche de secours par numéro gravé. */
export async function findCardByNumberAction(number: number): Promise<{ href: string } | { notFound: true }> {
  await requireAdmin();
  const n = z.number().int().positive().max(999_999).parse(number);
  const card = await findCardByNumber(n);
  return card ? { href: cardHref(card) } : { notFound: true };
}
