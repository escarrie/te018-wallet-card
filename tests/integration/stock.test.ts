import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { freshDb, makeCard, makeCatalog, op } from "../helpers/fixtures";
import { db } from "@/db";
import { cards, products, stockMovements, transactions } from "@/db/schema";
import { listStockMovements, lowStockProducts } from "@/server/queries/stock";
import { createProduct, deleteProduct } from "@/server/services/catalog";
import { sell } from "@/server/services/sale";
import { countStock, restock, setStockTracking, verifyStock } from "@/server/services/stock";

let admin: string;
beforeEach(async () => {
  admin = await freshDb();
});

const stockOf = async (id: string) =>
  (await db.select({ q: products.stockQuantity }).from(products).where(eq(products.id, id)))[0].q;
const balanceOf = async (id: string) =>
  (await db.select({ b: cards.balanceCents }).from(cards).where(eq(cards.id, id)))[0].b;

describe("stock : suivi, réassort, inventaire", () => {
  it("les produits existants ne sont pas suivis", async () => {
    const { coca } = await makeCatalog();
    expect(await stockOf(coca.id)).toBeNull();
  });

  it("activer le suivi = inventaire initial ; réassort ; inventaire ; journal cohérent", async () => {
    const { coca } = await makeCatalog();
    expect(await setStockTracking({ productId: coca.id, enabled: true, initial: 10 }, admin)).toBe(10);
    expect(await restock({ productId: coca.id, quantity: 5 }, admin)).toBe(15);
    expect(await countStock({ productId: coca.id, counted: 12 }, admin)).toEqual({ stockQuantity: 12, delta: -3 });
    // Inventaire sans écart : aucun mouvement.
    expect(await countStock({ productId: coca.id, counted: 12 }, admin)).toEqual({ stockQuantity: 12, delta: 0 });
    const moves = await listStockMovements(coca.id);
    expect(moves.map((m) => [m.reason, m.delta, m.quantityAfter])).toEqual([
      ["correction", -3, 12],
      ["restock", 5, 15],
      ["correction", 10, 10],
    ]);
    expect(moves[0].user).toBe("admin");
    expect(await verifyStock()).toEqual([]);
  });

  it("réassort / inventaire d'un produit non suivi → STOCK_NOT_TRACKED ; quantité invalide refusée", async () => {
    const { coca } = await makeCatalog();
    await expect(restock({ productId: coca.id, quantity: 3 }, admin)).rejects.toMatchObject({
      code: "STOCK_NOT_TRACKED",
    });
    await expect(countStock({ productId: coca.id, counted: 3 }, admin)).rejects.toMatchObject({
      code: "STOCK_NOT_TRACKED",
    });
    await setStockTracking({ productId: coca.id, enabled: true, initial: 1 }, admin);
    await expect(restock({ productId: coca.id, quantity: 0 }, admin)).rejects.toThrow();
    await expect(countStock({ productId: coca.id, counted: -1 }, admin)).rejects.toThrow();
  });

  it("désactiver le suivi ramène le journal à 0 ; réactiver repart proprement", async () => {
    const { coca } = await makeCatalog();
    await setStockTracking({ productId: coca.id, enabled: true, initial: 7 }, admin);
    expect(await setStockTracking({ productId: coca.id, enabled: false }, admin)).toBeNull();
    expect(await stockOf(coca.id)).toBeNull();
    expect(await verifyStock()).toEqual([]);
    await setStockTracking({ productId: coca.id, enabled: true, initial: 4 }, admin);
    expect(await stockOf(coca.id)).toBe(4);
    expect(await verifyStock()).toEqual([]);
  });

  it("création d'un produit avec stock initial ; il ne peut plus être supprimé (journal)", async () => {
    const { drinks } = await makeCatalog();
    const p = await createProduct(
      { name: "Ice Tea", categoryId: drinks.id, costCents: 50, priceCents: 150, initialStock: 24 },
      admin,
    );
    expect(p.stockQuantity).toBe(24);
    expect((await listStockMovements(p.id))[0]).toMatchObject({
      reason: "correction",
      delta: 24,
      note: "Stock initial",
    });
    await expect(deleteProduct(p.id)).rejects.toMatchObject({ code: "PRODUCT_HAS_STOCK_HISTORY" });
    const q = await createProduct({ name: "Eau", categoryId: drinks.id, costCents: 0, priceCents: 100 }, admin);
    expect(q.stockQuantity).toBeNull();
    await deleteProduct(q.id);
  });

  it("journal en ajout seul : UPDATE et DELETE refusés par la base", async () => {
    const { coca } = await makeCatalog();
    await setStockTracking({ productId: coca.id, enabled: true, initial: 2 }, admin);
    await expect(db.execute(sql`UPDATE stock_movements SET delta = 99`)).rejects.toThrow();
    await expect(db.execute(sql`DELETE FROM stock_movements`)).rejects.toThrow();
  });

  it("stock bas : produits suivis et actifs au seuil ou en dessous ; seuil 0 = désactivé", async () => {
    const { coca, gaufre, biere } = await makeCatalog();
    await setStockTracking({ productId: coca.id, enabled: true, initial: 2 }, admin);
    await setStockTracking({ productId: gaufre.id, enabled: true, initial: 50 }, admin);
    await setStockTracking({ productId: biere.id, enabled: true, initial: 0 }, admin);
    expect((await lowStockProducts(5)).map((p) => p.name)).toEqual(["Bière 25 cl", "Coca-Cola 33 cl"]);
    expect(await lowStockProducts(0)).toEqual([]);
  });
});

