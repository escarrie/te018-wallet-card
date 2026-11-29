"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { env } from "@/env";
import type { MemberRef } from "@/lib/member";
import { tryNormalizeUid } from "@/lib/uid";
import { adminAction } from "@/server/action-result";
import { requireAdmin } from "@/server/auth";
import { getCurrentActivity } from "@/server/current-activity";
import { findCardByNumber, findCardByUid } from "@/server/queries/cards";
import { searchMembers } from "@/server/queries/members";
import { reassignCard, sellCard } from "@/server/services/cards";

export type TagCheck =
  | { kind: "new"; uid: string }
  | { kind: "active"; uid: string; cardId: string; number: number }
  | { kind: "in_stock"; uid: string; cardId: string; number: number }
  | { kind: "refused"; uid: string; cardId: string; number: number; status: string }
  | { kind: "invalid" };

/** Étape 1 : tag scanné. Nouveau → étape 2 ; déjà connu → fiche, revente (en stock) ou refus. */
export async function checkTagAction(rawUid: string, source: "webnfc" | "keyboard" | "manual"): Promise<TagCheck> {
  await requireAdmin();
  const raw = z.string().max(80).parse(rawUid);
  const uid = tryNormalizeUid(raw, source === "keyboard" ? env.READER_UID_FORMAT : "hex");
  if (!uid) return { kind: "invalid" };
  const card = await findCardByUid(uid);
  if (!card) return { kind: "new", uid };
  if (card.status === "active") return { kind: "active", uid, cardId: card.id, number: card.number };
  if (card.status === "in_stock") return { kind: "in_stock", uid, cardId: card.id, number: card.number };
  return { kind: "refused", uid, cardId: card.id, number: card.number, status: card.status };
}

/** Étape 2 : unicité du numéro gravé, vérifiée en direct. */
export async function checkNumberAction(number: number): Promise<{ available: boolean }> {
  await requireAdmin();
  const n = z.number().int().positive().max(999_999).parse(number);
  return { available: !(await findCardByNumber(n)) };
}

/** Étape 3 : recherche d'un membre existant. */
export async function searchMembersAction(q: string) {
  await requireAdmin();
  return searchMembers(z.string().max(60).parse(q));
}

export interface CardSaleRequest {
  opId: string;
  uid?: string;
  number?: number;
  /** Revente d'une carte en stock. */
  cardId?: string;
  member: MemberRef;
  engraved: boolean;
  engravingText?: string;
  initialTopupCents: number;
}

/** Validation de la vente : un seul appel, toutes les lignes en une transaction SQL (même group_id), idempotent. */
export async function sellCardAction(req: CardSaleRequest) {
  return adminAction(async (userId) => {
    const ctx = { opId: z.string().uuid().parse(req.opId), userId };
    const activity = await getCurrentActivity();
    const common = {
      member: req.member,
      engraved: req.engraved,
      engravingText: req.engravingText,
      initialTopupCents: req.initialTopupCents,
      activityId: activity?.id,
    };
    const res = req.cardId
      ? await reassignCard({ ...common, cardId: req.cardId }, ctx)
      : await sellCard({ ...common, uid: req.uid ?? "", number: req.number ?? 0 }, ctx);
    revalidatePath("/");
    return {
      cardId: res.cardId,
      number: res.number,
      balanceCents: res.balanceCents,
      totalCashCents: res.totalCashCents,
    };
  });
}
