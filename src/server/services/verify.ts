import "server-only";
import { sql } from "drizzle-orm";
import { db, type Database } from "@/db";

export interface BalanceDiscrepancy {
  cardId: string;
  number: number;
  cachedCents: number;
  journalCents: number;
  diffCents: number;
}

/**
 * Recalcule le solde de chaque carte depuis le journal (somme des types qui affectent le solde)
 * et liste les écarts avec le cache `cards.balance_cents`.
 */
export async function verifyBalances(
  database: Database = db,
): Promise<{ checked: number; discrepancies: BalanceDiscrepancy[] }> {
  const rows = await database.execute<{ id: string; number: number; cached: number; journal: number }>(sql`
    SELECT c.id, c.number, c.balance_cents AS cached,
           COALESCE(SUM(t.amount_cents) FILTER (WHERE t.type IN (
             'topup','sale','manual_debit','transfer_out','transfer_in',
             'balance_refund','balance_to_unit','expiry_to_unit','adjustment'
           )), 0)::int AS journal
    FROM cards c
    LEFT JOIN transactions t ON t.card_id = c.id
    GROUP BY c.id
    ORDER BY c.number`);
  const discrepancies = rows
    .filter((r) => Number(r.cached) !== Number(r.journal))
    .map((r) => ({
      cardId: r.id,
      number: Number(r.number),
      cachedCents: Number(r.cached),
      journalCents: Number(r.journal),
      diffCents: Number(r.cached) - Number(r.journal),
    }));
  return { checked: rows.length, discrepancies };
}
