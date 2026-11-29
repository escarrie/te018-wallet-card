"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { env } from "@/env";
import { tryNormalizeUid } from "@/lib/uid";
import { adminAction } from "@/server/action-result";
import { requireAdmin } from "@/server/auth";
import { getCardHeader } from "@/server/queries/card-header";
import { findCardByNumber, findCardByUid } from "@/server/queries/cards";
import { transfer } from "@/server/services/transfer";

export type TransferCard = NonNullable<Awaited<ReturnType<typeof getCardHeader>>>;

/** Recherche d'une carte (scan ou numéro gravé) pour le transfert. */
export async function lookupCardAction(
  q: { rawUid: string; source: "webnfc" | "keyboard" } | { number: number },
): Promise<TransferCard | null> {
  await requireAdmin();
  let card;
  if ("number" in q) card = await findCardByNumber(z.number().int().positive().parse(q.number));
  else {
    const uid = tryNormalizeUid(
      z.string().max(80).parse(q.rawUid),
      q.source === "keyboard" ? env.READER_UID_FORMAT : "hex",
    );
    card = uid ? await findCardByUid(uid) : null;
  }
  return card ? getCardHeader(card.id) : null;
}

/** Transfert gratuit (montant en centimes ou « all »), verrous ordonnés côté service. */
export async function transferAction(input: {
  fromCardId: string;
  toCardId: string;
  amount: number | "all";
  opId: string;
}) {
  return adminAction(async (userId) => {
    const res = await transfer(
      { fromCardId: input.fromCardId, toCardId: input.toCardId, amount: input.amount },
      { opId: z.string().uuid().parse(input.opId), userId },
    );
    revalidatePath(`/cards/${input.fromCardId}`);
    revalidatePath(`/cards/${input.toCardId}`);
    return res;
  });
}
