import "server-only";
import { desc, eq, inArray, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/db";
import { activities, cards, members, transactionItems, transactions, users } from "@/db/schema";
import { computeExpiry } from "@/lib/expiry";
import { getSettings } from "@/server/services/settings";

const related = alias(cards, "related");

/** Transactions d'une ou plusieurs cartes, avec ce qu'il faut pour les libellés. */
export async function listTransactions(opts: { cardId?: string; limit?: number; since?: Date } = {}) {
  const where = opts.cardId
    ? eq(transactions.cardId, opts.cardId)
    : opts.since
      ? sql`${transactions.createdAt} >= ${opts.since.toISOString()}::timestamptz`
      : undefined;
  const rows = await db
    .select({
      id: transactions.id,
      cardId: transactions.cardId,
      cardNumber: cards.number,
      type: transactions.type,
      amountCents: transactions.amountCents,
      createdAt: transactions.createdAt,
      paymentMethod: transactions.paymentMethod,
      note: transactions.note,
      suspicious: transactions.suspicious,
      activityName: activities.name,
      username: users.username,
      relatedCardNumber: related.number,
    })
    .from(transactions)
    .innerJoin(cards, eq(cards.id, transactions.cardId))
    .leftJoin(activities, eq(activities.id, transactions.activityId))
    .leftJoin(users, eq(users.id, transactions.userId))
    .leftJoin(related, eq(related.id, transactions.relatedCardId))
    .where(where)
    .orderBy(desc(transactions.createdAt), desc(transactions.id))
    .limit(opts.limit ?? 50);
  const saleIds = rows.filter((r) => r.type === "sale").map((r) => r.id);
  const items = saleIds.length
    ? await db
        .select({
          transactionId: transactionItems.transactionId,
          name: transactionItems.productName,
          quantity: transactionItems.quantity,
        })
        .from(transactionItems)
        .where(inArray(transactionItems.transactionId, saleIds))
    : [];
  return rows.map((r) => ({
    ...r,
    itemNames: items
      .filter((i) => i.transactionId === r.id)
      .map((i) => (i.quantity > 1 ? `${i.quantity}× ${i.name}` : i.name)),
  }));
}

export type TransactionListItem = Awaited<ReturnType<typeof listTransactions>>[number];

/** Fiche carte : carte, détenteur, échéance de péremption, 5 dernières transactions. */
export async function getCardDetail(id: string) {
  const [row] = await db
    .select({
      card: cards,
      member: members,
      lastTx: sql<Date | null>`(select max(t.created_at) from transactions t where t.card_id = "cards"."id")`,
    })
    .from(cards)
    .leftJoin(members, eq(members.id, cards.memberId))
    .where(eq(cards.id, id));
  if (!row) return null;
  const settings = await getSettings();
  const lastActivity = row.lastTx ? new Date(row.lastTx) : row.card.createdAt;
  const expiry = row.card.status === "active" ? computeExpiry(lastActivity, settings) : null;
  const recent = await listTransactions({ cardId: id, limit: 5 });
  const expiredTx =
    row.card.status === "expired"
      ? (await listTransactions({ cardId: id, limit: 50 })).find((t) => t.type === "expiry_to_unit")
      : undefined;
  return {
    ...row.card,
    member: row.member,
    lastActivity,
    expiry,
    expiredAt: row.card.status === "expired" ? (row.card.closedAt ?? null) : null,
    expiredAmountCents: expiredTx ? -expiredTx.amountCents : 0,
    expiryMonths: settings.expiry_months,
    recent,
  };
}

export type CardDetail = NonNullable<Awaited<ReturnType<typeof getCardDetail>>>;

/** Cartes récentes de la caisse (dernière utilisation). */
export async function recentCards(limit = 3) {
  return db
    .select({
      id: cards.id,
      number: cards.number,
      firstName: members.firstName,
      totem: members.totem,
      balanceCents: cards.balanceCents,
      status: cards.status,
    })
    .from(cards)
    .leftJoin(members, eq(members.id, cards.memberId))
    .where(sql`${cards.lastUsedAt} is not null`)
    .orderBy(desc(cards.lastUsedAt))
    .limit(limit);
}
