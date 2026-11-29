"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { adminAction } from "@/server/action-result";
import { getCurrentActivity } from "@/server/current-activity";
import { manualDebit, topup } from "@/server/services/balance";
import { blockCard, closeCard } from "@/server/services/cards";
import { replaceLostCard } from "@/server/services/replace";
import { sell } from "@/server/services/sale";

const opId = z.string().uuid();

/**
 * Recharge (espèces) ou débit manuel. `opId` est généré par le client à l'ouverture de l'écran :
 * un double envoi renvoie le même résultat sans doublon (idempotence).
 */
export async function balanceAction(input: {
  cardId: string;
  mode: "credit" | "debit";
  amountCents: number;
  note?: string;
  opId: string;
}) {
  return adminAction(async (userId) => {
    const ctx = { opId: opId.parse(input.opId), userId };
    const activity = await getCurrentActivity();
    const res =
      input.mode === "credit"
        ? await topup(
            { cardId: input.cardId, amountCents: input.amountCents, note: input.note, activityId: activity?.id },
            ctx,
          )
        : await manualDebit(
            { cardId: input.cardId, amountCents: input.amountCents, note: input.note, activityId: activity?.id },
            ctx,
          );
    revalidatePath(`/cards/${input.cardId}`);
    return { balanceCents: res.balanceCents, amountCents: res.amountCents };
  });
}

/** Vente de produits pour l'activité courante de l'appareil (prix recalculés côté serveur). */
export async function sellAction(input: {
  cardId: string;
  items: { productId: string; quantity: number }[];
  opId: string;
}) {
  return adminAction(async (userId) => {
    const activity = await getCurrentActivity();
    const res = await sell(
      { cardId: input.cardId, items: input.items, activityId: activity?.id },
      { opId: opId.parse(input.opId), userId },
    );
    revalidatePath(`/cards/${input.cardId}`);
    return {
      totalCents: res.totalCents,
      balanceCents: res.balanceCents,
      items: res.items.map((i) => ({ name: i.name, quantity: i.quantity })),
    };
  });
}

/** Blocage d'une carte (perdue / volée / autre). */
export async function blockCardAction(input: {
  cardId: string;
  reason: "lost" | "stolen" | "other";
  note?: string;
  opId: string;
}) {
  return adminAction(async (userId) => {
    const res = await blockCard(
      { cardId: input.cardId, reason: input.reason, note: input.note },
      { opId: opId.parse(input.opId), userId },
    );
    revalidatePath(`/cards/${input.cardId}`);
    return { balanceCents: res.balanceCents };
  });
}

/** Restitution / départ : renvoie le montant à rendre en espèces. */
export async function closeCardAction(input: {
  cardId: string;
  motive: "returned" | "left";
  balanceDestination: "refund" | "unit";
  opId: string;
}) {
  return adminAction(async (userId) => {
    const res = await closeCard(
      { cardId: input.cardId, motive: input.motive, balanceDestination: input.balanceDestination },
      { opId: opId.parse(input.opId), userId },
    );
    revalidatePath(`/cards/${input.cardId}`);
    return { newStatus: res.newStatus, cashToReturnCents: res.cashToReturnCents };
  });
}

/** Remplacement d'une carte perdue : vente + transfert gratuit en une transaction. */
export async function replaceCardAction(input: {
  oldCardId: string;
  uid: string;
  number: number;
  engraved: boolean;
  engravingText?: string;
  opId: string;
}) {
  return adminAction(async (userId) => {
    const activity = await getCurrentActivity();
    const res = await replaceLostCard({ ...input, activityId: activity?.id }, { opId: opId.parse(input.opId), userId });
    revalidatePath(`/cards/${input.oldCardId}`);
    return res;
  });
}
