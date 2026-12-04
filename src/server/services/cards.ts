import "server-only";
import { eq } from "drizzle-orm";
import { z } from "zod";
import type { Tx } from "@/db";
import { cards, members, transactions } from "@/db/schema";
import { BLOCK_REASONS, BALANCE_DESTINATIONS, CLOSE_MOTIVES } from "@/lib/domain";
import { memberRefSchema } from "@/lib/member";
import { isNormalizedUid } from "@/lib/uid";
import { CardNotActive, DomainError, DuplicateNumber, DuplicateUid, isUniqueViolation } from "@/server/errors";
import { closeAssignment, lockCard, openAssignment, resolveMember } from "./cards-common";
import { rotatePublicToken } from "./card-link";
import { type OperationContext, runOperation } from "./operation";
import { getSettings } from "./settings";

const engravingTextSchema = z
  .string()
  .trim()
  .max(20, "20 caractères maximum")
  .optional()
  .transform((v) => v || undefined);

const cardOptionsSchema = z.object({
  member: memberRefSchema,
  engraved: z.boolean().default(false),
  engravingText: engravingTextSchema,
  initialTopupCents: z.number().int().min(0).max(1_000_00).default(0),
  activityId: z.string().uuid().optional(),
});

const sellCardSchema = cardOptionsSchema.extend({
  uid: z.string().refine(isNormalizedUid, "UID invalide"),
  number: z.number().int().positive().max(999_999),
});

export type SellCardInput = z.input<typeof sellCardSchema>;

export interface CardSaleResult extends Record<string, unknown> {
  cardId: string;
  number: number;
  memberId: string;
  balanceCents: number;
  /** Total encaissé en espèces : carte + gravure + recharge initiale. */
  totalCashCents: number;
  cardPriceCents: number;
  engravingPriceCents: number;
  initialTopupCents: number;
}

/** Lignes du journal d'une vente de carte (card_sale, engraving?, topup?) — même group_id. */
async function insertCardSaleLines(
  tx: Tx,
  args: {
    cardId: string;
    engraved: boolean;
    initialTopupCents: number;
    userId: string | null;
    groupId: string;
    activityId?: string;
    now: Date;
    /** Carte physique neuve (coût d'achat compté) ; false pour la revente d'une carte en stock, déjà achetée. */
    newCard: boolean;
  },
) {
  const s = await getSettings(tx);
  const base = {
    cardId: args.cardId,
    userId: args.userId,
    groupId: args.groupId,
    activityId: args.activityId,
    createdAt: args.now,
  };
  const rows: (typeof transactions.$inferInsert)[] = [
    {
      ...base,
      type: "card_sale",
      amountCents: s.card_price_cents,
      // Snapshot du coût d'achat (marge cartes) : changer le paramètre ne réécrit pas les ventes passées.
      costCents: args.newCard ? s.card_cost_cents : 0,
      paymentMethod: "cash",
    },
  ];
  if (args.engraved)
    rows.push({ ...base, type: "engraving", amountCents: s.engraving_price_cents, paymentMethod: "cash" });
  if (args.initialTopupCents > 0) {
    rows.push({
      ...base,
      type: "topup",
      amountCents: args.initialTopupCents,
      balanceAfterCents: args.initialTopupCents,
      paymentMethod: "cash",
      note: "Recharge initiale",
    });
  }
  await tx.insert(transactions).values(rows);
  const engravingPriceCents = args.engraved ? s.engraving_price_cents : 0;
  return {
    cardPriceCents: s.card_price_cents,
    engravingPriceCents,
    totalCashCents: s.card_price_cents + engravingPriceCents + args.initialTopupCents,
  };
}

