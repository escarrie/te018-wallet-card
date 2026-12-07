import "server-only";
import { and, asc, eq, type SQL, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/db";
import { cards, categories, members, products, transactionItems, transactions } from "@/db/schema";
import { addMonths } from "@/lib/dates";
import { CARD_STATUSES, type CardStatus } from "@/lib/domain";
import { type Period, periodRange } from "@/lib/history";
import { attributeLine, type Beneficiary, BENEFICIARIES } from "@/lib/section-split";
import { sharesByActivity } from "@/server/queries/activities";
import { lastActivitySql } from "@/server/services/expiry";
import { getSettings } from "@/server/services/settings";

export interface DashboardFilters {
  period: Period;
  activityId?: string;
}

function periodCond(f: DashboardFilters, now: Date): SQL[] {
  const { from } = periodRange(f.period, now);
  return from ? [sql`${transactions.createdAt} >= ${from.toISOString()}::timestamptz`] : [];
}

/**
 * Produit d'une ligne de vente **résolu** (plan 27) : le produit vendu (`soldProduct`), ou la cible dans laquelle
 * il a été fusionné. Les rapports regroupent et classent sur `products` (résolu), le journal reste intact.
 */
const soldProduct = alias(products, "sold_product");
const resolvedProductJoin = sql`${products.id} = coalesce(${soldProduct.mergedIntoId}, ${soldProduct.id})`;

export interface SectionEarning {
  beneficiary: Beneficiary;
  /** Recettes des ventes de produits attribuées (plan 26). */
  revenueCents: number;
  /** Marge (prix − coût snapshot) des ventes attribuées. */
  marginCents: number;
}

/**
 * Gains par section (plan 26) : chaque ligne de vente de la période est attribuée selon la règle
 * « Produit › Section › pourcentage » (`attributeLine`), avec les sections **actuelles** des produits et les
 * parts **actuelles** des activités — les ventes passées suivent donc un changement de section.
 * Agrégat SQL par (sections du produit, activité), puis répartition au centime près en TypeScript.
 */
export async function sectionEarnings(f: DashboardFilters, now: Date = new Date()): Promise<SectionEarning[]> {
  const rows = await db
    .select({
      sections: products.sections,
      activityId: transactions.activityId,
      revenue: sql<number>`coalesce(sum(${transactionItems.unitPriceCents} * ${transactionItems.quantity}), 0)::int`,
      margin: sql<number>`coalesce(sum((${transactionItems.unitPriceCents} - ${transactionItems.unitCostCents}) * ${transactionItems.quantity}), 0)::int`,
    })
    .from(transactionItems)
    .innerJoin(transactions, eq(transactions.id, transactionItems.transactionId))
    .innerJoin(soldProduct, eq(soldProduct.id, transactionItems.productId))
    .innerJoin(products, resolvedProductJoin)
    .where(
      and(
        eq(transactions.type, "sale"),
        ...periodCond(f, now),
        ...(f.activityId ? [eq(transactions.activityId, f.activityId)] : []),
      ),
    )
    .groupBy(products.sections, transactions.activityId);
  const activityIds = [...new Set(rows.map((r) => r.activityId).filter((id): id is string => id !== null))];
  const shares = await sharesByActivity(activityIds);
  const totals = new Map<Beneficiary, { revenueCents: number; marginCents: number }>(
    BENEFICIARIES.map((b) => [b, { revenueCents: 0, marginCents: 0 }]),
  );
  for (const r of rows) {
    const act = r.activityId ? (shares.get(r.activityId) ?? []) : [];
    for (const [b, v] of attributeLine(Number(r.revenue), r.sections, act)) totals.get(b)!.revenueCents += v;
    for (const [b, v] of attributeLine(Number(r.margin), r.sections, act)) totals.get(b)!.marginCents += v;
  }
  return BENEFICIARIES.map((b) => ({ beneficiary: b, ...totals.get(b)! }));
}

/** Cartes actives entrant dans la fenêtre d'alerte de péremption (échéance la plus proche d'abord). */
export async function expiringCards(now: Date = new Date(), limit = 50) {
  const s = await getSettings();
  const expiryThreshold = addMonths(now, -s.expiry_months);
  const alertThreshold = addMonths(now, -(s.expiry_months - s.expiry_alert_months));
  const rows = await db
    .select({
      id: cards.id,
      number: cards.number,
      balanceCents: cards.balanceCents,
      lastActivity: lastActivitySql,
      firstName: members.firstName,
      lastName: members.lastName,
      totem: members.totem,
      parentName: members.parentName,
      parentPhone: members.parentPhone,
      parentEmail: members.parentEmail,
    })
    .from(cards)
    .leftJoin(members, eq(members.id, cards.memberId))
    .where(
      and(
        eq(cards.status, "active"),
        sql`${lastActivitySql} >= ${expiryThreshold.toISOString()}::timestamptz`,
        sql`${lastActivitySql} < ${alertThreshold.toISOString()}::timestamptz`,
      ),
    )
    .orderBy(asc(lastActivitySql))
    .limit(limit);
  return rows.map((r) => ({
    ...r,
    lastActivity: new Date(r.lastActivity),
    expiresAt: addMonths(new Date(r.lastActivity), s.expiry_months),
  }));
}

export async function expiringCount(now: Date = new Date()): Promise<number> {
  const s = await getSettings();
  const [{ n }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(cards)
    .where(
      and(
        eq(cards.status, "active"),
        sql`${lastActivitySql} >= ${addMonths(now, -s.expiry_months).toISOString()}::timestamptz`,
        sql`${lastActivitySql} < ${addMonths(now, -(s.expiry_months - s.expiry_alert_months)).toISOString()}::timestamptz`,
      ),
    );
  return Number(n);
}

/** Indicateurs du tableau de bord (montants en centimes). */
export async function getDashboard(f: DashboardFilters, now: Date = new Date()) {
  const s = await getSettings();
  const period = periodCond(f, now);
  const activity = f.activityId ? [eq(transactions.activityId, f.activityId)] : [];

  // Sommes (montants et coûts) par type sur la période, filtrées par activité si demandé.
  const sums = await db
    .select({
      type: transactions.type,
      total: sql<number>`coalesce(sum(${transactions.amountCents}), 0)::int`,
      cost: sql<number>`coalesce(sum(${transactions.costCents}), 0)::int`,
      n: sql<number>`count(*)::int`,
      cards: sql<number>`count(distinct ${transactions.cardId})::int`,
    })
    .from(transactions)
    .where(and(...period, ...(f.activityId ? activity : [])))
    .groupBy(transactions.type);
  const by = (t: string) => sums.find((r) => r.type === t) ?? { total: 0, cost: 0, n: 0, cards: 0 };

  const [circ] = await db
    .select({ total: sql<number>`coalesce(sum(${cards.balanceCents}), 0)::int`, n: sql<number>`count(*)::int` })
    .from(cards)
    .where(eq(cards.status, "active"));

  const statusRows = await db
    .select({ status: cards.status, n: sql<number>`count(*)::int` })
    .from(cards)
    .groupBy(cards.status);
  const statuses = Object.fromEntries(
    CARD_STATUSES.map((st) => [st, Number(statusRows.find((r) => r.status === st)?.n ?? 0)]),
  ) as Record<CardStatus, number>;

  const [dormant] = await db
    .select({ total: sql<number>`coalesce(sum(${cards.balanceCents}), 0)::int`, n: sql<number>`count(*)::int` })
    .from(cards)
    .where(
      and(
        eq(cards.status, "active"),
        sql`${cards.balanceCents} > 0`,
        sql`${lastActivitySql} < ${addMonths(now, -s.dormant_months).toISOString()}::timestamptz`,
      ),
    );

  const itemsWhere = and(eq(transactions.type, "sale"), ...period, ...activity);
  const [margin] = await db
    .select({
      revenue: sql<number>`coalesce(sum(${transactionItems.unitPriceCents} * ${transactionItems.quantity}), 0)::int`,
      margin: sql<number>`coalesce(sum((${transactionItems.unitPriceCents} - ${transactionItems.unitCostCents}) * ${transactionItems.quantity}), 0)::int`,
    })
    .from(transactionItems)
    .innerJoin(transactions, eq(transactions.id, transactionItems.transactionId))
    .where(itemsWhere);

  // Classement par produit résolu (plan 27) : un produit fusionné compte pour sa cible, sous le nom de la cible.
  const top = await db
    .select({
      name: products.name,
      qty: sql<number>`sum(${transactionItems.quantity})::int`,
      revenue: sql<number>`sum(${transactionItems.unitPriceCents} * ${transactionItems.quantity})::int`,
    })
    .from(transactionItems)
    .innerJoin(transactions, eq(transactions.id, transactionItems.transactionId))
    .innerJoin(soldProduct, eq(soldProduct.id, transactionItems.productId))
    .innerJoin(products, resolvedProductJoin)
    .where(itemsWhere)
    .groupBy(products.id, products.name)
    .orderBy(sql`3 desc`, asc(products.name))
    .limit(5);

  const byCategory = await db
    .select({
      name: sql<string>`coalesce(${categories.name}, 'Sans catégorie')`,
      color: categories.color,
      revenue: sql<number>`sum(${transactionItems.unitPriceCents} * ${transactionItems.quantity})::int`,
    })
    .from(transactionItems)
    .innerJoin(transactions, eq(transactions.id, transactionItems.transactionId))
    .leftJoin(soldProduct, eq(soldProduct.id, transactionItems.productId))
    .leftJoin(products, resolvedProductJoin)
    .leftJoin(categories, eq(categories.id, products.categoryId))
    .where(itemsWhere)
    .groupBy(categories.name, categories.color)
    .orderBy(sql`3 desc`);

  // Ventes du jour par heure (Bruxelles).
  const today = periodRange("today", now).from as Date;
  const hours = await db
    .select({
      hour: sql<number>`extract(hour from ${transactions.createdAt} at time zone 'Europe/Brussels')::int`,
      n: sql<number>`count(*)::int`,
      total: sql<number>`coalesce(-sum(${transactions.amountCents}), 0)::int`,
    })
    .from(transactions)
    .where(
      and(
        eq(transactions.type, "sale"),
        sql`${transactions.createdAt} >= ${today.toISOString()}::timestamptz`,
        ...activity,
      ),
    )
    .groupBy(sql`1`)
    .orderBy(sql`1`);

  const [suspicious] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(transactions)
    .where(and(eq(transactions.suspicious, true), ...period, ...activity));

  const expiry = by("expiry_to_unit");
  const departures = by("balance_to_unit");
  const expiring = await expiringCards(now, 10);
  const earnings = await sectionEarnings(f, now);
  return {
    circulation: { totalCents: Number(circ.total), cards: Number(circ.n) },
    cardsSold: { count: by("card_sale").n, engraved: by("engraving").n },
    cardRevenue: {
      cardsCents: by("card_sale").total,
      engravingCents: by("engraving").total,
      totalCents: by("card_sale").total + by("engraving").total,
      /** Coût d'achat des cartes neuves vendues (snapshot `cost_cents`). */
      costCents: Number(by("card_sale").cost),
      marginCents: by("card_sale").total + by("engraving").total - Number(by("card_sale").cost),
    },
    products: {
      revenueCents: 0 - by("sale").total,
      sales: by("sale").n,
      itemsRevenueCents: Number(margin.revenue),
      marginCents: Number(margin.margin),
    },
    toUnit: {
      departuresCents: 0 - departures.total,
      expiryCents: 0 - expiry.total,
      expiredCards: expiry.cards,
      totalCents: 0 - departures.total - expiry.total,
    },
    dormant: { totalCents: Number(dormant.total), cards: Number(dormant.n), months: s.dormant_months },
    expiring: {
      cards: expiring,
      count: await expiringCount(now),
      totalCents: expiring.reduce((a, c) => a + c.balanceCents, 0),
      months: s.expiry_alert_months,
    },
    statuses,
    top: top.map((t) => ({ name: t.name, qty: Number(t.qty), revenueCents: Number(t.revenue) })),
    byCategory: byCategory.map((c) => ({ name: c.name, color: c.color, revenueCents: Number(c.revenue) })),
    hours: hours.map((h) => ({ hour: Number(h.hour), sales: Number(h.n), totalCents: Number(h.total) })),
    suspicious: Number(suspicious.n),
    /**
     * Gains par section (plan 26) : ventes de produits attribuées ; l'Unité reçoit en plus les recettes des
     * cartes (vente + gravure, marge = moins le coût d'achat) et l'argent reversé (départs + péremption).
     */
    sections: {
      products: earnings,
      unitExtras: {
        revenueCents: by("card_sale").total + by("engraving").total + (0 - departures.total - expiry.total),
        marginCents:
          by("card_sale").total +
          by("engraving").total -
          Number(by("card_sale").cost) +
          (0 - departures.total - expiry.total),
      },
    },
  };
}

export type Dashboard = Awaited<ReturnType<typeof getDashboard>>;
