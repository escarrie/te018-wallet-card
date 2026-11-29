import "server-only";
import { z } from "zod";
import { isNormalizedUid } from "@/lib/uid";
import { DomainError } from "@/server/errors";
import { type CardSaleResult, sellCardTx } from "./cards";
import { closeAssignment, lockCard } from "./cards-common";
import { type OperationContext, runOperation } from "./operation";
import { transferTx } from "./transfer";

const replaceSchema = z.object({
  oldCardId: z.string().uuid(),
  uid: z.string().refine(isNormalizedUid, "UID invalide"),
  number: z.number().int().positive().max(999_999),
  engraved: z.boolean().default(false),
  engravingText: z.string().trim().max(20).optional(),
  activityId: z.string().uuid().optional(),
});

export type ReplaceInput = z.input<typeof replaceSchema>;

export interface ReplaceResult extends Record<string, unknown> {
  oldCardId: string;
  newCardId: string;
  newNumber: number;
  transferredCents: number;
  balanceCents: number;
  /** Encaissé : prix de la nouvelle carte (+ gravure) uniquement, le transfert est gratuit. */
  totalCashCents: number;
}

/**
 * Remplacement d'une carte perdue, en UNE transaction SQL :
 * vente d'une nouvelle carte au même détenteur (prix normal) + transfert gratuit de tout le solde ;
 * l'ancienne carte reste `blocked`, solde 0, attribution clôturée (`lost`).
 */
export async function replaceLostCard(input: ReplaceInput, ctx: OperationContext) {
  const data = replaceSchema.parse(input);
  return runOperation<ReplaceResult>("replace", ctx, async (tx, groupId) => {
    const old = await lockCard(tx, data.oldCardId);
    if (old.status !== "blocked") throw new DomainError("TRANSFER_SOURCE_INVALID", { status: old.status });
    if (!old.memberId) throw new DomainError("MEMBER_NOT_FOUND");
    const sale: CardSaleResult = await sellCardTx(
      tx,
      {
        uid: data.uid,
        number: data.number,
        member: { id: old.memberId },
        engraved: data.engraved,
        engravingText: data.engravingText,
        initialTopupCents: 0,
        activityId: data.activityId,
      },
      ctx,
      groupId,
    );
    let transferred = 0;
    let balance = 0;
    if (old.balanceCents > 0) {
      const t = await transferTx(
        tx,
        { fromCardId: old.id, toCardId: sale.cardId, amount: "all", note: "Remplacement d'une carte perdue" },
        ctx,
        groupId,
      );
      transferred = t.amountCents;
      balance = t.toBalanceCents;
    }
    await closeAssignment(tx, old.id, "lost", new Date());
    return {
      oldCardId: old.id,
      newCardId: sale.cardId,
      newNumber: sale.number,
      transferredCents: transferred,
      balanceCents: balance,
      totalCashCents: sale.totalCashCents,
    };
  });
}
