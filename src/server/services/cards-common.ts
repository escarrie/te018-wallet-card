import "server-only";
import { and, eq, isNull, sql } from "drizzle-orm";
import type { Tx } from "@/db";
import { cardAssignments, cards, members } from "@/db/schema";
import { type MemberRef, memberRefSchema } from "@/lib/member";
import { CardNotActive, CardNotFound, DomainError, InsufficientBalance } from "@/server/errors";

export type CardRow = typeof cards.$inferSelect;

/** Verrouille une carte (`SELECT … FOR UPDATE`). */
export async function lockCard(tx: Tx, cardId: string): Promise<CardRow> {
  const [card] = await tx.select().from(cards).where(eq(cards.id, cardId)).for("update");
  if (!card) throw new CardNotFound({ cardId });
  return card;
}

/**
 * Crédit atomique d'une carte active. Lève CardNotFound / CardNotActive.
 */
export async function creditCard(tx: Tx, cardId: string, amountCents: number, now: Date): Promise<number> {
  const [row] = await tx
    .update(cards)
    .set({ balanceCents: sql`${cards.balanceCents} + ${amountCents}`, lastUsedAt: now })
    .where(and(eq(cards.id, cardId), eq(cards.status, "active")))
    .returning({ balanceCents: cards.balanceCents });
  if (row) return row.balanceCents;
  throw await explainFailure(tx, cardId, amountCents);
}

/**
 * Débit atomique : `UPDATE … WHERE status = 'active' AND balance_cents >= $amount RETURNING`.
 * 0 ligne → solde insuffisant ou carte inactive (erreur explicite, rien n'est écrit).
 */
export async function debitCard(tx: Tx, cardId: string, amountCents: number, now: Date): Promise<number> {
  const [row] = await tx
    .update(cards)
    .set({ balanceCents: sql`${cards.balanceCents} - ${amountCents}`, lastUsedAt: now })
    .where(and(eq(cards.id, cardId), eq(cards.status, "active"), sql`${cards.balanceCents} >= ${amountCents}`))
    .returning({ balanceCents: cards.balanceCents });
  if (row) return row.balanceCents;
  throw await explainFailure(tx, cardId, amountCents);
}

async function explainFailure(tx: Tx, cardId: string, amountCents: number): Promise<DomainError> {
  const [card] = await tx
    .select({ status: cards.status, balanceCents: cards.balanceCents })
    .from(cards)
    .where(eq(cards.id, cardId));
  if (!card) return new CardNotFound({ cardId });
  if (card.status !== "active") return new CardNotActive({ status: card.status });
  return new InsufficientBalance({ balanceCents: card.balanceCents, requiredCents: amountCents });
}

/** Résout un membre existant ou en crée un nouveau. */
export async function resolveMember(tx: Tx, ref: MemberRef): Promise<string> {
  const parsed = memberRefSchema.parse(ref);
  if ("id" in parsed) {
    const [m] = await tx.select({ id: members.id }).from(members).where(eq(members.id, parsed.id));
    if (!m) throw new DomainError("MEMBER_NOT_FOUND");
    return m.id;
  }
  const [m] = await tx.insert(members).values(parsed).returning({ id: members.id });
  return m.id;
}

/** Ouvre l'attribution d'une carte à un membre. */
export async function openAssignment(tx: Tx, cardId: string, memberId: string, now: Date) {
  await tx.insert(cardAssignments).values({ cardId, memberId, assignedAt: now });
}

/** Clôture l'attribution en cours d'une carte. */
export async function closeAssignment(
  tx: Tx,
  cardId: string,
  reason: "returned" | "left" | "lost" | "expired",
  now: Date,
) {
  await tx
    .update(cardAssignments)
    .set({ endedAt: now, endReason: reason })
    .where(and(eq(cardAssignments.cardId, cardId), isNull(cardAssignments.endedAt)));
}

/** Montant en centimes strictement positif et raisonnable (≤ 1 000 €). */
export function assertAmount(amountCents: number, max = 1_000_00) {
  if (!Number.isInteger(amountCents) || amountCents <= 0 || amountCents > max) {
    throw new DomainError("INVALID_AMOUNT", { amountCents });
  }
}
