import { expect, test } from "@playwright/test";

test.describe("PWA", () => {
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

  test("logo de l'unité : hors de /icons/ (cache d'abord du service worker), image chargée", async ({ page }) => {
    await page.goto("/");
    const logo = page.getByRole("img", { name: "Logo de l'unité TE018" }).filter({ visible: true }).first();
    await expect(logo).toHaveAttribute("src", /^\/brand\/logo-te018-(192|512)\.png$/);
    await expect.poll(() => logo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  });

  test("favicon et icônes : un seul lien favicon, versionné ; icônes renommées (plan 35)", async ({
    page,
    request,
  }) => {
    await page.goto("/");
    const favicon = page.locator('link[rel="icon"]');
    await expect(favicon).toHaveCount(1);
    await expect(favicon).toHaveAttribute("href", /^\/favicon\.ico\?.+/);
    // Les anciens noms (déjà en cache sur les appareils) ne doivent plus être référencés.
    for (const old of ["/icons/icon-192.png", "/icons/apple-touch-icon.png"])
      expect((await request.get(old)).status()).toBe(404);
    expect((await request.get("/apple-touch-icon.png")).headers()["content-type"]).toBe("image/png");
  });

  test("méta iOS", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute("href", "/icons/unite-apple-180.png");
    await expect(
      page.locator('meta[name="mobile-web-app-capable"], meta[name="apple-mobile-web-app-capable"]').first(),
    ).toHaveAttribute("content", "yes");
  });
});
