import { expect, type Page, test } from "@playwright/test";
import { insertCard, insertFundedCard, insertActivityWithProducts, sql } from "./db";

const tag = () => `${test.info().project.name} ${Date.now() % 100000}`;

/** Choisit l'activité de l'appareil (cookie) depuis l'écran Activités. */
async function chooseActivity(page: Page, name: string) {
  await page.goto("/activities");
  await page
    .locator(`[data-testid=activity-card][data-name="${name}"]`)
    .getByRole("button", { name: "Vendre pour cette activité" })
    .click();
  await expect(page).toHaveURL(/\/$/);
}

test.describe("accueil", () => {
  test("scanner, recherche par numéro, raccourcis", async ({ page }) => {
    const card = await insertFundedCard(1350);
    await page.goto("/");
    await expect(page.getByTestId("scan-hero").filter({ visible: true })).toBeVisible();
    await page
      .getByLabel(/numéro/i)
      .filter({ visible: true })
      .fill(String(card.number));
    await page
      .getByRole("button", { name: /Ouvrir/ })
      .filter({ visible: true })
      .click();
    await expect(page).toHaveURL(new RegExp(`/cards/${card.id}$`));
    await page.goto("/");
    await expect(
      page
        .getByRole("navigation", { name: "Raccourcis" })
        .filter({ visible: true })
        .getByRole("link", { name: "Vendre une carte" }),
    ).toBeVisible();
  });
});

test.describe("fiche carte", () => {
  test("solde, détenteur, actions d'une carte active", async ({ page }) => {
    const card = await insertFundedCard(1350, { firstName: "Inès" });
    await page.goto(`/cards/${card.id}`);
    await expect(page.getByTestId("card-balance")).toHaveText("13,50 €");
    await expect(page.getByTestId("card-actions")).toBeVisible();
    await expect(page.getByRole("link", { name: "Vendre des produits" })).toBeVisible();
    await expect(page.getByTestId("recent-transactions")).toContainText("Recharge (espèces)");
  });

  test("carte expirée / en stock : aucune action de vente ni de recharge", async ({ page }) => {
    for (const status of ["expired", "in_stock", "returned"] as const) {
      const card = await insertCard({ status });
      await page.goto(`/cards/${card.id}`);
      await expect(page.getByTestId("card-detail")).toHaveAttribute("data-status", status);
      await expect(page.getByTestId("card-actions")).toHaveCount(0);
      // Le serveur refuse aussi : l'écran de vente renvoie vers la fiche.
      await page.goto(`/cards/${card.id}/sell`);
      await expect(page).toHaveURL(new RegExp(`/cards/${card.id}$`));
    }
  });

  test("expire bientôt : bandeau d'alerte", async ({ page }) => {
    const old = new Date(Date.now() - 22.5 * 30.44 * 86_400_000);
    const card = await insertFundedCard(640, { createdAt: old });
    await page.goto(`/cards/${card.id}`);
    await expect(page.getByRole("alert").filter({ hasText: "Expire dans" })).toContainText("seront reversés à l'unité");
  });

  test("hors connexion : bannière et boutons désactivés", async ({ page, context }) => {
    const card = await insertFundedCard(1350);
    await page.goto(`/cards/${card.id}`);
    await context.setOffline(true);
    await expect(page.getByTestId("offline-banner")).toBeVisible();
    await expect(page.getByTestId("card-actions")).toHaveAttribute("data-offline", "true");
    await expect(page.getByRole("button", { name: "Vendre des produits" })).toBeDisabled();
    await context.setOffline(false);
    await expect(page.getByRole("link", { name: "Vendre des produits" })).toBeVisible();
  });
});

