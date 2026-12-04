import "server-only";
import { and, desc, eq, ilike, or, type SQL, sql } from "drizzle-orm";
import { db } from "@/db";
import { cards, members } from "@/db/schema";
import { type CardFilter, type CardListItem, type CardListParams, parseCardNumberQuery } from "@/lib/card-list";
import { addMonths } from "@/lib/dates";
import { lastActivitySql } from "@/server/services/expiry";
import { getSettings } from "@/server/services/settings";

export const CARD_LIST_LIMIT = 200;

function escapeLike(s: string) {
  return s.replace(/[\\%_]/g, (c) => `\\${c}`);
}

function searchCond(q: string): SQL | undefined {
  if (!q) return undefined;
  const like = `%${escapeLike(q)}%`;
  const text = or(
    ilike(members.firstName, like),
    ilike(members.lastName, like),
    ilike(members.totem, like),
    ilike(members.parentName, like),
    ilike(sql`concat_ws(' ', ${members.firstName}, ${members.lastName})`, like),
  );
  const n = parseCardNumberQuery(q);
  return n === null ? text : or(eq(cards.number, n), text);
}

/** Liste des cartes (maquette Cartes) : recherche, filtre par statut, compteurs par filtre. */
export async function listCards(p: CardListParams, now: Date = new Date()) {
  const s = await getSettings();
  const alert = addMonths(now, -(s.expiry_months - s.expiry_alert_months)).toISOString();
  const expiringSql = sql<boolean>`(${cards.status} = 'active' and ${lastActivitySql} < ${alert}::timestamptz)`;
  const search = searchCond(p.q);

  const filterCond: Record<CardFilter, SQL | undefined> = {
    all: undefined,
    active: eq(cards.status, "active"),
    expiring: expiringSql,
    blocked: eq(cards.status, "blocked"),
    in_stock: eq(cards.status, "in_stock"),
    returned: eq(cards.status, "returned"),
    expired: eq(cards.status, "expired"),
    // Cartes en circulation dont le lien public reste à inscrire (plan 20).
    unlinked: sql`${cards.status} in ('active', 'blocked') and ${cards.linkWrittenAt} is null`,
  };

  const [rows, [counts]] = await Promise.all([
    db
      .select({
        id: cards.id,
        number: cards.number,
        status: cards.status,
        engraved: cards.engraved,
        balanceCents: cards.balanceCents,
        blockedAt: cards.blockedAt,
        blockReason: cards.blockReason,
        closedAt: cards.closedAt,
        createdAt: cards.createdAt,
        lastActivity: lastActivitySql,
        expiring: expiringSql,
        firstName: members.firstName,
        lastName: members.lastName,
        totem: members.totem,
        sections: members.sections,
      })
      .from(cards)
      .leftJoin(members, eq(members.id, cards.memberId))
      .where(and(search, filterCond[p.filter]))
      .orderBy(desc(lastActivitySql), desc(cards.number))
      .limit(CARD_LIST_LIMIT + 1),
    db
      .select({
        all: sql<number>`count(*)::int`,
        active: sql<number>`count(*) filter (where ${cards.status} = 'active')::int`,
        expiring: sql<number>`count(*) filter (where ${expiringSql})::int`,
        blocked: sql<number>`count(*) filter (where ${cards.status} = 'blocked')::int`,
        in_stock: sql<number>`count(*) filter (where ${cards.status} = 'in_stock')::int`,
        returned: sql<number>`count(*) filter (where ${cards.status} = 'returned')::int`,
        expired: sql<number>`count(*) filter (where ${cards.status} = 'expired')::int`,
        unlinked: sql<number>`count(*) filter (where ${cards.status} in ('active', 'blocked') and ${cards.linkWrittenAt} is null)::int`,
        circulationCents: sql<number>`coalesce(sum(${cards.balanceCents}), 0)::int`,
      })
      .from(cards)
      .leftJoin(members, eq(members.id, cards.memberId))
      .where(search),
  ]);

  const items: CardListItem[] = rows.slice(0, CARD_LIST_LIMIT).map((r) => {
    const lastActivity = new Date(r.lastActivity);
    return {
      ...r,
      lastActivity,
      sections: r.sections ?? [],
      expiring: Boolean(r.expiring),
      expiresAt: r.expiring ? addMonths(lastActivity, s.expiry_months) : null,
    };
  });
  const { circulationCents, ...byFilter } = counts;
  return {
    items,
    truncated: rows.length > CARD_LIST_LIMIT,
    counts: byFilter as Record<CardFilter, number>,
    circulationCents: Number(circulationCents),
  };
}
