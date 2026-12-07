import "server-only";
import { and, desc, eq, ilike, inArray, or, type SQL, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/db";
import { activities, cards, members, stockMovements, transactionItems, transactions, users } from "@/db/schema";
import { parseCardNumber } from "@/lib/card-number";
import { decodeCursor, encodeCursor, type HistoryFilters, periodRange } from "@/lib/history";
import { typesForCategory } from "@/lib/transaction-display";

const related = alias(cards, "related");

/** Conditions SQL communes (historique, compteur de suspectes, export CSV). */
export function historyWhere(f: HistoryFilters, now: Date = new Date()): SQL | undefined {
  const conds: SQL[] = [];
  const { from, to } = periodRange(f.period, now);
  if (from) conds.push(sql`${transactions.createdAt} >= ${from.toISOString()}::timestamptz`);
  if (to) conds.push(sql`${transactions.createdAt} < ${to.toISOString()}::timestamptz`);
  if (f.activity) conds.push(eq(transactions.activityId, f.activity));
  if (f.type) conds.push(inArray(transactions.type, typesForCategory(f.type)));
  if (f.card) conds.push(eq(transactions.cardId, f.card));
  if (f.suspect) conds.push(eq(transactions.suspicious, true));
  if (f.q) {
    const n = parseCardNumber(f.q);
    const like = `%${f.q.replace(/[%_\\]/g, (c) => `\\${c}`)}%`;
    const text = or(
      ilike(members.firstName, like),
      ilike(members.lastName, like),
      ilike(members.totem, like),
      ilike(transactions.note, like),
      sql`exists (select 1 from transaction_items ti where ti.transaction_id = "transactions"."id" and ti.product_name ilike ${like})`,
    );
    conds.push(n !== null ? (or(eq(cards.number, n), text) as SQL) : (text as SQL));
  }
  return conds.length ? and(...conds) : undefined;
}

const baseSelect = {
  id: transactions.id,
  cardId: transactions.cardId,
  cardNumber: cards.number,
  firstName: members.firstName,
  lastName: members.lastName,
  totem: members.totem,
  type: transactions.type,
  amountCents: transactions.amountCents,
  balanceAfterCents: transactions.balanceAfterCents,
  createdAt: transactions.createdAt,
  paymentMethod: transactions.paymentMethod,
  note: transactions.note,
  suspicious: transactions.suspicious,
  activityName: activities.name,
  username: users.username,
  relatedCardNumber: related.number,
};

function baseQuery(where: SQL | undefined) {
  return db
    .select(baseSelect)
    .from(transactions)
    .innerJoin(cards, eq(cards.id, transactions.cardId))
    .leftJoin(members, eq(members.id, cards.memberId))
    .leftJoin(activities, eq(activities.id, transactions.activityId))
    .leftJoin(users, eq(users.id, transactions.userId))
    .leftJoin(related, eq(related.id, transactions.relatedCardId))
    .where(where)
    .orderBy(desc(transactions.createdAt), desc(transactions.id));
}

async function withItems<T extends { id: string; type: string }>(rows: T[]) {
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

/** Page d'historique (ordre décroissant, curseur `createdAt|id`). */
export async function listHistory(f: HistoryFilters, opts: { limit?: number; now?: Date } = {}) {
  const limit = opts.limit ?? 50;
  const cursor = decodeCursor(f.cursor);
  const where = historyWhere(f, opts.now);
  const cursorCond = cursor
    ? sql`(${transactions.createdAt}, ${transactions.id}) < (${cursor.createdAt.toISOString()}::timestamptz, ${cursor.id}::uuid)`
    : undefined;
  const rows = await baseQuery(cursorCond ? and(where, cursorCond) : where).limit(limit + 1);
  const page = rows.slice(0, limit);
  const last = page.at(-1);
  return {
    rows: await withItems(page),
    nextCursor: rows.length > limit && last ? encodeCursor(last.createdAt, last.id) : null,
  };
}

export type HistoryRow = Awaited<ReturnType<typeof listHistory>>["rows"][number];

/**
 * Export CSV (plan 29) : toutes les lignes filtrées, par lots, avec le détail des produits vendus
 * (prix unitaire snapshot, stock restant après la vente si le produit était suivi).
 */
export async function* iterateHistoryExport(f: HistoryFilters, batch = 500, now: Date = new Date()) {
  let cursor: string | undefined;
  for (;;) {
    const page = await listHistory({ ...f, cursor }, { limit: batch, now });
    const saleIds = page.rows.filter((r) => r.type === "sale").map((r) => r.id);
    const items = saleIds.length
      ? await db
          .select({
            transactionId: transactionItems.transactionId,
            productName: transactionItems.productName,
            quantity: transactionItems.quantity,
            unitPriceCents: transactionItems.unitPriceCents,
            stockAfter: stockMovements.quantityAfter,
          })
          .from(transactionItems)
          .leftJoin(
            stockMovements,
            and(
              eq(stockMovements.transactionId, transactionItems.transactionId),
              eq(stockMovements.productId, transactionItems.productId),
              eq(stockMovements.reason, "sale"),
            ),
          )
          .where(inArray(transactionItems.transactionId, saleIds))
          .orderBy(transactionItems.transactionId, transactionItems.productName)
      : [];
    for (const r of page.rows) yield { ...r, items: items.filter((i) => i.transactionId === r.id) };
    if (!page.nextCursor) return;
    cursor = page.nextCursor;
  }
}

/** Transactions suspectes de la période filtrée : nombre + premier exemple pour le bandeau d'alerte. */
export async function suspiciousSummary(f: HistoryFilters, now: Date = new Date()) {
  const where = historyWhere({ ...f, suspect: true, type: undefined, cursor: undefined }, now);
  const rows = await baseQuery(where).limit(1);
  const [{ count }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(transactions)
    .innerJoin(cards, eq(cards.id, transactions.cardId))
    .leftJoin(members, eq(members.id, cards.memberId))
    .where(where);
  const first = rows[0];
  if (!count || !first?.cardId) return null;
  const cardId = first.cardId;
  // Écart avec la vente précédente de la même carte (« débitée deux fois en 4 secondes »).
  const [prev] = await db
    .select({ createdAt: transactions.createdAt, amountCents: transactions.amountCents })
    .from(transactions)
    .where(
      and(
        eq(transactions.cardId, cardId),
        eq(transactions.type, "sale"),
        sql`${transactions.createdAt} < ${first.createdAt.toISOString()}::timestamptz`,
      ),
    )
    .orderBy(desc(transactions.createdAt))
    .limit(1);
  return {
    count: Number(count),
    cardId,
    cardNumber: first.cardNumber,
    seconds: prev ? Math.max(1, Math.round((first.createdAt.getTime() - prev.createdAt.getTime()) / 1000)) : null,
    sameAmount: prev ? prev.amountCents === first.amountCents : false,
  };
}
