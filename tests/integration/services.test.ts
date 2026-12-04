import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { freshDb, makeCard, makeCatalog, op, randomUid } from "../helpers/fixtures";
import { db } from "@/db";
import {
  cardAssignments,
  cards,
  members,
  operations,
  products,
  settings,
  transactionItems,
  transactions,
} from "@/db/schema";
import { DomainError, InsufficientBalance } from "@/server/errors";
import { adjustBalance, manualDebit, topup } from "@/server/services/balance";
import { blockCard, closeCard, reassignCard, sellCard } from "@/server/services/cards";
import { expireCards } from "@/server/services/expiry";
import { sell } from "@/server/services/sale";
import { getSettings, updateSettings } from "@/server/services/settings";
import { transfer } from "@/server/services/transfer";
import { verifyBalances } from "@/server/services/verify";

let admin: string;
const balanceOf = async (id: string) => (await db.select().from(cards).where(eq(cards.id, id)))[0].balanceCents;
const txOf = (id: string) => db.select().from(transactions).where(eq(transactions.cardId, id));

beforeEach(async () => {
  admin = await freshDb();
});

describe("recharge / débit", () => {
  it("recharge puis débite (cas nominal)", async () => {
    const card = await makeCard(admin, 0);
    const r = await topup({ cardId: card.cardId, amountCents: 1000 }, op(admin));
    expect(r.balanceCents).toBe(1000);
    const d = await manualDebit({ cardId: card.cardId, amountCents: 250, note: "Entrée piscine" }, op(admin));
    expect(d.balanceCents).toBe(750);
    const rows = await txOf(card.cardId);
    expect(rows.find((t) => t.type === "manual_debit")).toMatchObject({
      amountCents: -250,
      balanceAfterCents: 750,
      note: "Entrée piscine",
    });
  });

  it("solde jamais négatif : débit > solde → erreur, rien n'est écrit", async () => {
    const card = await makeCard(admin, 500);
    const before = (await db.select().from(transactions)).length;
    await expect(manualDebit({ cardId: card.cardId, amountCents: 501 }, op(admin))).rejects.toBeInstanceOf(
      InsufficientBalance,
    );
    expect(await balanceOf(card.cardId)).toBe(500);
    expect((await db.select().from(transactions)).length).toBe(before);
  });

  it("la contrainte CHECK refuse un solde négatif même hors service", async () => {
    const card = await makeCard(admin, 100);
    await expect(db.update(cards).set({ balanceCents: -1 }).where(eq(cards.id, card.cardId))).rejects.toThrow();
  });

  it("refuse les montants invalides", async () => {
    const card = await makeCard(admin, 0);
    for (const amountCents of [0, -100, 100_000_01]) {
      await expect(topup({ cardId: card.cardId, amountCents }, op(admin))).rejects.toBeInstanceOf(DomainError);
    }
  });

  it("idempotence : même opId rejoué 2× → une seule transaction, même résultat", async () => {
    const card = await makeCard(admin, 0);
    const ctx = op(admin);
    const a = await topup({ cardId: card.cardId, amountCents: 1000 }, ctx);
    const b = await topup({ cardId: card.cardId, amountCents: 1000 }, ctx);
    expect(b.replayed).toBe(true);
    expect(b.transactionId).toBe(a.transactionId);
    expect(b.balanceCents).toBe(1000);
    expect(await balanceOf(card.cardId)).toBe(1000);
    expect((await txOf(card.cardId)).filter((t) => t.type === "topup")).toHaveLength(1);
  });

  it("idempotence en parallèle (double clic simultané)", async () => {
    const card = await makeCard(admin, 0);
    const ctx = op(admin);
    const results = await Promise.all(
      Array.from({ length: 5 }, () => topup({ cardId: card.cardId, amountCents: 500 }, ctx)),
    );
    expect(new Set(results.map((r) => r.transactionId)).size).toBe(1);
    expect(await balanceOf(card.cardId)).toBe(500);
  });

  it("un opId réutilisé pour une autre opération est refusé", async () => {
    const card = await makeCard(admin, 1000);
    const ctx = op(admin);
    await topup({ cardId: card.cardId, amountCents: 100 }, ctx);
    await expect(manualDebit({ cardId: card.cardId, amountCents: 100 }, ctx)).rejects.toMatchObject({
      code: "OPERATION_CONFLICT",
    });
  });

  it("une carte non active refuse recharge et débit", async () => {
    const card = await makeCard(admin, 1000);
    await blockCard({ cardId: card.cardId, reason: "lost" }, op(admin));
    await expect(topup({ cardId: card.cardId, amountCents: 100 }, op(admin))).rejects.toMatchObject({
      code: "CARD_NOT_ACTIVE",
    });
    await expect(manualDebit({ cardId: card.cardId, amountCents: 100 }, op(admin))).rejects.toMatchObject({
      code: "CARD_NOT_ACTIVE",
    });
    await expect(topup({ cardId: randomUUID(), amountCents: 100 }, op(admin))).rejects.toMatchObject({
      code: "CARD_NOT_FOUND",
    });
  });

  it("ajustement : corrige le solde, motif obligatoire, jamais négatif", async () => {
    const card = await makeCard(admin, 300);
    await expect(
      adjustBalance({ cardId: card.cardId, amountCents: -400, note: "erreur de saisie" }, op(admin)),
    ).rejects.toMatchObject({
      code: "INSUFFICIENT_BALANCE",
    });
    await expect(adjustBalance({ cardId: card.cardId, amountCents: 50, note: "" }, op(admin))).rejects.toThrow();
    const r = await adjustBalance({ cardId: card.cardId, amountCents: -100, note: "erreur de saisie" }, op(admin));
    expect(r.balanceCents).toBe(200);
  });
});

