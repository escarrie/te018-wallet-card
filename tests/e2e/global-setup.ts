import { chromium, type FullConfig } from "@playwright/test";
import { mkdirSync } from "node:fs";
import postgres from "postgres";
import { seed } from "../../src/db/seed";
import { ADMIN } from "./constants";

/**
 * 1. Remet la base e2e à zéro (tables vidées + seed `admin` / `admin`).
 * 2. Première connexion : l'instance e2e impose le changement d'identifiants (comportement prod)
 *    → passe par /setup-account, puis enregistre la session pour les tests.
 */
export default async function globalSetup(config: FullConfig) {
  const url = process.env.E2E_DATABASE_URL;
  if (!url || !url.includes("_e2e")) throw new Error("E2E_DATABASE_URL doit pointer vers la base *_e2e");
  const sql = postgres(url, { max: 1, onnotice: () => {} });
  const tables = await sql<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename NOT LIKE '__drizzle%'`;
  if (tables.length) {
    await sql.unsafe(`TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(", ")} RESTART IDENTITY CASCADE`);
  }
  await sql.end();
  await seed(url);

  const baseURL = config.projects[0].use.baseURL!;
  const browser = await chromium.launch();
  const page = await browser.newPage({ baseURL });
  await page.goto("/login");
  await page.getByLabel("Identifiant").fill("admin");
  await page.getByLabel("Mot de passe", { exact: true }).fill("admin");
  await page.getByRole("button", { name: "Se connecter" }).click();
  await page.waitForURL("**/setup-account");
  await page.getByLabel("Adresse email").fill(ADMIN.email);
  await page.getByLabel("Nouveau mot de passe").fill(ADMIN.password);
  await page.getByLabel("Confirmation").fill(ADMIN.password);
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await page.waitForURL((u) => u.pathname === "/");
  mkdirSync("tests/e2e/.auth", { recursive: true });
  await page.context().storageState({ path: "tests/e2e/.auth/admin.json" });
  await browser.close();
}
