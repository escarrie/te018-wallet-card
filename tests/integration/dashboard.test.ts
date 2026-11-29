import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { freshDb, makeCard, makeCatalog, op } from "../helpers/fixtures";
import { db } from "@/db";
import { transactions } from "@/db/schema";
import { parseHistoryFilters } from "@/lib/history";
import { expiringCards, getDashboard } from "@/server/queries/dashboard";
import { listHistory, suspiciousSummary } from "@/server/queries/history";
import { blockCard, closeCard } from "@/server/services/cards";
import { expireCards } from "@/server/services/expiry";
import { sell } from "@/server/services/sale";

let admin: string;
const lastActivity = async (cardId: string) => {
  const rows = await db.select().from(transactions).where(eq(transactions.cardId, cardId));
  return new Date(Math.max(...rows.map((r) => r.createdAt.getTime())));
};
beforeEach(async () => {
  admin = await freshDb();
});

/** « Dans `months` mois » : on fait avancer l'horloge (le journal est en ajout seul, même en test). */
const inMonths = (months: number) => new Date(new Date().setMonth(new Date().getMonth() + months));

describe("tableau de bord", () => {
  it("concorde avec un calcul manuel", async () => {
    const cat = await makeCatalog();
    const a = await makeCard(admin, 2000, { engraved: true }); // 3 € + 2 € gravure + 20 € recharge
    const b = await makeCard(admin, 1000); // 3 € + 10 €
    const c = await makeCard(admin, 500); // 3 € + 5 €, départ → 5 € reversés
    await sell(
      {
        cardId: a.cardId,
        items: [
          { productId: cat.coca.id, quantity: 2 },
          { productId: cat.gaufre.id, quantity: 1 },
        ],
        activityId: cat.bar.id,
      },
      op(admin),
    ); // 4,20 €
    await sell(
      { cardId: b.cardId, items: [{ productId: cat.coca.id, quantity: 1 }], activityId: cat.bar.id },
      op(admin),
    ); // 1,50 €
    await closeCard({ cardId: c.cardId, motive: "left", balanceDestination: "unit" }, op(admin));
    await blockCard({ cardId: b.cardId, reason: "lost" }, op(admin));

    const d = await getDashboard({ period: "today" });
    expect(d.circulation).toEqual({ totalCents: 2000 - 420, cards: 1 });
    expect(d.cardsSold).toEqual({ count: 3, engraved: 1 });
    expect(d.cardRevenue).toEqual({
      cardsCents: 900,
      engravingCents: 200,
      totalCents: 1100,
      costCents: 0,
      marginCents: 1100,
    });
    expect(d.products).toMatchObject({ revenueCents: 570, sales: 2, itemsRevenueCents: 570 });
    // Marge : coca (150−60)×3 + gaufre (120−50)×1 = 270 + 70
    expect(d.products.marginCents).toBe(340);
    expect(d.toUnit).toMatchObject({ departuresCents: 500, expiryCents: 0, totalCents: 500 });
    expect(d.statuses).toMatchObject({ active: 1, blocked: 1, in_stock: 1 });
    expect(d.top[0]).toEqual({ name: "Coca-Cola 33 cl", qty: 3, revenueCents: 450 });
    expect(d.byCategory.map((x) => [x.name, x.revenueCents])).toEqual([
      ["Boissons", 450],
      ["Snacks", 120],
    ]);
    expect(d.hours.reduce((s, h) => s + h.sales, 0)).toBe(2);

    // Filtre activité : seules les opérations de l'activité comptent.
    const other = await getDashboard({ period: "today", activityId: "00000000-0000-4000-8000-000000000000" });
    expect(other.products.revenueCents).toBe(0);
  });

  it("péremption : 23 mois = alerte (non expirée), 24 mois = expirée ; double exécution sans doublon", async () => {
    const old = await makeCard(admin, 310);
    await new Promise((r) => setTimeout(r, 1100));
    const soon = await makeCard(admin, 640);
    // `soon` a une seconde de moins : à 24 mois après `old` + 0,5 s, `old` est expirée et `soon` encore en alerte.
    const now = new Date(inMonths(24).getTime() - Date.now() + (await lastActivity(old.cardId)).getTime() + 500);
    // `old` est échue (hors fenêtre d'alerte), `soon` est dans la fenêtre.
    expect((await expiringCards(now)).map((e) => e.id)).toEqual([soon.cardId]);

    const first = await expireCards(now);
    expect(first.expired.map((e) => e.cardId)).toEqual([old.cardId]);
    expect((await expireCards(now)).expired).toEqual([]);
    expect((await expiringCards(now)).map((e) => e.id)).toEqual([soon.cardId]);
    // À 23 mois : alerte, pas encore expirée.
    expect((await expireCards(inMonths(23))).expired).toEqual([]);
    const rows = await db.select().from(transactions).where(eq(transactions.type, "expiry_to_unit"));
    expect(rows).toHaveLength(1);

    const d = await getDashboard({ period: "all" }, now);
    expect(d.toUnit.expiryCents).toBe(310);
    expect(d.expiring.count).toBe(1);
    expect(d.statuses.expired).toBe(1);
  });

  it("argent dormant : solde des cartes sans transaction depuis plus de 12 mois", async () => {
    await makeCard(admin, 700);
    expect((await getDashboard({ period: "all" })).dormant).toMatchObject({ totalCents: 0, cards: 0 });
    expect((await getDashboard({ period: "all" }, inMonths(13))).dormant).toMatchObject({
      totalCents: 700,
      cards: 1,
      months: 12,
    });
  });
});

