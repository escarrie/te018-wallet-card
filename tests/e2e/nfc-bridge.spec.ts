import { expect, test } from "@playwright/test";
import { insertFundedCard, randomUid } from "./db";

test("l'Entrée d'un lecteur n'active pas le bouton qui a le focus", async ({ page }) => {
  const card = await insertFundedCard(1000);
  await page.goto(`/cards/${card.id}/topup`);
  await page.waitForLoadState("networkidle"); // après l'hydratation
  await page.evaluate(() => {
    const b = document.createElement("button");
    b.id = "probe";
    b.onclick = () => (b.dataset.clicks = String(Number(b.dataset.clicks ?? 0) + 1));
    document.body.append(b);
  });
  // Une Entrée humaine active bien le bouton.
  await page.locator("#probe").focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#probe")).toHaveAttribute("data-clicks", "1");
  await page.keyboard.type(randomUid(), { delay: 0 });
  await page.keyboard.press("Enter");
  await expect(page.locator("#probe")).toHaveAttribute("data-clicks", "1");
});

test("Paramètres : installateurs téléchargeables, réservés aux comptes connectés", async ({ page, browser }) => {
  await page.goto("/settings");
  const anon = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  for (const [os, magic] of [
    ["macOS", "xar!"],
    ["Windows", "MZ"],
  ]) {
    const href = await page.getByRole("link", { name: `Installer sur ${os}` }).getAttribute("href");
    const res = await page.request.get(href!);
    expect(res.status()).toBe(200);
    expect((await res.body()).subarray(0, magic.length).toString()).toBe(magic);
    const refused = await anon.request.get(href!, { maxRedirects: 0 });
    expect(refused.status()).toBe(307);
  }
  await anon.close();
});
