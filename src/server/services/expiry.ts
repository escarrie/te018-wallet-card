import "server-only";
import { randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { cards, transactions } from "@/db/schema";
import { addMonths } from "@/lib/dates";
import { closeAssignment, lockCard } from "./cards-common";
import { runOperation } from "./operation";
import { getSettings } from "./settings";

/** Date de dernière activité d'une carte : dernière transaction, sinon création. */
// Colonnes qualifiées en dur : sur une requête mono-table, Drizzle écrit `"id"` sans le nom de la table
// (qui désignerait alors `t.id` dans la sous-requête).
export const lastActivitySql = sql<Date>`coalesce(
  (select max(t.created_at) from ${transactions} t where t.card_id = "cards"."id"),
  "cards"."created_at"
)`;

export interface ExpireResult {
  expired: { cardId: string; number: number; balanceCents: number }[];
}

/**
 * Péremption : cartes actives sans transaction depuis `expiry_months` → `expiry_to_unit` (−solde),
 * solde 0, statut `expired`, `user_id = null`. Idempotent : une carte déjà expirée n'est jamais retraitée,
 * et chaque carte est revérifiée sous verrou.
 */
export async function expireCards(now: Date = new Date()): Promise<ExpireResult> {
  const { expiry_months } = await getSettings();
  const threshold = addMonths(now, -expiry_months);
  const candidates = await db
    .select({ id: cards.id })
    .from(cards)
    .where(and(eq(cards.status, "active"), sql`${lastActivitySql} < ${threshold.toISOString()}::timestamptz`));

  const expired: ExpireResult["expired"] = [];
  for (const { id } of candidates) {
    const res = await runOperation("expiry", { opId: randomUUID(), userId: null }, async (tx, groupId) => {
      const card = await lockCard(tx, id);
      const [{ last }] = await tx.select({ last: lastActivitySql }).from(cards).where(eq(cards.id, id));
      if (card.status !== "active" || new Date(last) >= threshold)
        return { skipped: true, cardId: id, number: card.number, balanceCents: 0 };
      if (card.balanceCents > 0) {
        await tx.insert(transactions).values({
          cardId: id,
          type: "expiry_to_unit",
          amountCents: -card.balanceCents,
          balanceAfterCents: 0,
          userId: null,
          note: "Péremption automatique",
          groupId,
          createdAt: now,
        });
      }
      await tx.update(cards).set({ status: "expired", balanceCents: 0, closedAt: now }).where(eq(cards.id, id));
      await closeAssignment(tx, id, "expired", now);
      return { skipped: false, cardId: id, number: card.number, balanceCents: card.balanceCents };
    });
    if (!res.skipped) expired.push({ cardId: res.cardId, number: res.number, balanceCents: res.balanceCents });
  }
  return { expired };
}
