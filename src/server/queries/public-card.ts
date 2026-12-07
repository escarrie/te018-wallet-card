import "server-only";
import { and, desc, eq, gte, inArray } from "drizzle-orm";
import { db } from "@/db";
import { activities, cardAssignments, cards, transactions } from "@/db/schema";
import { isCardToken } from "@/lib/card-link";
import { type TransactionType, TRANSACTION_TYPES, affectsBalance } from "@/lib/domain";
import { computeExpiry } from "@/lib/expiry";
import { getSettings } from "@/server/services/settings";

const BALANCE_TYPES = TRANSACTION_TYPES.filter(affectsBalance) as TransactionType[];
export const PUBLIC_OPERATIONS_LIMIT = 20;

/**
 * Vue publique d'une carte (page `/s/<jeton>`, sans compte) : numéro, statut, solde, péremption et opérations
 * depuis la dernière attribution. Jamais de nom, de contact, d'UID ni de note. Jeton inconnu ou carte en stock → null.
 */
export async function getPublicCardView(token: string, now = new Date()) {
  if (!isCardToken(token)) return null;
  const [card] = await db
    .select({
      id: cards.id,
      number: cards.number,
      status: cards.status,
      balanceCents: cards.balanceCents,
      createdAt: cards.createdAt,
    })
    .from(cards)
    .where(eq(cards.publicToken, token));
  if (!card || card.status === "in_stock") return null;

  // Les opérations d'un détenteur précédent ne sont jamais montrées.
  const [assignment] = await db
    .select({ assignedAt: cardAssignments.assignedAt })
    .from(cardAssignments)
    .where(eq(cardAssignments.cardId, card.id))
    .orderBy(desc(cardAssignments.assignedAt))
    .limit(1);
  const since = assignment?.assignedAt ?? card.createdAt;

  const operations = await db
    .select({
      id: transactions.id,
      type: transactions.type,
      amountCents: transactions.amountCents,
      createdAt: transactions.createdAt,
      activity: activities.name,
    })
    .from(transactions)
    .leftJoin(activities, eq(activities.id, transactions.activityId))
    .where(
      and(
        eq(transactions.cardId, card.id),
        inArray(transactions.type, BALANCE_TYPES),
        gte(transactions.createdAt, since),
      ),
    )
    .orderBy(desc(transactions.createdAt), desc(transactions.id))
    .limit(PUBLIC_OPERATIONS_LIMIT);

  let expiresAt: Date | null = null;
  if (card.status === "active") {
    const [last] = await db
      .select({ at: transactions.createdAt })
      .from(transactions)
      .where(eq(transactions.cardId, card.id))
      .orderBy(desc(transactions.createdAt))
      .limit(1);
    expiresAt = computeExpiry(last?.at ?? card.createdAt, await getSettings(), now).expiresAt;
  }
  return {
    number: card.number,
    status: card.status,
    balanceCents: card.balanceCents,
    expiresAt,
    operations,
  };
}

export type PublicCardView = NonNullable<Awaited<ReturnType<typeof getPublicCardView>>>;

/**
 * Référence interne d'une carte à partir de son jeton public (plan 24) : **réservée aux animateurs connectés**
 * (l'appelant vérifie la session). Jeton inconnu ou carte en stock → null, comme la page neutre.
 */
export async function getCardRefByPublicToken(token: string) {
  if (!isCardToken(token)) return null;
  const [card] = await db
    .select({ id: cards.id, status: cards.status })
    .from(cards)
    .where(eq(cards.publicToken, token));
  if (!card || card.status === "in_stock") return null;
  return card;
}
