"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { adminAction } from "@/server/action-result";
import { getCurrentActivity } from "@/server/current-activity";
import { manualDebit, topup } from "@/server/services/balance";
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
