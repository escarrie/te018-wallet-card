import { expect, test } from "@playwright/test";

test.describe("PWA et mode caisse", () => {
  test("manifeste installable (plein écran, icônes 192/512 + maskable)", async ({ request }) => {
    const res = await request.get("/manifest.webmanifest");
    expect(res.status()).toBe(200);
    const m = await res.json();
    expect(m).toMatchObject({
      name: "Caisse TE018",
      start_url: "/",
      display: "standalone",
      theme_color: "#1B3A8F",
      background_color: "#F5F6F8",
    });
    expect(m.icons.map((i: { sizes: string; purpose: string }) => `${i.sizes}:${i.purpose}`)).toEqual([
      "192x192:any",
      "512x512:any",
      "512x512:maskable",
    ]);
    for (const icon of m.icons) expect((await request.get(icon.src)).headers()["content-type"]).toBe("image/png");
  });

  test("service worker : ne met en cache que le shell statique, jamais les POST", async ({ request }) => {
    const sw = await (await request.get("/sw.js")).text();
    expect(sw).toContain('req.method !== "GET"');
    expect(sw).toContain("/_next/static/");
    expect(sw).toContain('caches.match("/offline")');
  });

  test("page hors connexion accessible sans session", async ({ browser }) => {
    const ctx = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const page = await ctx.newPage();
    await page.goto("/offline");
    await expect(page.getByRole("heading", { name: "Pas de connexion" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Réessayer" })).toHaveAttribute("href", "/");
    await ctx.close();
  });

  test("méta iOS et bouton « Mode caisse »", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute("href", "/icons/apple-touch-icon.png");
    await expect(
      page.locator('meta[name="mobile-web-app-capable"], meta[name="apple-mobile-web-app-capable"]').first(),
    ).toHaveAttribute("content", "yes");
    const toggle = page
      .getByRole("button", { name: /Mode caisse/ })
      .filter({ visible: true })
      .first();
    await expect(toggle).toBeVisible();
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
  });
});