describe("stock : vente", () => {
  it("la vente décrémente le stock suivi et trace le mouvement lié à la transaction", async () => {
    const { coca, gaufre } = await makeCatalog();
    const { cardId } = await makeCard(admin, 1000);
    await setStockTracking({ productId: coca.id, enabled: true, initial: 5 }, admin);
    const res = await sell(
      {
        cardId,
        items: [
          { productId: coca.id, quantity: 2 },
          { productId: gaufre.id, quantity: 1 },
        ],
      },
      op(admin),
    );
    expect(await stockOf(coca.id)).toBe(3);
    expect(await stockOf(gaufre.id)).toBeNull(); // non suivi : inchangé
    const [m] = await db.select().from(stockMovements).where(eq(stockMovements.reason, "sale"));
    expect(m).toMatchObject({ productId: coca.id, delta: -2, quantityAfter: 3, transactionId: res.transactionId });
    expect(await verifyStock()).toEqual([]);
  });

  it("stock insuffisant → OUT_OF_STOCK nommant le produit ; rien n'est débité ni décrémenté", async () => {
    const { coca, gaufre } = await makeCatalog();
    const { cardId } = await makeCard(admin, 1000);
    await setStockTracking({ productId: coca.id, enabled: true, initial: 1 }, admin);
    await setStockTracking({ productId: gaufre.id, enabled: true, initial: 5 }, admin);
    const err = await sell(
      {
        cardId,
        items: [
          { productId: gaufre.id, quantity: 1 },
          { productId: coca.id, quantity: 2 },
        ],
      },
      op(admin),
    ).catch((e) => e);
    expect(err).toMatchObject({ code: "OUT_OF_STOCK", details: { available: 1 } });
    expect(err.message).toContain("Coca-Cola 33 cl");
    expect(await stockOf(coca.id)).toBe(1);
    expect(await stockOf(gaufre.id)).toBe(5);
    expect(await balanceOf(cardId)).toBe(1000);
    expect(await db.select().from(transactions).where(eq(transactions.type, "sale"))).toHaveLength(0);
  });

  it("épuisé → message « épuisé »", async () => {
    const { coca } = await makeCatalog();
    const { cardId } = await makeCard(admin, 1000);
    await setStockTracking({ productId: coca.id, enabled: true, initial: 0 }, admin);
    const err = await sell({ cardId, items: [{ productId: coca.id, quantity: 1 }] }, op(admin)).catch((e) => e);
    expect(err.message).toBe("« Coca-Cola 33 cl » est épuisé.");
  });

  it("solde insuffisant → le stock n'est pas décrémenté", async () => {
    const { coca } = await makeCatalog();
    const { cardId } = await makeCard(admin, 100);
    await setStockTracking({ productId: coca.id, enabled: true, initial: 5 }, admin);
    await expect(sell({ cardId, items: [{ productId: coca.id, quantity: 1 }] }, op(admin))).rejects.toMatchObject({
      code: "INSUFFICIENT_BALANCE",
    });
    expect(await stockOf(coca.id)).toBe(5);
  });

  it("idempotence : le rejeu d'une vente ne décrémente pas deux fois", async () => {
    const { coca } = await makeCatalog();
    const { cardId } = await makeCard(admin, 1000);
    await setStockTracking({ productId: coca.id, enabled: true, initial: 5 }, admin);
    const ctx = op(admin);
    const input = { cardId, items: [{ productId: coca.id, quantity: 2 }] };
    const [a, b] = await Promise.all([sell(input, ctx), sell(input, ctx)]);
    expect(a.transactionId).toBe(b.transactionId);
    await sell(input, ctx);
    expect(await stockOf(coca.id)).toBe(3);
    expect(await db.select().from(stockMovements).where(eq(stockMovements.reason, "sale"))).toHaveLength(1);
  });

  it("concurrence : 6 caisses vendent le dernier article en même temps → une seule vente passe", async () => {
    const { coca } = await makeCatalog();
    await setStockTracking({ productId: coca.id, enabled: true, initial: 1 }, admin);
    const cardIds = [];
    for (let i = 0; i < 6; i++) cardIds.push((await makeCard(admin, 1000)).cardId);
    const results = await Promise.allSettled(
      cardIds.map((cardId) => sell({ cardId, items: [{ productId: coca.id, quantity: 1 }] }, op(admin))),
    );
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const rejected = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");
    expect(rejected.every((r) => r.reason.code === "OUT_OF_STOCK")).toBe(true);
    expect(await stockOf(coca.id)).toBe(0);
    expect(await verifyStock()).toEqual([]);
  });

  it("concurrence : deux produits dans un ordre inverse ne s'interbloquent pas", async () => {
    const { coca, gaufre } = await makeCatalog();
    await setStockTracking({ productId: coca.id, enabled: true, initial: 20 }, admin);
    await setStockTracking({ productId: gaufre.id, enabled: true, initial: 20 }, admin);
    const jobs = [];
    for (let i = 0; i < 10; i++) {
      const { cardId } = await makeCard(admin, 1000);
      const items =
        i % 2
          ? [
              { productId: coca.id, quantity: 1 },
              { productId: gaufre.id, quantity: 1 },
            ]
          : [
              { productId: gaufre.id, quantity: 1 },
              { productId: coca.id, quantity: 1 },
            ];
      jobs.push(sell({ cardId, items }, op(admin)));
    }
    const results = await Promise.allSettled(jobs);
    expect(results.every((r) => r.status === "fulfilled")).toBe(true);
    expect(await stockOf(coca.id)).toBe(10);
    expect(await stockOf(gaufre.id)).toBe(10);
  });
});
