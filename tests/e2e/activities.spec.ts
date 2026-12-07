import { expect, test } from "@playwright/test";
import { sql, insertActivityWithProducts } from "./db";

const uniq = (label: string) => `${label} ${test.info().project.name} ${Date.now() % 100000}`;

async function seedProducts() {
  const tag = uniq("Cat");
  const [cat] = await sql<{ id: string }[]>`INSERT INTO categories (name, sort_order) VALUES (${tag}, 0) RETURNING id`;
  const names = [uniq("Ice Tea"), uniq("Gaufre")];
  for (const n of names)
    await sql`INSERT INTO products (category_id, name, price_cents, cost_cents) VALUES (${cat.id}, ${n}, 150, 60)`;
  return names;
}

async function insertActivity(name: string, isOpen: boolean) {
  const [a] = await sql<
    { id: string }[]
  >`INSERT INTO activities (name, is_open) VALUES (${name}, ${isOpen}) RETURNING id`;
  await sql`INSERT INTO activity_sections (activity_id, section, share_bp) VALUES (${a.id}, 'eclaireurs', 10000)`;
  return a.id;
}

test.describe("activités", () => {
  test("créer une activité avec ses produits puis vendre pour elle", async ({ page }) => {
    const [iceTea, gaufre] = await seedProducts();
    const name = uniq("Bar Éclaireurs");
    await page.goto("/activities");
    await page.getByRole("link", { name: "Créer" }).click();
    const form = page.getByTestId("activity-form");
    await form.getByLabel("Nom de l'activité").fill(name);
    await form.getByTestId("activity-sections").getByRole("button", { name: "Éclaireurs" }).click();
    await form.getByLabel("Date").fill("2026-12-14");
    await form.getByRole("checkbox", { name: new RegExp(iceTea) }).click();
    await form.getByRole("checkbox", { name: new RegExp(gaufre) }).click();
    await expect(form.getByTestId("product-count")).toHaveText("2 produits");
    await form.getByRole("button", { name: "Enregistrer l'activité" }).click();

    await expect(page).toHaveURL(/\/activities$/);
    const card = page.locator(`[data-testid=activity-card][data-name="${name}"]`);
    await expect(card).toContainText("2 produits");
    await expect(card).toContainText("Éclaireurs");
    await expect(card).toContainText(iceTea);
    await card.getByRole("button", { name: "Vendre pour cette activité" }).click();

    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByTestId("current-activity").filter({ visible: true })).toContainText(name);
    await page.goto("/activities");
    await expect(card).toHaveAttribute("data-current", "true");
    await expect(card).toContainText("Activité en cours sur cet appareil");
  });

  test("deux appareils sur deux activités différentes", async ({ browser }) => {
    const a = uniq("Bar Pio");
    const b = uniq("Souper");
    await insertActivity(a, true);
    await insertActivity(b, true);
    const opts = {
      storageState: "tests/e2e/.auth/admin.json",
      viewport: test.info().project.use.viewport ?? undefined,
    };
    const phone1 = await (await browser.newContext(opts)).newPage();
    const phone2 = await (await browser.newContext(opts)).newPage();
    for (const [page, name] of [
      [phone1, a],
      [phone2, b],
    ] as const) {
      await page.goto("/activities");
      await page
        .locator(`[data-testid=activity-card][data-name="${name}"]`)
        .getByRole("button", { name: "Vendre pour cette activité" })
        .click();
      await expect(page.getByTestId("current-activity").filter({ visible: true })).toContainText(name);
    }
    await phone1.reload();
    await expect(phone1.getByTestId("current-activity").filter({ visible: true })).toContainText(a);
    await expect(phone2.getByTestId("current-activity").filter({ visible: true })).toContainText(b);
  });

  test("une activité fermée quitte le sélecteur, son historique reste consultable", async ({ page }) => {
    const name = uniq("Fancy-fair");
    const id = await insertActivity(name, true);
    await page.goto("/activities");
    await page
      .locator(`[data-testid=activity-card][data-name="${name}"]`)
      .getByRole("button", { name: "Vendre pour cette activité" })
      .click();
    await expect(page.getByTestId("current-activity").filter({ visible: true })).toContainText(name);

    await sql`UPDATE activities SET is_open = false WHERE id = ${id}`;
    await page.reload();
    await expect(page.getByTestId("current-activity").filter({ visible: true })).toContainText(
      "Aucune activité choisie",
    );
    await page.goto("/activities");
    await expect(page.locator(`[data-testid=activity-card][data-name="${name}"]`)).toHaveCount(0);
    const row = page.locator(`[data-testid=activity-other][data-name="${name}"]`);
    await expect(row).toContainText("Terminée");
    await row.click();
    await expect(page).toHaveURL(new RegExp(`/activities/${id}$`));
    await expect(page.getByLabel("Nom de l'activité")).toHaveValue(name);
  });

  test("retirer l'activité en cours avec le badge X rouge", async ({ page }) => {
    const name = `Bar retrait ${Date.now()}`;
    await insertActivityWithProducts(name, [{ name: "Sirop", priceCents: 100 }]);
    await page.goto("/activities");
    await page
      .locator(`[data-testid=activity-card][data-name="${name}"]`)
      .getByRole("button", { name: "Vendre pour cette activité" })
      .click();
    await expect(page).toHaveURL(/\/$/);
    const banner = page.getByTestId("current-activity").filter({ visible: true });
    await expect(banner).toContainText(name);
    await page
      .getByRole("button", { name: `Retirer l'activité en cours (${name})` })
      .filter({ visible: true })
      .click();
    await expect(banner).toContainText("Aucune activité choisie");
    await expect(page).toHaveURL(/\/$/);
  });
});
