import "server-only";
import { asc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import type { Tx } from "@/db";
import { cards, transactions } from "@/db/schema";
import { DomainError, InsufficientBalance } from "@/server/errors";
import { assertAmount } from "./cards-common";
import { type OperationContext, runOperation } from "./operation";

const transferSchema = z.object({
  fromCardId: z.string().uuid(),
  toCardId: z.string().uuid(),
  /** Montant en centimes, ou "all" pour tout le solde. */
  amount: z.union([z.number().int(), z.literal("all")]),
  note: z
    .string()
    .trim()
    .max(200)
    .optional()
    .transform((v) => v || undefined),
});

export type TransferInput = z.input<typeof transferSchema>;

export interface TransferResult extends Record<string, unknown> {
  fromCardId: string;
  toCardId: string;
  amountCents: number;
  fromBalanceCents: number;
  toBalanceCents: number;
}

/**
 * Cœur du transfert (gratuit) : verrouille les deux cartes `FOR UPDATE` DANS L'ORDRE DE LEUR ID
 * (pas de deadlock sur des transferts croisés). Source active ou bloquée, destination active.
 */
export async function transferTx(
  tx: Tx,
  input: TransferInput,
  ctx: OperationContext,
  groupId: string,
): Promise<TransferResult> {
  const data = transferSchema.parse(input);
  if (data.fromCardId === data.toCardId) throw new DomainError("SAME_CARD");
  const now = new Date();

  const locked = await tx
    .select()
    .from(cards)
    .where(inArray(cards.id, [data.fromCardId, data.toCardId]))
    .orderBy(asc(cards.id))
    .for("update");
  const from = locked.find((c) => c.id === data.fromCardId);
  const to = locked.find((c) => c.id === data.toCardId);
  if (!from || !to) throw new DomainError("CARD_NOT_FOUND");
  if (from.status !== "active" && from.status !== "blocked")
    throw new DomainError("TRANSFER_SOURCE_INVALID", { status: from.status });
  if (to.status !== "active") throw new DomainError("TRANSFER_DESTINATION_INVALID", { status: to.status });

  const amountCents = data.amount === "all" ? from.balanceCents : data.amount;
  assertAmount(amountCents, 10_000_00);
  if (amountCents > from.balanceCents) {
    throw new InsufficientBalance({ balanceCents: from.balanceCents, requiredCents: amountCents });
  }
  const fromBalanceCents = from.balanceCents - amountCents;
  const toBalanceCents = to.balanceCents + amountCents;
  await tx.update(cards).set({ balanceCents: fromBalanceCents, lastUsedAt: now }).where(eq(cards.id, from.id));
  await tx.update(cards).set({ balanceCents: toBalanceCents, lastUsedAt: now }).where(eq(cards.id, to.id));
  await tx.insert(transactions).values([
    {
      cardId: from.id,
      type: "transfer_out",
      amountCents: -amountCents,
      balanceAfterCents: fromBalanceCents,
      relatedCardId: to.id,
      userId: ctx.userId,
      note: data.note,
      groupId,
      createdAt: now,
    },
    {
      cardId: to.id,
      type: "transfer_in",
      amountCents,
      balanceAfterCents: toBalanceCents,
      relatedCardId: from.id,
      userId: ctx.userId,
      note: data.note,
      groupId,
      createdAt: now,
    },
  ]);
  return { fromCardId: from.id, toCardId: to.id, amountCents, fromBalanceCents, toBalanceCents };
}

/** Transfert de solde entre deux cartes (gratuit). */
export async function transfer(input: TransferInput, ctx: OperationContext) {
  return runOperation<TransferResult>("transfer", ctx, (tx, groupId) => transferTx(tx, input, ctx, groupId));
}
