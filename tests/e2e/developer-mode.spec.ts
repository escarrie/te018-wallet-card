import { expect, test } from "@playwright/test";
import { insertFundedCard, sql } from "./db";

/** Plan 27 : mode développeur et fusion de produits. Le mode est global : on le remet à « off » après chaque test. */
const isDesk = () => test.info().project.name === "pc";
const uniq = (label: string) => `${label} ${test.info().project.name} ${Date.now() % 100000}`;

test.afterEach(async () => {
  await sql`UPDATE settings SET value = 'false'::jsonb WHERE key = 'developer_mode'`;
});

test.describe("mode développeur", () => {
  test("activer depuis Paramètres, fusionner deux produits, puis désactiver", async ({ page }) => {
    const cat = uniq("Boissons");
    const [c] = await sql<
      { id: string }[]
    >`INSERT INTO categories (name, color, sort_order) VALUES (${cat}, 'blue', 0) RETURNING id`;
    const keep = uniq("Coca-Cola");
    const dup = uniq("Coca doublon");
    const [k] = await sql<
      { id: string }[]
    >`INSERT INTO products (category_id, name, price_cents) VALUES (${c.id}, ${keep}, 150) RETURNING id`;
    const [d] = await sql<
      { id: string }[]
    >`INSERT INTO products (category_id, name, price_cents) VALUES (${c.id}, ${dup}, 150) RETURNING id`;
    // Une vente du doublon (le journal garde son nom).
    const card = await insertFundedCard(1000);
    const [t] = await sql<{ id: string }[]>`
      INSERT INTO transactions (card_id, type, amount_cents, balance_after_cents) VALUES (${card.id}, 'sale', -150, 850) RETURNING id`;
    await sql`INSERT INTO transaction_items (transaction_id, product_id, product_name, quantity, unit_price_cents, unit_cost_cents)
      VALUES (${t.id}, ${d.id}, ${dup}, 1, 150, 0)`;
    await sql`UPDATE cards SET balance_cents = 850 WHERE id = ${card.id}`;

    const openProduct = async (id: string, name: string) => {
      if (isDesk()) {
        await page.goto("/products");
        await page.getByRole("button", { name, exact: true }).click();
      } else await page.goto(`/products/${id}`);
      return page.getByTestId("product-form").filter({ visible: true });
    };

    // 1. Désactivé : pas de bouton de fusion, pas de bandeau.
    let form = await openProduct(d.id, dup);
    await expect(form.getByRole("button", { name: "Fusionner dans un autre produit…" })).toHaveCount(0);
    await expect(page.getByTestId("developer-banner")).toHaveCount(0);

    // 2. Activation dans Paramètres › Avancé.
    await page.goto("/settings");
    const adv = page.getByTestId("advanced-section");
    await adv.getByRole("switch", { name: "Mode développeur" }).click();
    await expect(page.getByText("Mode développeur activé")).toBeVisible();
    await expect(adv.getByTestId("developer-options")).toContainText("Fusion de produits");
    await expect(page.getByTestId("developer-banner")).toBeVisible();

    // 3. Fusion du doublon dans le bon produit.
    form = await openProduct(d.id, dup);
    await form.getByRole("button", { name: "Fusionner dans un autre produit…" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Rechercher le produit qui reste").fill(keep);
    await dialog.getByRole("button", { name: new RegExp(keep) }).click();
    const preview = dialog.getByTestId("merge-preview");
    await expect(preview).toContainText("1 ligne(s) de vente (1 article(s))");
    await preview.getByRole("button", { name: "Fusionner" }).click();
    await expect(page.getByText(`« ${dup} » fusionné dans « ${keep} »`)).toBeVisible();
    await expect(page).toHaveURL(/\/products$/);
    await expect(page.getByText(dup, { exact: true }).filter({ visible: true })).toHaveCount(0);
    const [src] = await sql<{ merged: string; active: boolean }[]>`
      SELECT merged_into_id AS merged, active FROM products WHERE id = ${d.id}`;
    expect(src).toEqual({ merged: k.id, active: false });

    // 4. Le journal garde le nom d'origine.
    const [item] = await sql<
      { name: string }[]
    >`SELECT product_name AS name FROM transaction_items WHERE transaction_id = ${t.id}`;
    expect(item.name).toBe(dup);

    // 5. Désactivation : le bouton et le bandeau disparaissent.
    await page.goto("/settings");
    await page.getByTestId("advanced-section").getByRole("switch", { name: "Mode développeur" }).click();
    await expect(page.getByText("Mode développeur désactivé")).toBeVisible();
    await expect(page.getByTestId("developer-banner")).toHaveCount(0);
    form = await openProduct(k.id, keep);
    await expect(form.getByRole("button", { name: "Fusionner dans un autre produit…" })).toHaveCount(0);
  });
});