/** Cœur de la vente d'une nouvelle carte (réutilisé par le remplacement d'une carte perdue). */
export async function sellCardTx(
  tx: Tx,
  input: SellCardInput,
  ctx: OperationContext,
  groupId: string,
): Promise<CardSaleResult> {
  const data = sellCardSchema.parse(input);
  const now = new Date();

  const [byUid] = await tx.select({ id: cards.id, status: cards.status }).from(cards).where(eq(cards.uid, data.uid));
  if (byUid) throw new DuplicateUid({ uid: data.uid, cardId: byUid.id, status: byUid.status });
  const [byNumber] = await tx.select({ id: cards.id }).from(cards).where(eq(cards.number, data.number));
  if (byNumber) throw new DuplicateNumber({ number: data.number });

  const memberId = await resolveMember(tx, data.member);
  let cardId: string;
  try {
    // Savepoint : une violation d'unicité concurrente ne doit pas empoisonner la transaction englobante.
    const [card] = await tx.transaction(async (sp) =>
      sp
        .insert(cards)
        .values({
          uid: data.uid,
          number: data.number,
          status: "active",
          engraved: data.engraved,
          engravingText: data.engraved ? data.engravingText : null,
          memberId,
          balanceCents: data.initialTopupCents,
          lastUsedAt: now,
          createdAt: now,
        })
        .returning({ id: cards.id }),
    );
    cardId = card.id;
  } catch (err) {
    if (isUniqueViolation(err, "cards_uid_unique")) throw new DuplicateUid({ uid: data.uid });
    if (isUniqueViolation(err, "cards_number_unique")) throw new DuplicateNumber({ number: data.number });
    throw err;
  }
  await openAssignment(tx, cardId, memberId, now);
  const totals = await insertCardSaleLines(tx, {
    cardId,
    newCard: true,
    engraved: data.engraved,
    initialTopupCents: data.initialTopupCents,
    userId: ctx.userId,
    groupId,
    activityId: data.activityId,
    now,
  });
  return {
    cardId,
    number: data.number,
    memberId,
    balanceCents: data.initialTopupCents,
    initialTopupCents: data.initialTopupCents,
    ...totals,
  };
}

/** Vente d'une nouvelle carte (3 € / 5 € gravée + recharge initiale) : toutes les lignes en une transaction SQL. */
export async function sellCard(input: SellCardInput, ctx: OperationContext) {
  return runOperation<CardSaleResult>("card_sale", ctx, (tx, groupId) => sellCardTx(tx, input, ctx, groupId));
}

const reassignSchema = cardOptionsSchema.extend({ cardId: z.string().uuid() });

/** Revente d'une carte en stock (`in_stock` → `active`), avec un nouveau détenteur. */
export async function reassignCard(input: z.input<typeof reassignSchema>, ctx: OperationContext) {
  const data = reassignSchema.parse(input);
  return runOperation<CardSaleResult>("card_reassign", ctx, async (tx, groupId) => {
    const now = new Date();
    const card = await lockCard(tx, data.cardId);
    if (card.status !== "in_stock") throw new DomainError("CARD_NOT_IN_STOCK", { status: card.status });
    const memberId = await resolveMember(tx, data.member);
    await tx
      .update(cards)
      .set({
        status: "active",
        memberId,
        engraved: data.engraved,
        engravingText: data.engraved ? data.engravingText : null,
        balanceCents: card.balanceCents + data.initialTopupCents,
        lastUsedAt: now,
        closedAt: null,
        blockedAt: null,
        blockedBy: null,
        blockReason: null,
        blockNote: null,
      })
      .where(eq(cards.id, card.id));
    await openAssignment(tx, card.id, memberId, now);
    const totals = await insertCardSaleLines(tx, {
      cardId: card.id,
      newCard: false,
      engraved: data.engraved,
      initialTopupCents: data.initialTopupCents,
      userId: ctx.userId,
      groupId,
      activityId: data.activityId,
      now,
    });
    return {
      cardId: card.id,
      number: card.number,
      memberId,
      balanceCents: card.balanceCents + data.initialTopupCents,
      initialTopupCents: data.initialTopupCents,
      ...totals,
    };
  });
}

const blockSchema = z.object({
  cardId: z.string().uuid(),
  reason: z.enum(BLOCK_REASONS),
  note: z
    .string()
    .trim()
    .max(200)
    .optional()
    .transform((v) => v || undefined),
});

export interface BlockResult extends Record<string, unknown> {
  cardId: string;
  balanceCents: number;
  blockedAt: string;
}

