import { beforeEach, describe, expect, it } from "vitest";
import { freshDb } from "../helpers/fixtures";
import { catalogForActivity, getActivity, listActivitiesWithProducts } from "@/server/queries/activities";
import { saveActivity, setActivityOpen } from "@/server/services/activities";
import { createCategory, createProduct, sellableProducts, setProductActive } from "@/server/services/catalog";

beforeEach(async () => {
  await freshDb();
});

async function catalog() {
  const drinks = await createCategory({ name: "Boissons" });
  const snacks = await createCategory({ name: "Snacks" });
  const coca = await createProduct({ name: "Coca", categoryId: drinks.id, costCents: 60, priceCents: 150 });
  const biere = await createProduct({ name: "Bière", categoryId: drinks.id, costCents: 90, priceCents: 200 });
  const gaufre = await createProduct({ name: "Gaufre", categoryId: snacks.id, costCents: 50, priceCents: 120 });
  return { coca, biere, gaufre };
}

describe("activités", () => {
  it("deux activités voient chacune leurs produits", async () => {
    const { coca, biere, gaufre } = await catalog();
    const pio = await saveActivity(null, {
      name: "Bar Pio",
      sections: [{ section: "pionniers", shareBp: 10_000 }],
      isOpen: true,
      productIds: [biere.id, gaufre.id],
    });
    const ecl = await saveActivity(null, {
      name: "Bar Éclaireurs",
      sections: [{ section: "eclaireurs", shareBp: 10_000 }],
      isOpen: true,
      productIds: [coca.id, gaufre.id, coca.id],
    });
    expect((await sellableProducts(pio.id)).map((r) => r.product.name)).toEqual(["Bière", "Gaufre"]);
    expect((await sellableProducts(ecl.id)).map((r) => r.product.name)).toEqual(["Coca", "Gaufre"]);
    // Un produit désactivé disparaît de la vente de l'activité.
    await setProductActive(gaufre.id, false);
    expect((await sellableProducts(pio.id)).map((r) => r.product.name)).toEqual(["Bière"]);
  });

  it("modification : nom, statut, remplacement des produits", async () => {
    const { coca, biere } = await catalog();
    const a = await saveActivity(null, { name: "Souper", startsOn: "2027-03-14", productIds: [coca.id] });
    await saveActivity(a.id, { name: "Souper d'unité", startsOn: "2027-03-14", isOpen: false, productIds: [biere.id] });
    expect(await getActivity(a.id)).toMatchObject({
      name: "Souper d'unité",
      isOpen: false,
      startsOn: "2027-03-14",
      productIds: [biere.id],
    });
    await setActivityOpen(a.id, true);
    const [row] = await listActivitiesWithProducts();
    expect(row).toMatchObject({ isOpen: true, productNames: ["Bière"] });
  });

  it("validation : nom obligatoire, date et produit valides", async () => {
    await expect(saveActivity(null, { name: " " })).rejects.toThrow();
    await expect(saveActivity(null, { name: "X", startsOn: "14/12/2026" })).rejects.toThrow();
    await expect(
      saveActivity(null, { name: "X", productIds: ["00000000-0000-4000-8000-000000000000"] }),
    ).rejects.toMatchObject({ code: "PRODUCT_NOT_FOUND" });
    await expect(saveActivity("00000000-0000-4000-8000-000000000000", { name: "X" })).rejects.toMatchObject({
      code: "ACTIVITY_NOT_FOUND",
    });
  });

  it("catalogue groupé : produits inactifs masqués sauf s'ils sont déjà rattachés", async () => {
    const { biere } = await catalog();
    await setProductActive(biere.id, false);
    expect((await catalogForActivity()).flatMap((g) => g.items.map((i) => i.name))).toEqual(["Coca", "Gaufre"]);
    expect((await catalogForActivity([biere.id])).map((g) => [g.name, g.items.map((i) => i.name)])).toEqual([
      ["Boissons", ["Bière", "Coca"]],
      ["Snacks", ["Gaufre"]],
    ]);
  });
});