describe("journal en ajout seul", () => {
  it("UPDATE et DELETE sur transactions sont refusés", async () => {
    const card = await makeCard(admin, 1000);
    await expect(
      db.update(transactions).set({ amountCents: 1 }).where(eq(transactions.cardId, card.cardId)),
    ).rejects.toThrow();
    await expect(db.delete(transactions).where(eq(transactions.cardId, card.cardId))).rejects.toThrow();
    await expect(db.delete(operations)).rejects.toThrow();
  });
});

describe("vente de produits", () => {
  it("carte vendue à un membre identifié par son seul totem : recharge et vente nominales", async () => {
    const { coca, bar } = await makeCatalog();
    const card = await makeCard(admin, 0, { member: { totem: "Renard" } });
    const t = await topup({ cardId: card.cardId, amountCents: 1000 }, op(admin));
    expect(t.balanceCents).toBe(1000);
    const r = await sell(
      { cardId: card.cardId, activityId: bar.id, items: [{ productId: coca.id, quantity: 2 }] },
      op(admin),
    );
    expect(r).toMatchObject({ totalCents: 300, balanceCents: 700 });
    expect((await verifyBalances()).discrepancies).toEqual([]);
    // Un membre sans nom ni totem est refusé par le service, avec un message FR.
    await expect(
      sellCard({ uid: randomUid(), number: 900, member: { sections: [] }, engraved: false }, op(admin)),
    ).rejects.toThrow(/Indiquez le nom et le prénom, ou le totem/);
  });

  it("prix recalculés côté serveur et snapshot des prix", async () => {
    const { coca, gaufre, bar } = await makeCatalog();
    const card = await makeCard(admin, 1000);
    const r = await sell(
      {
        cardId: card.cardId,
        activityId: bar.id,
        items: [
          { productId: coca.id, quantity: 2 },
          { productId: gaufre.id, quantity: 1 },
          { productId: coca.id, quantity: 1 },
        ],
      },
      op(admin),
    );
    expect(r.totalCents).toBe(3 * 150 + 120);
    expect(r.balanceCents).toBe(1000 - 570);
    // Modifier le produit après la vente ne change pas l'historique.
    await db.update(products).set({ priceCents: 999, name: "Coca renommé" }).where(eq(products.id, coca.id));
    const items = await db.select().from(transactionItems).where(eq(transactionItems.transactionId, r.transactionId));
    const line = items.find((i) => i.productId === coca.id)!;
    expect(line).toMatchObject({ quantity: 3, unitPriceCents: 150, unitCostCents: 60, productName: "Coca-Cola 33 cl" });
    const [t] = await db.select().from(transactions).where(eq(transactions.id, r.transactionId));
    expect(t).toMatchObject({ type: "sale", amountCents: -570, activityId: bar.id });
  });

  it("refuse un produit hors activité, inactif, une activité fermée ou un panier vide", async () => {
    const { coca, biere, bar } = await makeCatalog();
    const card = await makeCard(admin, 1000);
    await expect(
      sell({ cardId: card.cardId, activityId: bar.id, items: [{ productId: biere.id, quantity: 1 }] }, op(admin)),
    ).rejects.toMatchObject({
      code: "PRODUCT_UNAVAILABLE",
    });
    await expect(sell({ cardId: card.cardId, items: [] }, op(admin))).rejects.toMatchObject({ code: "EMPTY_CART" });
    await db.update(products).set({ active: false }).where(eq(products.id, coca.id));
    await expect(
      sell({ cardId: card.cardId, items: [{ productId: coca.id, quantity: 1 }] }, op(admin)),
    ).rejects.toMatchObject({
      code: "PRODUCT_UNAVAILABLE",
    });
    const { activities } = await import("@/db/schema");
    await db.update(activities).set({ isOpen: false }).where(eq(activities.id, bar.id));
    await expect(
      sell({ cardId: card.cardId, activityId: bar.id, items: [{ productId: coca.id, quantity: 1 }] }, op(admin)),
    ).rejects.toMatchObject({
      code: "ACTIVITY_CLOSED",
    });
    expect(await balanceOf(card.cardId)).toBe(1000);
  });

  it("solde insuffisant : la vente est refusée", async () => {
    const { coca } = await makeCatalog();
    const card = await makeCard(admin, 100);
    await expect(
      sell({ cardId: card.cardId, items: [{ productId: coca.id, quantity: 1 }] }, op(admin)),
    ).rejects.toBeInstanceOf(InsufficientBalance);
  });

  it("concurrence : 20 ventes parallèles sur un solde limité → aucun négatif, somme cohérente", async () => {
    const { coca } = await makeCatalog();
    const card = await makeCard(admin, 1000); // 6 Coca max (6 × 1,50 = 9,00)
    const results = await Promise.allSettled(
      Array.from({ length: 20 }, () =>
        sell({ cardId: card.cardId, items: [{ productId: coca.id, quantity: 1 }] }, op(admin)),
      ),
    );
    const ok = results.filter((r) => r.status === "fulfilled").length;
    const ko = results.filter((r) => r.status === "rejected");
    expect(ok).toBe(6);
    expect(ko.every((r) => (r as PromiseRejectedResult).reason instanceof InsufficientBalance)).toBe(true);
    expect(await balanceOf(card.cardId)).toBe(100);
    expect((await verifyBalances()).discrepancies).toEqual([]);
  });

  it("drapeau suspicion sur 2 débits rapprochés", async () => {
    const { coca } = await makeCatalog();
    const card = await makeCard(admin, 1000);
    const a = await sell({ cardId: card.cardId, items: [{ productId: coca.id, quantity: 1 }] }, op(admin));
    const b = await sell({ cardId: card.cardId, items: [{ productId: coca.id, quantity: 1 }] }, op(admin));
    expect(a.suspicious).toBe(false);
    expect(b.suspicious).toBe(true);
    await db.update(settings).set({ value: 0 }).where(eq(settings.key, "suspicious_window_seconds"));
    const c = await sell({ cardId: card.cardId, items: [{ productId: coca.id, quantity: 1 }] }, op(admin));
    expect(c.suspicious).toBe(false);
  });
});

