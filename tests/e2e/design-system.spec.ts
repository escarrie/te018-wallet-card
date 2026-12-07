import { expect, test } from "@playwright/test";

test.describe("design system & mise en page responsive", () => {
  test("le catalogue /dev/ui affiche les composants clés", async ({ page }) => {
    await page.goto("/dev/ui");
    await expect(page.getByText("Caisse de l'unité")).toBeVisible();
    await expect(page.getByTestId("amount-display").first()).toHaveText(/13,50\s€/);
    for (const label of ["Active", "Bloquée", "En stock", "Expirée"]) {
      await expect(page.locator(`[data-status]`, { hasText: new RegExp(`^${label}$`) }).first()).toBeVisible();
    }
    await expect(page.getByTestId("stepper-label")).toHaveText("Étape 4 sur 6 · Option gravure");
  });

  test("navigation et panneau de contexte selon la taille d'écran", async ({ page }, testInfo) => {
    await page.goto("/dev/ui");
    const nav = page.getByRole("navigation", { name: "Navigation principale" }).filter({ visible: true });
    const context = page.getByTestId("context-panel");
    if (testInfo.project.name === "mobile") {
      // Plan 23 : pas de SideNav, mais la barre de navigation du bas.
      await expect(nav).toHaveCount(1);
      await expect(nav).toHaveAttribute("data-testid", "bottom-nav");
      await expect(context).toBeHidden();
    } else if (testInfo.project.name === "tablette") {
      // Barre d'icônes : liens présents, libellés masqués visuellement, pas de panneau de contexte.
      await expect(nav).toBeVisible();
      await expect(nav.getByRole("link", { name: "Historique" })).toBeVisible();
      expect((await nav.boundingBox())!.width).toBeLessThan(100);
      await expect(context).toBeHidden();
    } else {
      await expect(nav).toBeVisible();
      expect(Math.round((await nav.boundingBox())!.width)).toBe(220);
      await expect(nav.getByText("Tableau de bord")).toBeVisible();
      await expect(context).toBeVisible();
      await expect(context.getByText("Option gravure")).toHaveAttribute("class", /primary-strong/);
      expect(Math.round((await context.boundingBox())!.width)).toBe(380);
    }
  });

  test("aucun débordement horizontal", async ({ page }) => {
    await page.goto("/dev/ui");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test("pavé numérique, montants rapides et aperçu de solde", async ({ page }) => {
    await page.goto("/dev/ui");
    await page.getByRole("button", { name: "20 €" }).click();
    await expect(page.getByText("+20,00 €")).toBeVisible();
    await expect(page.getByTestId("balance-after").nth(1)).toHaveText("Impossible");
    await page.getByRole("button", { name: "Effacer" }).click();
    await page.getByRole("button", { name: "Virgule" }).click();
    await page.getByRole("button", { name: "5", exact: true }).click();
    await expect(page.getByText("+2,5 €")).toBeVisible();
    await expect(page.getByTestId("balance-after").first()).toHaveText(/16,00\s€/);
    await expect(page.getByTestId("balance-after").nth(1)).toHaveText(/1,00\s€/);
  });

  test("cartes de choix (radio) et recherche par numéro", async ({ page }) => {
    await page.goto("/dev/ui");
    const std = page.getByRole("radio", { name: /Carte standard/ });
    await std.click();
    await expect(std).toHaveAttribute("aria-checked", "true");
    await expect(page.getByRole("radio", { name: /Carte gravée/ })).toHaveAttribute("aria-checked", "false");
    const search = page.getByLabel("Pas de NFC ? Recherche par numéro");
    await search.fill("abc");
    await page.getByRole("button", { name: "Ouvrir la carte" }).click();
    await expect(page.getByText("Saisissez le numéro gravé")).toBeVisible();
    await search.fill("#042");
    await page.getByRole("button", { name: "Ouvrir la carte" }).click();
    await expect(page.getByText("Recherche : #42")).toBeVisible();
  });

  test("hors connexion : bandeau visible puis masqué au retour du réseau", async ({ page, context }) => {
    await page.goto("/dev/ui");
    await expect(page.getByTestId("offline-banner")).toHaveCount(1); // exemple statique du catalogue
    await context.setOffline(true);
    await expect(page.getByTestId("offline-banner")).toHaveCount(2);
    await context.setOffline(false);
    await expect(page.getByTestId("offline-banner")).toHaveCount(1);
  });
});
