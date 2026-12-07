import { expect, test } from "@playwright/test";
import { insertFundedCard } from "./db";

/** Plan 23 : barre de navigation du bas (mobile) et installation de la web app. */
const isMobile = () => test.info().project.name === "mobile";

test.describe("barre de navigation du bas", () => {
  test("mobile : onglets, « Plus », masquée sur un écran de tâche ; absente en tablette / PC", async ({ page }) => {
    await page.goto("/");
    const nav = page.getByTestId("bottom-nav");
    if (!isMobile()) {
      await expect(nav).toBeHidden();
      await expect(page.getByRole("link", { name: "Paramètres" }).first()).toBeVisible();
      return;
    }
    await expect(nav).toBeVisible();
    await expect(nav.getByRole("link", { name: "Caisse" })).toHaveAttribute("aria-current", "page");

    await nav.getByRole("link", { name: "Cartes" }).click();
    await expect(page).toHaveURL(/\/cards$/);
    await expect(nav.getByRole("link", { name: "Cartes" })).toHaveAttribute("aria-current", "page");

    await nav.getByRole("link", { name: "Tableau de bord" }).click();
    await expect(page).toHaveURL(/\/dashboard/);

    // « Plus » : Historique, puis l'onglet « Plus » est actif.
    await nav.getByRole("button", { name: "Plus" }).click();
    const sheet = page.getByRole("dialog", { name: "Plus" });
    await expect(sheet.getByRole("button", { name: "Se déconnecter" })).toBeVisible();
    await sheet.getByRole("link", { name: "Historique" }).click();
    await expect(page).toHaveURL(/\/history/);
    await expect(sheet).toBeHidden();
    await expect(nav.getByRole("button", { name: "Plus" })).toHaveAttribute("aria-current", "page");

    // Le dernier élément de la page n'est pas caché sous la barre.
    const navBox = (await nav.boundingBox())!;
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    const lastBottom = await page.evaluate(() => {
      const main = document.querySelector("main")!;
      return main.getBoundingClientRect().bottom;
    });
    expect(lastBottom).toBeLessThanOrEqual(navBox.y + 1);

    // Écran de tâche (vente de produits) : pas de barre.
    const card = await insertFundedCard(1000);
    await page.goto(`/cards/${card.id}/sell`);
    await expect(page.getByRole("heading").first()).toBeVisible();
    await expect(nav).toHaveCount(0);
  });
});

test.describe("installation de la web app", () => {
  test("bloc « Application » dans Paramètres, invite disponible puis acceptée", async ({ page }) => {
    await page.goto("/settings");
    const block = page.getByTestId("install-section");
    await expect(block.getByRole("heading", { name: "Application" })).toBeVisible();
    // Playwright (Chromium sans service worker en dev) : pas d'invite native.
    await expect(block.locator("[data-state=unsupported]")).toBeVisible();

    // Simule l'invite d'installation de Chrome.
    await page.evaluate(() => {
      const e = new Event("beforeinstallprompt") as Event & Record<string, unknown>;
      e.prompt = async () => {};
      e.userChoice = Promise.resolve({ outcome: "accepted" });
      window.dispatchEvent(e);
    });
    const install = block.getByRole("button", { name: "Installer l'application" });
    await expect(install).toBeVisible();
    await install.click();
    await expect(block.getByText("Application installée sur cet appareil")).toBeVisible();
  });
});
