import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { freshDb, makeCard, makeCatalog, op } from "../helpers/fixtures";
import { db } from "@/db";
import { activityProducts, products, transactionItems } from "@/db/schema";
import { catalogForActivity } from "@/server/queries/activities";
import { listProducts } from "@/server/queries/catalog";
import { getDashboard, sectionEarnings } from "@/server/queries/dashboard";
import {
  deleteProduct,
  mergeProducts,
  previewProductMerge,
  sellableProducts,
  updateProduct,
} from "@/server/services/catalog";
import { sell } from "@/server/services/sale";
import { updateSettings } from "@/server/services/settings";
import { setStockTracking, verifyStock } from "@/server/services/stock";

let admin: string;
beforeEach(async () => {
  admin = await freshDb();
});

const devMode = (on: boolean) => updateSettings({ developer_mode: on }, admin);
const row = async (id: string) => (await db.select().from(products).where(eq(products.id, id)))[0];

describe("mode développeur (plan 27)", () => {
  it("désactivé par défaut : la fusion est refusée côté serveur", async () => {
    const { coca, biere } = await makeCatalog();
    await expect(mergeProducts({ sourceId: biere.id, targetId: coca.id }, admin)).rejects.toMatchObject({
      code: "DEVELOPER_MODE_REQUIRED",
    });
    expect((await row(biere.id)).mergedIntoId).toBeNull();
  });
});

describe("fusion de produits (plan 27)", () => {
  beforeEach(() => devMode(true));

  it("nominal : activités, stock, source masquée, journal intact", async () => {
    const { coca, biere, bar } = await makeCatalog(); // bar : coca + gaufre
    // « Bière » est vendue dans le bar sous un autre nom puis fusionnée dans « Coca ».
    await db.insert(activityProducts).values({ activityId: bar.id, productId: biere.id });
    await setStockTracking({ productId: biere.id, enabled: true, initial: 4 }, admin);
    await setStockTracking({ productId: coca.id, enabled: true, initial: 10 }, admin);
    const { cardId } = await makeCard(admin, 2000);
    await sell({ cardId, activityId: bar.id, items: [{ productId: biere.id, quantity: 2 }] }, op(admin));
    const itemsBefore = await db.select().from(transactionItems);

    const preview = await previewProductMerge({ sourceId: biere.id, targetId: coca.id });
    expect(preview).toMatchObject({ salesLines: 1, salesQuantity: 2, activitiesAdded: 0, stockAfter: 12 });

    await mergeProducts({ sourceId: biere.id, targetId: coca.id }, admin);
    const src = await row(biere.id);
    expect(src).toMatchObject({ mergedIntoId: coca.id, active: false, stockQuantity: null });
    expect((await row(coca.id)).stockQuantity).toBe(12);
    expect(await verifyStock()).toEqual([]);
    // Le journal n'a pas bougé.
    expect(await db.select().from(transactionItems)).toEqual(itemsBefore);
    // Masqué du catalogue, de la vente et du formulaire d'activité.
    expect((await listProducts()).map((p) => p.name)).not.toContain("Bière 25 cl");
    expect((await sellableProducts()).map((r) => r.product.name)).not.toContain("Bière 25 cl");
    expect((await sellableProducts(bar.id)).map((r) => r.product.name).sort()).toEqual([
      "Coca-Cola 33 cl",
      "Gaufre de Liège",
    ]);
    const groups = await catalogForActivity([biere.id]);
    expect(groups.flatMap((g) => g.items.map((i) => i.name))).not.toContain("Bière 25 cl");
    expect(await db.select().from(activityProducts).where(eq(activityProducts.productId, biere.id))).toEqual([]);
  });

  it("rapports : meilleures ventes et gains par section sur la cible", async () => {
    const { coca, biere, drinks } = await makeCatalog();
    await updateProduct(coca.id, {
      name: coca.name,
      categoryId: drinks.id,
      costCents: coca.costCents,
      priceCents: coca.priceCents,
      sections: ["pionniers"],
    });
    const { cardId } = await makeCard(admin, 3000);
    await sell({ cardId, items: [{ productId: biere.id, quantity: 3 }] }, op(admin)); // 600 / 330
    await sell({ cardId, items: [{ productId: coca.id, quantity: 1 }] }, op(admin)); // 150 / 90
    await mergeProducts({ sourceId: biere.id, targetId: coca.id }, admin);
    const d = await getDashboard({ period: "all" });
    expect(d.top).toEqual([{ name: "Coca-Cola 33 cl", qty: 4, revenueCents: 750 }]);
    const pio = (await sectionEarnings({ period: "all" })).find((e) => e.beneficiary === "pionniers");
    expect(pio).toMatchObject({ revenueCents: 750, marginCents: 420 });
  });

  it("activités de la source transférées sans doublon ; sections réunies au choix", async () => {
    const { coca, gaufre, biere, bar, drinks } = await makeCatalog(); // bar : coca + gaufre
    await updateProduct(gaufre.id, {
      name: gaufre.name,
      categoryId: gaufre.categoryId,
      costCents: gaufre.costCents,
      priceCents: gaufre.priceCents,
      sections: ["baladins"],
    });
    await updateProduct(biere.id, {
      name: biere.name,
      categoryId: drinks.id,
      costCents: biere.costCents,
      priceCents: biere.priceCents,
      sections: ["pionniers"],
    });
    expect((await previewProductMerge({ sourceId: gaufre.id, targetId: biere.id })).activitiesAdded).toBe(1);
    await mergeProducts({ sourceId: gaufre.id, targetId: biere.id, sections: "union" }, admin);
    expect((await row(biere.id)).sections).toEqual(["baladins", "pionniers"]);
    const links = await db.select().from(activityProducts).where(eq(activityProducts.activityId, bar.id));
    expect(links.map((l) => l.productId).sort()).toEqual([coca.id, biere.id].sort());
  });

  it("chaîne A → B puis B → C : A pointe directement vers C", async () => {
    const { coca, biere, gaufre } = await makeCatalog();
    await mergeProducts({ sourceId: gaufre.id, targetId: biere.id }, admin);
    await mergeProducts({ sourceId: biere.id, targetId: coca.id }, admin);
    expect((await row(gaufre.id)).mergedIntoId).toBe(coca.id);
    expect((await row(biere.id)).mergedIntoId).toBe(coca.id);
  });

  it("refus : même produit, produit déjà fusionné, cible absorbante non supprimable", async () => {
    const { coca, biere, gaufre } = await makeCatalog();
    await expect(mergeProducts({ sourceId: coca.id, targetId: coca.id }, admin)).rejects.toMatchObject({
      code: "MERGE_SAME_PRODUCT",
    });
    await mergeProducts({ sourceId: biere.id, targetId: coca.id }, admin);
    await expect(mergeProducts({ sourceId: biere.id, targetId: gaufre.id }, admin)).rejects.toMatchObject({
      code: "PRODUCT_MERGED",
    });
    await expect(mergeProducts({ sourceId: gaufre.id, targetId: biere.id }, admin)).rejects.toMatchObject({
      code: "PRODUCT_MERGED",
    });
    await expect(deleteProduct(coca.id)).rejects.toMatchObject({ code: "PRODUCT_HAS_MERGED" });
    // La base refuse aussi un produit fusionné en lui-même.
    await expect(db.execute(sql`UPDATE products SET merged_into_id = id WHERE id = ${coca.id}`)).rejects.toThrow();
  });
});
