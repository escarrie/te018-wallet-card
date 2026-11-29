import { expect, test } from "@playwright/test";
import { insertFundedCard } from "./db";

test.describe("actualisation en direct", () => {
  test("une opération faite par une autre caisse apparaît sans recharger la page", async ({ page }) => {
    await page.goto("/history");
    await expect(page.getByTestId("live-status")).toHaveAttribute("data-connected", "true");
    // Opération écrite directement en base, comme depuis une autre caisse.
    const card = await insertFundedCard(1234);
    const number = `#${String(card.number).padStart(3, "0")}`;
    await expect(
      page
        .getByText(new RegExp(`Recharge.*${number}`))
        .filter({ visible: true })
        .first(),
    ).toBeVisible({
      timeout: 15_000,
    });
  });

  test("le flux refuse une requête sans session", async ({ browser }) => {
    const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const res = await context.request.get("/api/live");
    expect(res.status()).toBe(401);
    await context.close();
  });
});
