import { expect, test } from "@playwright/test";
import { insertFundedCard, sql } from "./db";

/** Plan 22 : produits liés aux sections et couleurs des sections. */
const isDesk = () => test.info().project.name === "pc";
const uniq = (label: string) => `${label} ${test.info().project.name} ${Date.now() % 100000}`;
const PIONNIERS = "rgb(200, 16, 46)"; // #C8102E
const BALADINS = "rgb(15, 34, 89)"; // #0F2259

test.describe("sections des produits", () => {
  test("lier un produit aux Pionniers, le filtrer, puis l'ajouter à une activité Pionniers", async ({ page }) => {
    const cat = uniq("Bar");
    const [c] = await sql<
      { id: string }[]
    >`INSERT INTO categories (name, color, sort_order) VALUES (${cat}, 'blue', 0) RETURNING id`;
    const other = uniq("Lait fraise");
    await sql`INSERT INTO products (category_id, name, price_cents, sections) VALUES (${c.id}, ${other}, 100, '{baladins}')`;
    const name = uniq("Bière Pio");

    // 1. Création du produit avec la section Pionniers (bouton bascule coloré).
    await page.goto("/products");
    if (isDesk()) await page.getByRole("button", { name: "+ Nouveau produit" }).click();
    else await page.getByRole("link", { name: "Ajouter" }).click();
    const form = page.getByTestId("product-form").filter({ visible: true });
    await form.getByLabel("Nom").fill(name);
    await form.getByLabel("Catégorie").selectOption({ label: cat });
    await form.getByLabel("Prix de vente").fill("2,00");
    const pio = form.getByTestId("product-sections").getByRole("button", { name: "Pionniers" });
    await expect(pio).toHaveAttribute("aria-pressed", "false");
    await pio.click();
    await expect(pio).toHaveAttribute("aria-pressed", "true");
    await expect(pio).toHaveCSS("background-color", PIONNIERS);
    await expect(pio).toHaveCSS("color", "rgb(255, 255, 255)");
    await form.getByRole("button", { name: "Enregistrer" }).click();
    await expect(page.getByText("Produit créé")).toBeVisible();
    const [row] = await sql<
      { sections: string[] }[]
    >`SELECT sections::text[] AS sections FROM products WHERE name = ${name}`;
    expect(row.sections).toEqual(["pionniers"]);

    // 2. Liste : pastille PIO pleine, filtre par section.
    await page.goto("/products");
    const filters = page.getByRole("group", { name: "Filtrer par section" }).filter({ visible: true });
    await filters.getByRole("button", { name: "Pionniers" }).click();
    await expect(filters.getByRole("button", { name: "Pionniers" })).toHaveCSS("background-color", PIONNIERS);
    await expect(page.getByText(name, { exact: true }).filter({ visible: true }).first()).toBeVisible();
    await expect(page.getByText(other, { exact: true }).filter({ visible: true })).toHaveCount(0);
    const badge = page.locator("[data-testid=section-badge][data-section=pionniers]").filter({ visible: true }).first();
    await expect(badge).toHaveCSS("background-color", PIONNIERS);
    await expect(badge).toHaveCSS("color", "rgb(255, 255, 255)");
    await filters.getByRole("button", { name: "Baladins" }).click();
    await expect(page.getByText(other, { exact: true }).filter({ visible: true }).first()).toBeVisible();
    await expect(
      page.locator("[data-testid=section-badge][data-section=baladins]").filter({ visible: true }).first(),
    ).toHaveCSS("background-color", BALADINS);
    await expect(page.getByText(name, { exact: true }).filter({ visible: true })).toHaveCount(0);

    // 3. Activité Pionniers : les produits de la section d'abord, ajoutés en un geste.
    await page.goto("/activities/new");
    const af = page.getByTestId("activity-form");
    await af.getByLabel("Nom de l'activité").fill(uniq("Bar Pio"));
    await af.getByTestId("activity-sections").getByRole("button", { name: "Pionniers" }).click();
    const featured = af.getByTestId("section-products");
    await expect(featured.getByRole("checkbox", { name: new RegExp(name) })).toBeVisible();
    await expect(featured.getByRole("checkbox", { name: new RegExp(other) })).toHaveCount(0);
    await featured.getByRole("button", { name: "Ajouter les produits de la section" }).click();
    await expect(af.getByRole("checkbox", { name: new RegExp(name) })).toHaveAttribute("aria-checked", "true");
    await expect(af.getByRole("checkbox", { name: new RegExp(other) })).toHaveAttribute("aria-checked", "false");
    await expect(featured.getByRole("button", { name: "Ajouter les produits de la section" })).toBeDisabled();
    await af.getByRole("button", { name: "Enregistrer l'activité" }).click();
    await expect(page).toHaveURL(/\/activities$/);
  });

  test("les pastilles de plusieurs sections passent à la ligne sans déborder", async ({ page }) => {
    const cat = uniq("Goodies");
    const [c] = await sql<
      { id: string }[]
    >`INSERT INTO categories (name, color, sort_order) VALUES (${cat}, 'blue', 0) RETURNING id`;
    const name = uniq("Foulard");
    await sql`INSERT INTO products (category_id, name, price_cents, sections)
      VALUES (${c.id}, ${name}, 800, '{baladins,louveteaux,eclaireurs,pionniers,iama,staff}')`;
    await page.goto("/products");
    await expect(page.getByText(name, { exact: true }).filter({ visible: true }).first()).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});

test.describe("gains par section (plan 26)", () => {
  test("activité Louveteaux + Éclaireurs à 60 / 40, vente, encart du tableau de bord et fiche activité", async ({
    page,
  }) => {
    const cat = uniq("Souper");
    const [c] = await sql<
      { id: string }[]
    >`INSERT INTO categories (name, color, sort_order) VALUES (${cat}, 'blue', 0) RETURNING id`;
    const dish = uniq("Spaghetti");
    await sql`INSERT INTO products (category_id, name, price_cents, cost_cents) VALUES (${c.id}, ${dish}, 1000, 400)`;
    const name = uniq("Souper LOU-ÉCL");

    // 1. Formulaire : deux sections → 50 / 50 automatique, saisie 60 / 40, puis contrôle > 100 %.
    await page.goto("/activities/new");
    const af = page.getByTestId("activity-form");
    await af.getByLabel("Nom de l'activité").fill(name);
    const box = af.getByTestId("activity-sections");
    await box.getByRole("button", { name: "Louveteaux" }).click();
    await box.getByRole("button", { name: "Éclaireurs" }).click();
    await expect(af.getByLabel("Part Louveteaux (%)")).toHaveValue("50");
    await expect(af.getByLabel("Part Éclaireurs (%)")).toHaveValue("50");
    await expect(af.getByTestId("unit-rest")).toContainText("0 %");
    await af.getByLabel("Part Louveteaux (%)").fill("70");
    await expect(af.getByTestId("unit-rest")).toContainText("-20 %");
    await af.getByRole("button", { name: "Enregistrer l'activité" }).click();
    await expect(box.getByText("Le total des pourcentages dépasse 100 %.")).toBeVisible();
    await af.getByLabel("Part Louveteaux (%)").fill("60");
    await af.getByLabel("Part Éclaireurs (%)").fill("40");
    await af.getByRole("checkbox", { name: new RegExp(dish) }).click();
    await af.getByRole("button", { name: "Enregistrer l'activité" }).click();
    await expect(page).toHaveURL(/\/activities$/);
    const card = page.locator(`[data-testid=activity-card][data-name="${name}"]`);
    await expect(card).toContainText("Louveteaux 60 % · Éclaireurs 40 %");
    await expect(card.getByTestId("section-badge")).toHaveAttribute("data-sections", "louveteaux eclaireurs");

    // 2. Vente pour cette activité (10,00 € dont 4,00 € de coût → marge 6,00 €).
    await card.getByRole("button", { name: "Vendre pour cette activité" }).click();
    await expect(page).toHaveURL(/\/$/);
    const holder = await insertFundedCard(2000);
    await page.goto(`/cards/${holder.id}/sell`);
    await page.getByRole("button", { name: `Ajouter ${dish}` }).click();
    await page.getByRole("button", { name: "Encaisser 10,00 €" }).click();
    await expect(page.getByText("Paiement validé")).toBeVisible();

    // 3. Fiche activité : 3,60 € aux Louveteaux, 2,40 € aux Éclaireurs.
    const [{ id }] = await sql<{ id: string }[]>`SELECT id FROM activities WHERE name = ${name}`;
    await page.goto(`/activities/${id}`);
    const recap = page.getByTestId("activity-earnings");
    await expect(recap.locator("[data-beneficiary=louveteaux]")).toContainText("3,60 €");
    await expect(recap.locator("[data-beneficiary=eclaireurs]")).toContainText("2,40 €");

    // 4. Tableau de bord filtré sur l'activité : même répartition, couleurs des sections.
    await page.goto(`/dashboard?activity=${id}&period=all`);
    const box2 = page.getByTestId("section-earnings");
    await expect(box2.locator("[data-beneficiary=louveteaux]").getByTestId("earning-margin")).toHaveText("3,60 €");
    await expect(box2.locator("[data-beneficiary=eclaireurs]").getByTestId("earning-margin")).toHaveText("2,40 €");
    await expect(box2.locator("[data-beneficiary=unit]")).toBeVisible();
    await expect(box2.locator("[data-beneficiary=louveteaux] [data-testid=section-badge]")).toHaveCSS(
      "background-color",
      "rgb(30, 107, 58)",
    );
  });
});