describe("historique global", () => {
  it("filtres type / recherche / carte et pagination par curseur", async () => {
    const cat = await makeCatalog();
    const a = await makeCard(admin, 2000, { number: 42 });
    await makeCard(admin, 500, { number: 7 });
    for (let i = 0; i < 3; i++)
      await sell({ cardId: a.cardId, items: [{ productId: cat.coca.id, quantity: 1 }] }, op(admin));

    const all = await listHistory(parseHistoryFilters({ period: "today" }));
    expect(all.rows).toHaveLength(7); // 2×(vente de carte + recharge) + 3 ventes
    expect((await listHistory(parseHistoryFilters({ period: "today", type: "Vente" }))).rows).toHaveLength(3);
    expect((await listHistory(parseHistoryFilters({ period: "today", q: "#042" }))).rows).toHaveLength(5);
    expect((await listHistory(parseHistoryFilters({ period: "today", q: "coca" }))).rows).toHaveLength(3);
    expect(
      (await listHistory(parseHistoryFilters({ period: "today", card: a.cardId }))).rows.every(
        (r) => r.cardNumber === 42,
      ),
    ).toBe(true);

    const p1 = await listHistory(parseHistoryFilters({ period: "today" }), { limit: 4 });
    expect(p1.rows).toHaveLength(4);
    const p2 = await listHistory(
      { ...parseHistoryFilters({ period: "today" }), cursor: p1.nextCursor ?? undefined },
      { limit: 4 },
    );
    expect(p2.rows).toHaveLength(3);
    expect(p2.nextCursor).toBeNull();
    expect(new Set([...p1.rows, ...p2.rows].map((r) => r.id)).size).toBe(7);
  });

  it("transactions suspectes : compteur, filtre et écart en secondes", async () => {
    const cat = await makeCatalog();
    const a = await makeCard(admin, 2000, { number: 18 });
    await sell({ cardId: a.cardId, items: [{ productId: cat.coca.id, quantity: 1 }] }, op(admin));
    await sell({ cardId: a.cardId, items: [{ productId: cat.coca.id, quantity: 1 }] }, op(admin));
    const f = parseHistoryFilters({ period: "today" });
    const s = await suspiciousSummary(f);
    expect(s).toMatchObject({ count: 1, cardNumber: 18, sameAmount: true });
    expect((await listHistory({ ...f, suspect: true })).rows).toHaveLength(1);
  });
});

describe("coût d'achat des cartes", () => {
  it("snapshot à la vente : 1,20 € × 2 → marge 5,60 € ; changer le coût ne modifie pas le passé ; revente = coût 0", async () => {
    const { updateSettings } = await import("@/server/services/settings");
    const { closeCard, reassignCard } = await import("@/server/services/cards");
    await updateSettings({ card_cost_cents: 120 }, admin);
    await makeCard(admin, 0); // standard 3 €
    const engraved = await makeCard(admin, 0, { engraved: true }); // 3 € + 2 €
    let d = await getDashboard({ period: "today" });
    expect(d.cardRevenue).toMatchObject({ totalCents: 800, costCents: 240, marginCents: 560 });

    await updateSettings({ card_cost_cents: 150 }, admin);
    d = await getDashboard({ period: "today" });
    expect(d.cardRevenue).toMatchObject({ costCents: 240, marginCents: 560 });

    // Carte non gravée rendue puis revendue : pas de nouveau coût d'achat.
    const std = await makeCard(admin, 0);
    await closeCard({ cardId: std.cardId, motive: "returned", balanceDestination: "refund" }, op(admin));
    await reassignCard(
      { cardId: std.cardId, member: { firstName: "Mila", lastName: "Renard" }, engraved: false, initialTopupCents: 0 },
      op(admin),
    );
    const sales = await db.select().from(transactions).where(eq(transactions.cardId, std.cardId));
    expect(sales.filter((t) => t.type === "card_sale").map((t) => t.costCents)).toEqual([150, 0]);
    expect(engraved.cardId).toBeTruthy();
  });
});
