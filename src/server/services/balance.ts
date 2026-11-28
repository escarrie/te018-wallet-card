import "server-only";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { cards, transactions } from "@/db/schema";
import { PAYMENT_METHODS } from "@/lib/domain";
import { DomainError } from "@/server/errors";
import { assertAmount, creditCard, debitCard, lockCard } from "./cards-common";
import { type OperationContext, runOperation } from "./operation";

const noteSchema = z
  .string()
  .trim()
  .max(200)
  .optional()
  .transform((v) => v || undefined);

const topupSchema = z.object({
  cardId: z.string().uuid(),
  amountCents: z.number().int(),
  method: z.enum(PAYMENT_METHODS).default("cash"),
  note: noteSchema,
  activityId: z.string().uuid().optional(),
});

export interface BalanceResult extends Record<string, unknown> {
  cardId: string;
  transactionId: string;
  amountCents: number;
  balanceCents: number;
}

/** Recharge (espèces remises à un animateur). */
export async function topup(input: z.input<typeof topupSchema>, ctx: OperationContext) {
  const data = topupSchema.parse(input);
  assertAmount(data.amountCents);
  return runOperation<BalanceResult>("topup", ctx, async (tx, groupId) => {
    const now = new Date();
    const balanceCents = await creditCard(tx, data.cardId, data.amountCents, now);
    const [t] = await tx
      .insert(transactions)
      .values({
        cardId: data.cardId,
        type: "topup",
        amountCents: data.amountCents,
        balanceAfterCents: balanceCents,
        userId: ctx.userId,
        paymentMethod: data.method,
        note: data.note,
        activityId: data.activityId,
        groupId,
        createdAt: now,
      })
      .returning({ id: transactions.id });
    return { cardId: data.cardId, transactionId: t.id, amountCents: data.amountCents, balanceCents };
  });
}

const debitSchema = z.object({
  cardId: z.string().uuid(),
  amountCents: z.number().int(),
  note: noteSchema,
  activityId: z.string().uuid().optional(),
});

/** Débit manuel (entrée piscine, cotisation…) : le solde ne peut jamais devenir négatif. */
export async function manualDebit(input: z.input<typeof debitSchema>, ctx: OperationContext) {
  const data = debitSchema.parse(input);
  assertAmount(data.amountCents);
  return runOperation<BalanceResult>("manual_debit", ctx, async (tx, groupId) => {
    const now = new Date();
    const balanceCents = await debitCard(tx, data.cardId, data.amountCents, now);
    const [t] = await tx
      .insert(transactions)
      .values({
        cardId: data.cardId,
        type: "manual_debit",
        amountCents: -data.amountCents,
        balanceAfterCents: balanceCents,
        userId: ctx.userId,
        note: data.note,
        activityId: data.activityId,
        groupId,
        createdAt: now,
      })
      .returning({ id: transactions.id });
    return { cardId: data.cardId, transactionId: t.id, amountCents: -data.amountCents, balanceCents };
  });
}

const adjustSchema = z.object({
  cardId: z.string().uuid(),
  /** Montant signé : + crédite, − débite. */
  amountCents: z.number().int(),
  note: z.string().trim().min(3, "Un motif est obligatoire pour un ajustement").max(200),
});

/** Ajustement (correction d'erreur) : seule façon de corriger le journal, qui est en ajout seul. */
export async function adjustBalance(input: z.input<typeof adjustSchema>, ctx: OperationContext) {
  const data = adjustSchema.parse(input);
  if (data.amountCents === 0) throw new DomainError("INVALID_AMOUNT");
  assertAmount(Math.abs(data.amountCents));
  return runOperation<BalanceResult>("adjustment", ctx, async (tx, groupId) => {
    const now = new Date();
    const card = await lockCard(tx, data.cardId);
    const balanceCents = card.balanceCents + data.amountCents;
    if (balanceCents < 0) {
      throw new DomainError("INSUFFICIENT_BALANCE", {
        balanceCents: card.balanceCents,
        requiredCents: -data.amountCents,
      });
    }
    await tx.update(cards).set({ balanceCents }).where(eq(cards.id, card.id));
    const [t] = await tx
      .insert(transactions)
      .values({
        cardId: card.id,
        type: "adjustment",
        amountCents: data.amountCents,
        balanceAfterCents: balanceCents,
        userId: ctx.userId,
        note: data.note,
        groupId,
        createdAt: now,
      })
      .returning({ id: transactions.id });
    return { cardId: card.id, transactionId: t.id, amountCents: data.amountCents, balanceCents };
  });
}