/** Blocage (perdue / volée / autre) : plus aucune opération, le solde est conservé pour un transfert. */
export async function blockCard(input: z.input<typeof blockSchema>, ctx: OperationContext) {
  const data = blockSchema.parse(input);
  return runOperation<BlockResult>("block", ctx, async (tx) => {
    const now = new Date();
    const card = await lockCard(tx, data.cardId);
    if (card.status !== "active") throw new CardNotActive({ status: card.status });
    await tx
      .update(cards)
      .set({
        status: "blocked",
        blockedAt: now,
        blockedBy: ctx.userId,
        blockReason: data.reason,
        blockNote: data.note ?? null,
      })
      .where(eq(cards.id, card.id));
    return { cardId: card.id, balanceCents: card.balanceCents, blockedAt: now.toISOString() };
  });
}

const closeSchema = z.object({
  cardId: z.string().uuid(),
  motive: z.enum(CLOSE_MOTIVES),
  balanceDestination: z.enum(BALANCE_DESTINATIONS),
});

export interface CloseResult extends Record<string, unknown> {
  cardId: string;
  newStatus: "in_stock" | "returned";
  returnRefundCents: number;
  balanceRefundedCents: number;
  balanceToUnitCents: number;
  /** Total à rendre en espèces au détenteur. */
  cashToReturnCents: number;
}

/**
 * Restitution / départ :
 * - carte rendue → reprise de la carte (`card_return_refund`, 1 € par défaut, hors solde) ;
 * - solde → remboursé (`balance_refund`) ou reversé à l'unité (`balance_to_unit`) ;
 * - carte non gravée → `in_stock` (réattribuable), gravée → `returned` (archivée) ;
 * - départ → membre inactif (`left_at`).
 */
export async function closeCard(input: z.input<typeof closeSchema>, ctx: OperationContext) {
  const data = closeSchema.parse(input);
  return runOperation<CloseResult>("close", ctx, async (tx, groupId) => {
    const now = new Date();
    const card = await lockCard(tx, data.cardId);
    if (card.status !== "active" && card.status !== "blocked") throw new CardNotActive({ status: card.status });
    const s = await getSettings(tx);
    const base = { cardId: card.id, userId: ctx.userId, groupId, createdAt: now };
    const rows: (typeof transactions.$inferInsert)[] = [];

    // Caution rendue seulement pour une carte non gravée qui revient en stock : une carte gravée est personnelle,
    // elle ne peut pas être reprise (seul son solde peut être remboursé).
    const returnRefundCents = data.motive === "returned" && !card.engraved ? s.return_refund_cents : 0;
    if (returnRefundCents > 0) {
      rows.push({ ...base, type: "card_return_refund", amountCents: -returnRefundCents, paymentMethod: "cash" });
    }
    const balance = card.balanceCents;
    const refund = data.balanceDestination === "refund";
    if (balance > 0) {
      rows.push({
        ...base,
        type: refund ? "balance_refund" : "balance_to_unit",
        amountCents: -balance,
        balanceAfterCents: 0,
        paymentMethod: refund ? "cash" : undefined,
      });
    }
    if (rows.length) await tx.insert(transactions).values(rows);

    const newStatus = card.engraved ? "returned" : "in_stock";
    await tx
      .update(cards)
      .set({
        status: newStatus,
        balanceCents: 0,
        memberId: null,
        closedAt: now,
        lastUsedAt: balance > 0 ? now : card.lastUsedAt,
      })
      .where(eq(cards.id, card.id));
    await closeAssignment(tx, card.id, data.motive, now);
    // Carte remise en stock : nouveau lien public, l'ancien (celui de la famille) ne mène plus à rien.
    if (newStatus === "in_stock") await rotatePublicToken(tx, card.id);
    if (data.motive === "left" && card.memberId) {
      await tx.update(members).set({ active: false, leftAt: now }).where(eq(members.id, card.memberId));
    }
    const balanceRefundedCents = refund ? balance : 0;
    return {
      cardId: card.id,
      newStatus,
      returnRefundCents,
      balanceRefundedCents,
      balanceToUnitCents: refund ? 0 : balance,
      cashToReturnCents: returnRefundCents + balanceRefundedCents,
    };
  });
}
