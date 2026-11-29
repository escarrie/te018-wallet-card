import { expect, test } from "@playwright/test";
import { insertCard, insertFundedCard } from "./db";

test.describe("liste des cartes", () => {
  test("navigation, recherche par numéro et par prénom, filtre par statut, ouverture d'une fiche", async ({
    page,
  }, info) => {
    const firstName = `Zebulon${Date.now()}`;
    const funded = await insertFundedCard(1350, { firstName });
    const blocked = await insertCard({ status: "blocked" });

    await page.goto("/");
    const nav =
      info.project.name === "mobile"
        ? page.getByRole("navigation", { name: "Raccourcis" })
        : page.getByRole("navigation", { name: "Navigation principale" });
    await nav.getByRole("link", { name: "Cartes" }).click();
    await expect(page).toHaveURL(/\/cards$/);
    await expect(page.getByRole("heading", { name: "Cartes", level: 1 })).toBeVisible();

    const search = page.getByRole("searchbox", { name: "Rechercher une carte" });
    await search.fill(`#${funded.number}`);
    await search.press("Enter");
    await expect(page).toHaveURL(/q=/);
    const rows = page.getByTestId("card-row");
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText("13,50 €");
    await expect(rows.first()).toContainText("Active");

    await page.goto(`/cards?q=${firstName}`);
    await expect(rows).toHaveCount(1);

    await page.goto("/cards");
    await page
      .getByRole("navigation", { name: "Filtrer par statut" })
      .getByRole("link", { name: /Bloquées/ })
      .click();
    await expect(page).toHaveURL(/status=blocked/);
    await expect(page.locator(`[data-testid="card-row"][data-number="${blocked.number}"]`)).toBeVisible();
    await expect(page.locator(`[data-testid="card-row"][data-number="${funded.number}"]`)).toHaveCount(0);

    await page.locator(`[data-testid="card-row"][data-number="${blocked.number}"]`).click();
    await expect(page).toHaveURL(new RegExp(`/cards/${blocked.id}/blocked$`));
  });

  test("recherche sans résultat", async ({ page }) => {
    await page.goto("/cards?q=aucun-detenteur-xyz");
    await expect(page.getByRole("heading", { name: "Aucune carte" })).toBeVisible();
  });
});
