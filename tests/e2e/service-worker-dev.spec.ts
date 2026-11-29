import { expect, test } from "@playwright/test";

// Les service workers exigent un contexte sécurisé : on atteint l'instance e2e via `localhost` (considéré sécurisé).
const target = new URL(process.env.E2E_BASE_URL ?? "http://app-e2e:3000");
test.use({
  baseURL: `http://localhost:${target.port || 80}`,
  storageState: { cookies: [], origins: [] },
  launchOptions: { args: [`--host-resolver-rules=MAP localhost ${target.hostname}`] },
});

// En dev, un service worker resté sur l'origine (image de prod lancée sur le même port) est désinstallé et ses caches vidés.
test("dev : un service worker existant est désinstallé et ses caches vidés", async ({ page }) => {
  await page.goto("/login");
  await page.evaluate(async () => {
    await navigator.serviceWorker.register("/sw.js", { scope: "/" });
    await navigator.serviceWorker.ready;
    await (await caches.open("shell-v1")).put("/_next/static/stale.js", new Response("périmé"));
  });
  await page.reload();
  await expect
    .poll(() => page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length), {
      timeout: 10_000,
    })
    .toBe(0);
  await expect.poll(() => page.evaluate(() => caches.keys())).toEqual([]);
});
