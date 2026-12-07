import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { freshDb, makeCard, op } from "../helpers/fixtures";
import { db } from "@/db";
import { activities, activityProducts, categories, products, transactionItems } from "@/db/schema";
import { listCategoriesWithCounts, listProducts } from "@/server/queries/catalog";
import {
  createCategory,
  createProduct,
  deleteCategory,
  deleteProduct,
  reorderCategories,
  sellableProducts,
  setProductActive,
  updateCategory,
  updateProduct,
} from "@/server/services/catalog";
import { sell } from "@/server/services/sale";
import { getSettings, updateSettings } from "@/server/services/settings";
import { toSquareWebp } from "@/server/storage";

let admin: string;
beforeEach(async () => {
  admin = await freshDb();
});

describe("catégories", () => {
  it("création en fin de liste, réordonnancement en une action", async () => {
    const a = await createCategory({ name: "Boissons", color: "blue" });
    const b = await createCategory({ name: "Snacks", color: "amber" });
    const c = await createCategory({ name: "Goodies", color: "violet" });
    expect((await listCategoriesWithCounts()).map((x) => x.name)).toEqual(["Boissons", "Snacks", "Goodies"]);
    await reorderCategories([c.id, a.id, b.id]);
    expect((await listCategoriesWithCounts()).map((x) => x.name)).toEqual(["Goodies", "Boissons", "Snacks"]);
  });

  it("validation : nom obligatoire, couleur de la palette", async () => {
    await expect(createCategory({ name: "  " })).rejects.toThrow();
    await expect(createCategory({ name: "X", color: "fuchsia" })).rejects.toThrow();
    const cat = await createCategory({ name: " Snacks " });
    expect(cat).toMatchObject({ name: "Snacks", color: "blue" });
    expect(await updateCategory(cat.id, { name: "Salé", color: "green" })).toMatchObject({
      name: "Salé",
      color: "green",
    });
  });

  it("suppression interdite si des produits y sont rattachés (même inactifs)", async () => {
    const cat = await createCategory({ name: "Boissons" });
    const p = await createProduct({ name: "Coca", categoryId: cat.id, costCents: 60, priceCents: 150 });
    await setProductActive(p.id, false);
    await expect(deleteCategory(cat.id)).rejects.toMatchObject({ code: "CATEGORY_NOT_EMPTY" });
    expect((await listCategoriesWithCounts())[0].productCount).toBe(1);
    await deleteProduct(p.id);
    await deleteCategory(cat.id);
    expect(await db.select().from(categories)).toHaveLength(0);
  });
});

