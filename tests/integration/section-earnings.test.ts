import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { freshDb, makeCard, makeCatalog, op } from "../helpers/fixtures";
import { db } from "@/db";
import { activitySections } from "@/db/schema";
import { getActivity, listActivitiesWithProducts } from "@/server/queries/activities";
import { getDashboard, sectionEarnings } from "@/server/queries/dashboard";
import { saveActivity } from "@/server/services/activities";
import { createProduct, updateProduct } from "@/server/services/catalog";
import { sell } from "@/server/services/sale";

let admin: string;
beforeEach(async () => {
  admin = await freshDb();
});

const asMap = (rows: { beneficiary: string; revenueCents: number; marginCents: number }[]) =>
  Object.fromEntries(
    rows.filter((r) => r.revenueCents || r.marginCents).map((r) => [r.beneficiary, [r.revenueCents, r.marginCents]]),
  );

describe("activités multi-sections (plan 26)", () => {
  it("enregistre les parts, triées dans l'ordre de l'unité ; [] = Unité", async () => {
    const a = await saveActivity(null, {
      name: "Souper",
      sections: [
        { section: "eclaireurs", shareBp: 4000 },
        { section: "louveteaux", shareBp: 6000 },
      ],
    });
    expect((await getActivity(a.id))!.sections).toEqual([
      { section: "louveteaux", shareBp: 6000 },
      { section: "eclaireurs", shareBp: 4000 },
    ]);
    await saveActivity(a.id, { name: "Souper", sections: [] });
    expect((await getActivity(a.id))!.sections).toEqual([]);
    expect((await listActivitiesWithProducts())[0].sections).toEqual([]);
  });

  it("refuse plus de 100 % et une section en double", async () => {
    await expect(
      saveActivity(null, {
        name: "X",
        sections: [
          { section: "baladins", shareBp: 6000 },
          { section: "pionniers", shareBp: 5000 },
        ],
      }),
    ).rejects.toThrow(/100 %/);
    await expect(
      saveActivity(null, {
        name: "X",
        sections: [
          { section: "baladins", shareBp: 10 },
          { section: "baladins", shareBp: 10 },
        ],
      }),
    ).rejects.toThrow(/deux fois/);
  });

  it("parts stockées en points de base (activité Éclaireurs à 100 %)", async () => {
    const { bar } = await makeCatalog();
    expect(await db.select().from(activitySections).where(eq(activitySections.activityId, bar.id))).toEqual([
      { activityId: bar.id, section: "eclaireurs", shareBp: 10_000 },
    ]);
  });
});

describe("gains par section (plan 26)", () => {
  it("produit « Unité » dans une activité 60 / 40 ; vente sans activité → Unité", async () => {
    const { coca } = await makeCatalog(); // 1,50 € / coût 0,60 €
    const act = await saveActivity(null, {
      name: "Bar LOU-ÉCL",
      isOpen: true,
      sections: [
        { section: "louveteaux", shareBp: 6000 },
        { section: "eclaireurs", shareBp: 4000 },
      ],
      productIds: [coca.id],
    });
    const { cardId } = await makeCard(admin, 2000);
    await sell({ cardId, activityId: act.id, items: [{ productId: coca.id, quantity: 2 }] }, op(admin)); // 300 / 180
    await sell({ cardId, items: [{ productId: coca.id, quantity: 1 }] }, op(admin)); // 150 / 90 → Unité
    expect(asMap(await sectionEarnings({ period: "all" }))).toEqual({
      louveteaux: [180, 108],
      eclaireurs: [120, 72],
      unit: [150, 90],
    });
    // Filtre par activité.
    expect(asMap(await sectionEarnings({ period: "all", activityId: act.id }))).toEqual({
      louveteaux: [180, 108],
      eclaireurs: [120, 72],
    });
  });

  it("parts < 100 % → le reste à l'Unité ; arrondis exacts au centime", async () => {
    const { drinks } = await makeCatalog();
    const p = await createProduct({ name: "Sirop", categoryId: drinks.id, costCents: 0, priceCents: 100 });
    const act = await saveActivity(null, {
      name: "Kermesse",
      isOpen: true,
      sections: [
        { section: "baladins", shareBp: 3333 },
        { section: "pionniers", shareBp: 3333 },
      ],
      productIds: [p.id],
    });
    const { cardId } = await makeCard(admin, 2000);
    await sell({ cardId, activityId: act.id, items: [{ productId: p.id, quantity: 1 }] }, op(admin));
    const m = asMap(await sectionEarnings({ period: "all" }));
    expect(m).toEqual({ baladins: [33, 33], pionniers: [33, 33], unit: [34, 34] });
  });

  it("lier un produit à une section reclasse ses ventes passées, quelle que soit l'activité", async () => {
    const { coca, bar, drinks } = await makeCatalog(); // bar = Éclaireurs 100 %
    const { cardId } = await makeCard(admin, 2000);
    await sell({ cardId, activityId: bar.id, items: [{ productId: coca.id, quantity: 1 }] }, op(admin));
    expect(asMap(await sectionEarnings({ period: "all" }))).toEqual({ eclaireurs: [150, 90] });
    await updateProduct(coca.id, {
      name: coca.name,
      categoryId: drinks.id,
      costCents: coca.costCents,
      priceCents: coca.priceCents,
      sections: ["baladins"],
    });
    expect(asMap(await sectionEarnings({ period: "all" }))).toEqual({ baladins: [150, 90] });
    // Deux sections → parts égales.
    await updateProduct(coca.id, {
      name: coca.name,
      categoryId: drinks.id,
      costCents: coca.costCents,
      priceCents: coca.priceCents,
      sections: ["baladins", "pionniers"],
    });
    expect(asMap(await sectionEarnings({ period: "all" }))).toEqual({ baladins: [75, 45], pionniers: [75, 45] });
  });

  it("le total de l'encart = recettes produits du tableau de bord ; l'Unité reçoit les cartes", async () => {
    const { coca, gaufre, bar } = await makeCatalog();
    const { cardId } = await makeCard(admin, 3000, { engraved: true });
    await sell(
      {
        cardId,
        activityId: bar.id,
        items: [
          { productId: coca.id, quantity: 3 },
          { productId: gaufre.id, quantity: 2 },
        ],
      },
      op(admin),
    );
    await sell({ cardId, items: [{ productId: gaufre.id, quantity: 1 }] }, op(admin));
    const d = await getDashboard({ period: "all" });
    const sum = d.sections.products.reduce((a, r) => a + r.revenueCents, 0);
    const margin = d.sections.products.reduce((a, r) => a + r.marginCents, 0);
    expect(sum).toBe(d.products.itemsRevenueCents);
    expect(margin).toBe(d.products.marginCents);
    expect(d.sections.unitExtras.revenueCents).toBe(d.cardRevenue.totalCents + d.toUnit.totalCents);
    expect(d.sections.unitExtras.marginCents).toBe(d.cardRevenue.marginCents + d.toUnit.totalCents);
  });
});
