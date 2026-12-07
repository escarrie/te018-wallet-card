import { expect, test } from "@playwright/test";
import { insertFundedCard, sql } from "./db";

/** Plan 25 : stock des produits (quantités). */
const isDesk = () => test.info().project.name === "pc";
const uniq = (label: string) => `${label} ${test.info().project.name} ${Date.now() % 100000}`;

test.describe("stock des produits", () => {
  test("créer un produit suivi (3), le vendre jusqu'à épuisement, réassort, alertes", async ({ page }) => {
    const cat = uniq("Snacks");
    await sql`INSERT INTO categories (name, color, sort_order) VALUES (${cat}, 'orange', 0)`;
    const name = uniq("Chips");

    // 1. Création avec « Suivre le stock » = 3.
    await page.goto("/products");
    if (isDesk()) await page.getByRole("button", { name: "+ Nouveau produit" }).click();
    else await page.getByRole("link", { name: "Ajouter" }).click();
    const form = page.getByTestId("product-form").filter({ visible: true });
    await form.getByLabel("Nom").fill(name);
    await form.getByLabel("Catégorie").selectOption({ label: cat });
    await form.getByLabel("Prix de vente").fill("1,00");
    await form.getByTestId("stock-new").getByRole("switch", { name: "Suivre le stock" }).click();
    await form.getByLabel("Quantité en stock").fill("3");
    await form.getByRole("button", { name: "Enregistrer" }).click();
    await expect(page.getByText("Produit créé")).toBeVisible();
    const [p] = await sql<
      { id: string; stock: number }[]
    >`SELECT id, stock_quantity AS stock FROM products WHERE name = ${name}`;
    expect(p.stock).toBe(3);

    // 2. Vente : plafonnée à 3, puis épuisé.
    const card = await insertFundedCard(1000);
    await page.goto(`/cards/${card.id}/sell`);
    const tile = page.locator(`[data-testid=sale-product][data-name="${name}"]`);
    await expect(tile.getByTestId("sale-stock")).toHaveText("Reste 3");
    const add = tile.getByRole("button", { name: `Ajouter ${name}` });
    for (let i = 0; i < 3; i++) await add.click();
    await expect(tile.getByTestId("sale-stock")).toHaveText("Reste 0");
    await expect(add).toBeDisabled();
    await page.getByRole("button", { name: "Encaisser 3,00 €" }).click();
    await expect(page.getByText("Paiement validé")).toBeVisible();
    await page.goto(`/cards/${card.id}/sell`);
    await expect(tile.getByTestId("sale-stock")).toHaveText("Épuisé");
    await expect(tile.getByRole("button", { name: `${name} (épuisé)` })).toBeDisabled();

    // 3. Tableau de bord : alerte « stock bas » → liste filtrée.
    await page.goto("/dashboard");
    const alert = page.getByTestId("low-stock");
    await expect(alert).toContainText(`${name} (épuisé)`);
    await alert.click();
    await expect(page).toHaveURL(/\/products\?stock=low/);
    await expect(page.getByRole("button", { name: "Stock bas" }).filter({ visible: true })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    const pill = page
      .locator(`[data-testid=stock-pill]`)
      .filter({ visible: true })
      .filter({ hasText: "Épuisé" })
      .first();
    await expect(pill).toBeVisible();

    // 4. Réassort de 5 depuis la fiche produit, puis historique.
    if (isDesk()) await page.getByRole("button", { name, exact: true }).click();
    else await page.goto(`/products/${p.id}`);
    const panel = page.getByTestId("stock-panel").filter({ visible: true });
    await expect(panel.getByTestId("stock-quantity")).toHaveText("0");
    await panel.getByRole("button", { name: "Réassort" }).click();
    const dialog = page.getByRole("dialog", { name: "Réassort" });
    await dialog.getByLabel("Quantité ajoutée").fill("5");
    await dialog.getByRole("button", { name: "Valider" }).click();
    await expect(page.getByText(`${name} : +5 en stock`)).toBeVisible();
    await expect(panel.getByTestId("stock-quantity")).toHaveText("5");

    // Inventaire : 4 comptés → écart −1.
    await panel.getByRole("button", { name: "Inventaire" }).click();
    const inv = page.getByRole("dialog", { name: "Inventaire" });
    await inv.getByLabel("Quantité").fill("4");
    await expect(inv.getByTestId("stock-delta")).toHaveText("Écart : −1");
    await inv.getByRole("button", { name: "Valider" }).click();
    await expect(panel.getByTestId("stock-quantity")).toHaveText("4");

    await panel.getByRole("button", { name: "Historique du stock" }).click();
    const history = page.getByTestId("stock-history");
    await expect(history.getByRole("listitem")).toHaveCount(4); // initial, vente, réassort, inventaire
    await expect(history.getByRole("listitem").first()).toContainText("Inventaire");
  });
});