describe("produits", () => {
  it("création avec activités, liste avec marge et activités", async () => {
    const cat = await createCategory({ name: "Boissons" });
    const [bar] = await db.insert(activities).values({ name: "Bar Pio", isOpen: true }).returning();
    const p = await createProduct({
      name: "Bière 25 cl",
      categoryId: cat.id,
      costCents: 90,
      priceCents: 200,
      activityIds: [bar.id],
    });
    const [row] = await listProducts();
    expect(row).toMatchObject({ id: p.id, categoryName: "Boissons", activityNames: ["Bar Pio"], sold: false });
    await updateProduct(p.id, {
      name: "Bière 25 cl",
      categoryId: cat.id,
      costCents: 90,
      priceCents: 220,
      activityIds: [],
    });
    expect(await db.select().from(activityProducts)).toHaveLength(0);
  });

  it("un produit désactivé disparaît de la vente mais reste dans l'historique", async () => {
    const cat = await createCategory({ name: "Boissons" });
    const p = await createProduct({ name: "Coca", categoryId: cat.id, costCents: 60, priceCents: 150 });
    const card = await makeCard(admin, 1000);
    const sale = await sell({ cardId: card.cardId, items: [{ productId: p.id, quantity: 1 }] }, op(admin));
    await setProductActive(p.id, false);
    expect(await sellableProducts()).toHaveLength(0);
    await expect(
      sell({ cardId: card.cardId, items: [{ productId: p.id, quantity: 1 }] }, op(admin)),
    ).rejects.toMatchObject({ code: "PRODUCT_UNAVAILABLE" });
    const items = await db
      .select()
      .from(transactionItems)
      .where(eq(transactionItems.transactionId, sale.transactionId));
    expect(items[0]).toMatchObject({ productName: "Coca", unitPriceCents: 150 });
    // Déjà vendu → suppression refusée.
    await expect(deleteProduct(p.id)).rejects.toMatchObject({ code: "PRODUCT_ALREADY_SOLD" });
    expect((await listProducts())[0].sold).toBe(true);
  });

  it("la vente suit l'ordre des catégories", async () => {
    const drinks = await createCategory({ name: "Boissons" });
    const snacks = await createCategory({ name: "Snacks" });
    await createProduct({ name: "Gaufre", categoryId: snacks.id, costCents: 50, priceCents: 120 });
    await createProduct({ name: "Coca", categoryId: drinks.id, costCents: 60, priceCents: 150 });
    expect((await sellableProducts()).map((r) => r.product.name)).toEqual(["Coca", "Gaufre"]);
    await reorderCategories([snacks.id, drinks.id]);
    expect((await sellableProducts()).map((r) => r.product.name)).toEqual(["Gaufre", "Coca"]);
  });

  it("sections : création, modification, normalisation, filtre ; un produit sans section est « Unité »", async () => {
    const cat = await createCategory({ name: "Boissons" });
    // Produit créé sans sections (comme un produit existant avant la migration) → [].
    const coca = await createProduct({ name: "Coca", categoryId: cat.id, costCents: 60, priceCents: 150 });
    expect(coca.sections).toEqual([]);
    const biere = await createProduct({
      name: "Bière",
      categoryId: cat.id,
      costCents: 90,
      priceCents: 200,
      sections: ["pionniers", "eclaireurs", "pionniers"],
    });
    expect(biere.sections).toEqual(["eclaireurs", "pionniers"]);
    const jus = await createProduct({
      name: "Jus",
      categoryId: cat.id,
      costCents: 40,
      priceCents: 100,
      sections: ["baladins"],
    });
    await expect(
      createProduct({ name: "X", categoryId: cat.id, costCents: 0, priceCents: 100, sections: ["scouts" as never] }),
    ).rejects.toThrow();

    const names = async (f: Parameters<typeof listProducts>[0]) => (await listProducts(f)).map((p) => p.name).sort();
    expect(await names({})).toEqual(["Bière", "Coca", "Jus"]);
    expect(await names({ section: "pionniers" })).toEqual(["Bière"]);
    expect(await names({ section: "pionniers", includeUnit: true })).toEqual(["Bière", "Coca"]);
    expect(await names({ section: "unit" })).toEqual(["Coca"]);
    expect(await names({ section: "staff" })).toEqual([]);
    expect((await listProducts({ section: "baladins" }))[0]).toMatchObject({ id: jus.id, sections: ["baladins"] });

    // Modification sans `sections` → inchangées ; avec [] → « Unité ».
    const base = { name: "Bière", categoryId: cat.id, costCents: 90, priceCents: 220 };
    expect((await updateProduct(biere.id, base)).sections).toEqual(["eclaireurs", "pionniers"]);
    expect((await updateProduct(biere.id, { ...base, sections: ["staff"] })).sections).toEqual(["staff"]);
    expect((await updateProduct(biere.id, { ...base, sections: [] })).sections).toEqual([]);

    // La section ne restreint pas la vente.
    expect((await sellableProducts()).map((r) => r.product.name).sort()).toEqual(["Bière", "Coca", "Jus"]);
  });

  it("refuse montants négatifs, catégorie inconnue", async () => {
    const cat = await createCategory({ name: "Boissons" });
    await expect(createProduct({ name: "X", categoryId: cat.id, costCents: -1, priceCents: 100 })).rejects.toThrow();
    await expect(
      createProduct({ name: "X", categoryId: "00000000-0000-4000-8000-000000000000", costCents: 0, priceCents: 100 }),
    ).rejects.toMatchObject({
      code: "CATEGORY_NOT_FOUND",
    });
    expect(await db.select().from(products)).toHaveLength(0);
  });
});

describe("paramètres", () => {
  it("changer le prix de la carte se reflète immédiatement dans la vente de carte", async () => {
    await updateSettings({ card_price_cents: 350, engraving_price_cents: 250 }, admin);
    expect(await getSettings()).toMatchObject({ card_price_cents: 350, engraving_price_cents: 250 });
    const card = await makeCard(admin, 0, { engraved: true });
    expect(card.totalCashCents).toBe(600);
    await expect(updateSettings({ expiry_months: 0 }, admin)).rejects.toThrow();
  });
});

describe("stockage photo", () => {
  it("redimensionne en carré 512×512 WebP, refuse un fichier non image", async () => {
    const sharp = (await import("sharp")).default;
    const png = await sharp({ create: { width: 800, height: 400, channels: 3, background: "#2647B5" } })
      .png()
      .toBuffer();
    const out = await toSquareWebp(png);
    const meta = await sharp(out).metadata();
    expect(meta).toMatchObject({ width: 512, height: 512, format: "webp" });
    await expect(toSquareWebp(Buffer.from("pas une image"))).rejects.toMatchObject({ code: "INVALID_IMAGE" });
  });
});