describe("vente d'une carte", () => {
  it("carte gravée + 10 € → card_sale 300, engraving 200, topup 1000, solde 10,00 €", async () => {
    const r = await sellCard(
      {
        uid: randomUid(),
        number: 57,
        member: { firstName: "Inès", lastName: "Lambert", parentPhone: "+32 470 12 34 56" },
        engraved: true,
        engravingText: "#057 Inès Lambert",
        initialTopupCents: 1000,
      },
      op(admin),
    );
    expect(r).toMatchObject({
      balanceCents: 1000,
      totalCashCents: 1500,
      cardPriceCents: 300,
      engravingPriceCents: 200,
    });
    const rows = await txOf(r.cardId);
    expect(rows.map((t) => [t.type, t.amountCents]).sort()).toEqual(
      [
        ["card_sale", 300],
        ["engraving", 200],
        ["topup", 1000],
      ].sort(),
    );
    expect(new Set(rows.map((t) => t.groupId)).size).toBe(1);
    const [m] = await db.select().from(members).where(eq(members.id, r.memberId));
    expect(m.parentPhone).toBe("0470123456");
    expect(await db.select().from(cardAssignments).where(eq(cardAssignments.cardId, r.cardId))).toHaveLength(1);
  });

  it("le prix de la carte vient des paramètres", async () => {
    await updateSettings({ card_price_cents: 400 }, admin);
    expect((await getSettings()).card_price_cents).toBe(400);
    const r = await makeCard(admin, 0);
    expect(r.totalCashCents).toBe(400);
  });

  it("impossible d'enregistrer deux cartes avec le même UID ou le même numéro", async () => {
    const uid = randomUid();
    await sellCard({ uid, number: 1, member: { firstName: "A", lastName: "B" } }, op(admin));
    await expect(
      sellCard({ uid, number: 2, member: { firstName: "A", lastName: "B" } }, op(admin)),
    ).rejects.toMatchObject({ code: "DUPLICATE_UID" });
    await expect(
      sellCard({ uid: randomUid(), number: 1, member: { firstName: "A", lastName: "B" } }, op(admin)),
    ).rejects.toMatchObject({
      code: "DUPLICATE_NUMBER",
    });
    // Concurrence : deux ventes simultanées du même numéro → une seule réussit.
    const res = await Promise.allSettled([
      sellCard({ uid: randomUid(), number: 9, member: { firstName: "A", lastName: "B" } }, op(admin)),
      sellCard({ uid: randomUid(), number: 9, member: { firstName: "A", lastName: "B" } }, op(admin)),
    ]);
    expect(res.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  });

  it("rejouer la validation ne crée pas de doublon", async () => {
    const ctx = op(admin);
    const input = { uid: randomUid(), number: 3, member: { firstName: "A", lastName: "B" }, initialTopupCents: 500 };
    const a = await sellCard(input, ctx);
    const b = await sellCard(input, ctx);
    expect(b.cardId).toBe(a.cardId);
    expect(b.replayed).toBe(true);
    expect(await db.select().from(cards)).toHaveLength(1);
    expect(await db.select().from(members)).toHaveLength(1);
  });

  it("téléphone parent invalide refusé", async () => {
    await expect(
      sellCard(
        { uid: randomUid(), number: 4, member: { firstName: "A", lastName: "B", parentPhone: "123" } },
        op(admin),
      ),
    ).rejects.toThrow();
  });
});

describe("transfert", () => {
  it("transfère tout le solde d'une carte bloquée vers une carte active", async () => {
    const a = await makeCard(admin, 840);
    const b = await makeCard(admin, 0);
    await blockCard({ cardId: a.cardId, reason: "lost", note: "grand jeu" }, op(admin));
    const r = await transfer({ fromCardId: a.cardId, toCardId: b.cardId, amount: "all" }, op(admin));
    expect(r).toMatchObject({ amountCents: 840, fromBalanceCents: 0, toBalanceCents: 840 });
    const out = (await txOf(a.cardId)).find((t) => t.type === "transfer_out")!;
    const inn = (await txOf(b.cardId)).find((t) => t.type === "transfer_in")!;
    expect(out).toMatchObject({ amountCents: -840, relatedCardId: b.cardId });
    expect(inn).toMatchObject({ amountCents: 840, relatedCardId: a.cardId, groupId: out.groupId });
  });

  it("règles : même carte, destination inactive, montant > solde", async () => {
    const a = await makeCard(admin, 500);
    const b = await makeCard(admin, 0);
    await expect(transfer({ fromCardId: a.cardId, toCardId: a.cardId, amount: 100 }, op(admin))).rejects.toMatchObject({
      code: "SAME_CARD",
    });
    await expect(transfer({ fromCardId: a.cardId, toCardId: b.cardId, amount: 600 }, op(admin))).rejects.toBeInstanceOf(
      InsufficientBalance,
    );
    await blockCard({ cardId: b.cardId, reason: "stolen" }, op(admin));
    await expect(transfer({ fromCardId: a.cardId, toCardId: b.cardId, amount: 100 }, op(admin))).rejects.toMatchObject({
      code: "TRANSFER_DESTINATION_INVALID",
    });
  });

  it("transferts croisés A→B et B→A en parallèle → pas de deadlock, total conservé", async () => {
    const a = await makeCard(admin, 5000);
    const b = await makeCard(admin, 5000);
    const jobs = Array.from({ length: 30 }, (_, i) =>
      i % 2 === 0
        ? transfer({ fromCardId: a.cardId, toCardId: b.cardId, amount: 100 }, op(admin))
        : transfer({ fromCardId: b.cardId, toCardId: a.cardId, amount: 100 }, op(admin)),
    );
    const res = await Promise.allSettled(jobs);
    expect(res.filter((r) => r.status === "rejected")).toEqual([]);
    expect((await balanceOf(a.cardId)) + (await balanceOf(b.cardId))).toBe(10000);
    expect((await verifyBalances()).discrepancies).toEqual([]);
  });
});

describe("clôture (4 combinaisons motif × destination, gravée vs non gravée)", () => {
  it.each([
    [
      "returned",
      "refund",
      false,
      {
        newStatus: "in_stock",
        returnRefundCents: 100,
        balanceRefundedCents: 1350,
        balanceToUnitCents: 0,
        cashToReturnCents: 1450,
      },
    ],
    [
      "returned",
      "unit",
      false,
      {
        newStatus: "in_stock",
        returnRefundCents: 100,
        balanceRefundedCents: 0,
        balanceToUnitCents: 1350,
        cashToReturnCents: 100,
      },
    ],
    [
      "returned",
      "refund",
      true,
      {
        newStatus: "returned",
        returnRefundCents: 0,
        balanceRefundedCents: 1350,
        balanceToUnitCents: 0,
        cashToReturnCents: 1350,
      },
    ],
    [
      "left",
      "refund",
      true,
      {
        newStatus: "returned",
        returnRefundCents: 0,
        balanceRefundedCents: 1350,
        balanceToUnitCents: 0,
        cashToReturnCents: 1350,
      },
    ],
    [
      "left",
      "unit",
      true,
      {
        newStatus: "returned",
        returnRefundCents: 0,
        balanceRefundedCents: 0,
        balanceToUnitCents: 1350,
        cashToReturnCents: 0,
      },
    ],
  ] as const)("motif %s, solde %s, gravée=%s", async (motive, balanceDestination, engraved, expected) => {
    const card = await makeCard(admin, 1350, { engraved });
    const r = await closeCard({ cardId: card.cardId, motive, balanceDestination }, op(admin));
    expect(r).toMatchObject(expected);
    const [c] = await db.select().from(cards).where(eq(cards.id, card.cardId));
    expect(c).toMatchObject({ status: expected.newStatus, balanceCents: 0, memberId: null });
    const [m] = await db.select().from(members).where(eq(members.id, card.memberId));
    expect(m.active).toBe(motive !== "left");
    const [assignment] = await db.select().from(cardAssignments).where(eq(cardAssignments.cardId, card.cardId));
    expect(assignment.endReason).toBe(motive);
    expect((await verifyBalances()).discrepancies).toEqual([]);
  });

  it("une carte non gravée rendue est réattribuable", async () => {
    const card = await makeCard(admin, 200);
    await closeCard({ cardId: card.cardId, motive: "returned", balanceDestination: "refund" }, op(admin));
    const r = await reassignCard(
      {
        cardId: card.cardId,
        member: { firstName: "Noah", lastName: "Martin" },
        initialTopupCents: 500,
        engraved: true,
        engravingText: "Noah",
      },
      op(admin),
    );
    expect(r).toMatchObject({ balanceCents: 500, totalCashCents: 300 + 200 + 500 });
    const [c] = await db.select().from(cards).where(eq(cards.id, card.cardId));
    expect(c).toMatchObject({ status: "active", engraved: true });
    expect(await db.select().from(cardAssignments).where(eq(cardAssignments.cardId, card.cardId))).toHaveLength(2);
    await expect(
      reassignCard({ cardId: card.cardId, member: { firstName: "X", lastName: "Y" } }, op(admin)),
    ).rejects.toMatchObject({
      code: "CARD_NOT_IN_STOCK",
    });
  });
});

describe("péremption", () => {
  async function ageCard(cardId: string, months: number) {
    const past = sql`now() - make_interval(months => ${months})`;
    // Le journal est en ajout seul : on vieillit via des transactions recréées dans une base de test vierge.
    await db.execute(sql`ALTER TABLE transactions DISABLE TRIGGER transactions_append_only`);
    await db.execute(sql`UPDATE transactions SET created_at = ${past} WHERE card_id = ${cardId}`);
    await db.execute(sql`ALTER TABLE transactions ENABLE TRIGGER transactions_append_only`);
    await db
      .update(cards)
      .set({ createdAt: sql`${past}` as unknown as Date })
      .where(eq(cards.id, cardId));
  }

  it("23 mois : non expirée ; 24 mois : expirée, solde reversé ; double exécution sans doublon", async () => {
    const young = await makeCard(admin, 500);
    const old = await makeCard(admin, 420);
    await ageCard(young.cardId, 23);
    await ageCard(old.cardId, 25);
    const first = await expireCards();
    expect(first.expired.map((e) => e.cardId)).toEqual([old.cardId]);
    const [c] = await db.select().from(cards).where(eq(cards.id, old.cardId));
    expect(c).toMatchObject({ status: "expired", balanceCents: 0 });
    const exp = (await txOf(old.cardId)).filter((t) => t.type === "expiry_to_unit");
    expect(exp).toHaveLength(1);
    expect(exp[0]).toMatchObject({ amountCents: -420, userId: null });
    const second = await expireCards();
    expect(second.expired).toEqual([]);
    expect((await txOf(old.cardId)).filter((t) => t.type === "expiry_to_unit")).toHaveLength(1);
    expect((await db.select().from(cards).where(eq(cards.id, young.cardId)))[0].status).toBe("active");
  });
});

describe("péremption — dernière activité", () => {
  it("une carte ancienne mais utilisée récemment n'expire pas", async () => {
    const card = await makeCard(admin, 500);
    // Carte créée il y a 3 ans, mais transaction (recharge) aujourd'hui.
    await db
      .update(cards)
      .set({ createdAt: sql`now() - interval '36 months'` as unknown as Date })
      .where(eq(cards.id, card.cardId));
    await topup({ cardId: card.cardId, amountCents: 100 }, op(admin));
    expect((await expireCards()).expired).toEqual([]);
  });
});

describe("verifyBalances", () => {
  it("détecte un écart injecté dans le cache", async () => {
    const card = await makeCard(admin, 1000);
    expect((await verifyBalances()).discrepancies).toEqual([]);
    await db.update(cards).set({ balanceCents: 1234 }).where(eq(cards.id, card.cardId));
    const { discrepancies } = await verifyBalances();
    expect(discrepancies).toEqual([
      { cardId: card.cardId, number: card.number, cachedCents: 1234, journalCents: 1000, diffCents: 234 },
    ]);
  });
});

describe("remplacement d'une carte perdue", () => {
  it("8,40 € : nouvelle carte 3 €, solde transféré, ancienne bloquée à 0 €, un seul encaissement", async () => {
    const { replaceLostCard } = await import("@/server/services/replace");
    const old = await makeCard(admin, 840, { number: 31 });
    await blockCard({ cardId: old.cardId, reason: "lost" }, op(admin));
    const ctx = op(admin);
    const r = await replaceLostCard({ oldCardId: old.cardId, uid: randomUid(), number: 57 }, ctx);
    expect(r).toMatchObject({ transferredCents: 840, balanceCents: 840, totalCashCents: 300, newNumber: 57 });
    const [o] = await db.select().from(cards).where(eq(cards.id, old.cardId));
    expect(o).toMatchObject({ status: "blocked", balanceCents: 0 });
    const [n] = await db.select().from(cards).where(eq(cards.id, r.newCardId));
    expect(n).toMatchObject({ status: "active", balanceCents: 840, memberId: old.memberId });
    // Une seule opération : vente de carte + transferts dans le même groupe.
    const rows = await db.select().from(transactions).where(eq(transactions.groupId, ctx.opId));
    expect(rows.map((t) => t.type).sort()).toEqual(["card_sale", "transfer_in", "transfer_out"]);
    const [assignment] = await db.select().from(cardAssignments).where(eq(cardAssignments.cardId, old.cardId));
    expect(assignment.endReason).toBe("lost");
    // Rejeu : pas de doublon.
    const again = await replaceLostCard({ oldCardId: old.cardId, uid: randomUid(), number: 58 }, ctx);
    expect(again.newCardId).toBe(r.newCardId);
    expect((await verifyBalances()).discrepancies).toEqual([]);
  });

  it("refusé si l'ancienne carte n'est pas bloquée ; numéro déjà pris → rien n'est écrit", async () => {
    const { replaceLostCard } = await import("@/server/services/replace");
    const old = await makeCard(admin, 500, { number: 40 });
    await expect(
      replaceLostCard({ oldCardId: old.cardId, uid: randomUid(), number: 41 }, op(admin)),
    ).rejects.toMatchObject({ code: "TRANSFER_SOURCE_INVALID" });
    await blockCard({ cardId: old.cardId, reason: "stolen" }, op(admin));
    await expect(
      replaceLostCard({ oldCardId: old.cardId, uid: randomUid(), number: 40 }, op(admin)),
    ).rejects.toMatchObject({ code: "DUPLICATE_NUMBER" });
    expect(await balanceOf(old.cardId)).toBe(500);
    expect(await db.select().from(cards)).toHaveLength(1);
  });
});