test.describe("recharge / débit", () => {
  test("recharger 10 € puis débiter 2,50 €", async ({ page }) => {
    const card = await insertFundedCard(350);
    await page.goto(`/cards/${card.id}/topup`);
    await page.getByRole("button", { name: "10 €", exact: true }).click();
    await expect(page.getByTestId("balance-after")).toHaveText("13,50 €");
    await page.getByRole("button", { name: /Confirmer la recharge de 10,00/ }).click();
    await expect(page.getByText("Recharge effectuée")).toBeVisible();
    await expect(page.getByTestId("new-balance")).toHaveText("13,50 €");

    await page.goto(`/cards/${card.id}/topup?mode=debit`);
    for (const k of ["2", "Virgule", "5"]) await page.getByRole("button", { name: k, exact: true }).click();
    await page.getByRole("button", { name: "Cotisation activité" }).click();
    await page.getByRole("button", { name: /Confirmer le débit de 2,50/ }).click();
    await expect(page.getByTestId("new-balance")).toHaveText("11,00 €");
  });

  test("débit supérieur au solde : refusé", async ({ page }) => {
    const card = await insertFundedCard(300);
    await page.goto(`/cards/${card.id}/topup?mode=debit`);
    await page.getByRole("button", { name: "5 €", exact: true }).click();
    await expect(page.getByText("le solde ne peut pas devenir négatif")).toBeVisible();
    await expect(page.getByRole("button", { name: /Confirmer le débit/ })).toBeDisabled();
  });
});

test.describe("vente de produits", () => {
  test("scan → fiche → vente → succès ; double clic = une seule transaction", async ({ page }) => {
    const t = tag();
    const activity = `Bar ${t}`;
    await insertActivityWithProducts(activity, [
      { name: `Ice Tea ${t}`, priceCents: 150 },
      { name: `Gaufre ${t}`, priceCents: 120 },
    ]);
    const card = await insertFundedCard(1350);
    await chooseActivity(page, activity);
    await page.goto(`/cards/${card.id}`);
    await page.getByRole("link", { name: "Vendre des produits" }).click();
    await page.getByRole("button", { name: `Ajouter Ice Tea ${t}` }).click();
    await page.getByRole("button", { name: `Ajouter Gaufre ${t}` }).click();
    await expect(page.getByTestId("cart-total")).toHaveText("2,70 €");
    const pay = page.getByRole("button", { name: "Encaisser 2,70 €" });
    await pay.dblclick();
    await expect(page.getByText("Paiement validé")).toBeVisible();
    await expect(page.getByTestId("new-balance")).toHaveText("10,80 €");
    const rows = await sql<
      { n: number }[]
    >`SELECT count(*)::int AS n FROM transactions WHERE card_id = ${card.id} AND type = 'sale'`;
    expect(rows[0].n).toBe(1);
    const [act] = await sql<
      { name: string }[]
    >`SELECT a.name FROM transactions t JOIN activities a ON a.id = t.activity_id WHERE t.card_id = ${card.id} AND t.type = 'sale'`;
    expect(act.name).toBe(activity);
  });

  test("solde insuffisant : il manque X €, paiement bloqué", async ({ page }) => {
    const t = tag();
    const activity = `Souper ${t}`;
    await insertActivityWithProducts(activity, [{ name: `Badge ${t}`, priceCents: 200 }]);
    const card = await insertFundedCard(300);
    await chooseActivity(page, activity);
    await page.goto(`/cards/${card.id}/sell`);
    await page.getByRole("button", { name: `Ajouter Badge ${t}` }).click();
    await page.getByRole("button", { name: `Ajouter Badge ${t}` }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Solde insuffisant" })).toContainText("il manque 1,00 €");
    await expect(page.getByRole("button", { name: "Paiement impossible" })).toBeDisabled();
    await expect(page.getByRole("link", { name: "Recharger" })).toBeVisible();
  });
});

test.describe("carte inconnue", () => {
  test("affiche l'UID et propose de vendre une carte avec ce tag", async ({ page }) => {
    await page.goto("/cards/unknown?uid=04a35f2b7c6181");
    await expect(page.getByTestId("unknown-uid")).toHaveText("UID 04:A3:5F:2B:7C:61:81");
    await expect(page.getByRole("link", { name: "Vendre une carte avec ce tag" })).toHaveAttribute(
      "href",
      "/cards/new?uid=04a35f2b7c6181",
    );
  });
});
