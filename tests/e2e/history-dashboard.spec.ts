import { expect, type Page, test } from "@playwright/test";
import { insertActivityWithProducts, insertFundedCard, sql } from "./db";

/** Liste (mobile / tablette portrait) ou tableau (PC), selon la vue visible. */
const rows = (page: Page) =>
  page.locator("[data-testid=history-list], [data-testid=history-table]").filter({ visible: true });

test.describe("historique et tableau de bord", () => {
  test("historique d'une carte depuis la fiche, filtre par type et recherche", async ({ page }) => {
    const card = await insertFundedCard(1000, { firstName: "Héloïse" });
    await page.goto(`/cards/${card.id}`);
    await page.getByRole("link", { name: "Tout voir" }).click();
    await expect(page).toHaveURL(new RegExp(`/history\\?card=${card.id}`));
    const list = rows(page);
    await expect(list).toContainText("Recharge");
    await page.getByRole("link", { name: "Vente", exact: true }).click();
    await expect(page.getByText("Aucune transaction ne correspond à ces filtres.")).toBeVisible();

    await page.goto("/history?period=today");
    const search = page.getByRole("searchbox", { name: "Rechercher une carte" });
    await search.fill("Héloïse");
    await search.press("Enter");
    await expect(page).toHaveURL(/q=H%C3%A9lo%C3%AFse/);
    await expect(rows(page)).toContainText(`#${String(card.number).padStart(3, "0")}`);
  });

  test("détenteur identifié par son seul totem : recherche dans l'historique et export CSV", async ({ page }) => {
    const totem = `Hibou${Date.now()}`;
    const card = await insertFundedCard(800, { firstName: null, totem });
    await page.goto(`/history?period=today&q=${totem}`);
    await expect(rows(page)).toContainText(`#${String(card.number).padStart(3, "0")}`);
    // Le tableau (PC) affiche le nom court du détenteur : ici le totem.
    if ((page.viewportSize()?.width ?? 0) >= 1024) await expect(rows(page)).toContainText(totem);
    const res = await page.request.get(`/api/history/export?period=all&card=${card.id}`);
    const lines = (await res.text()).slice(1).trim().split("\r\n");
    expect(lines[1]).toContain(`;« ${totem} »;`);
  });

  test("bandeau de transactions suspectes et filtre « Suspectes uniquement »", async ({ page }) => {
    const card = await insertFundedCard(1000, { firstName: "Suspect" });
    for (let i = 0; i < 2; i++) {
      const balance = 1000 - 150 * (i + 1);
      await sql`INSERT INTO transactions (card_id, type, amount_cents, balance_after_cents, suspicious, created_at)
        VALUES (${card.id}, 'sale', -150, ${balance}, ${i === 1}, now() - ${`${4 - i * 4} seconds`}::interval)`;
    }
    await sql`UPDATE cards SET balance_cents = 700 WHERE id = ${card.id}`;
    await page.goto(`/history?card=${card.id}`);
    await expect(page.getByTestId("suspicious-banner")).toContainText("du même montant en 4 secondes");
    await page.getByRole("checkbox", { name: "Suspectes uniquement" }).filter({ visible: true }).click();
    await expect(page).toHaveURL(/suspect=1/);
    await expect(page.locator("[data-suspicious]").filter({ visible: true })).toHaveCount(1);
  });

  test("export CSV : BOM, séparateur ; et montants à virgule (filtres respectés)", async ({ page }) => {
    const card = await insertFundedCard(1050, { firstName: "Export" });
    await page.goto("/history");
    const res = await page.request.get(`/api/history/export?period=all&card=${card.id}`);
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toContain("text/csv");
    const body = await res.text();
    expect(body.charCodeAt(0)).toBe(0xfeff);
    const lines = body.slice(1).trim().split("\r\n");
    expect(lines[0]).toBe(
      "Date;Heure;Activité;Type;Carte;Détenteur;Produit;Quantité;Détail;Montant produit (EUR);Montant total (EUR);Solde carte après (EUR);Stock après",
    );
    expect(lines).toHaveLength(2);
    expect(lines[1]).toContain(";Recharge;");
    expect(lines[1]).toContain(";10,50;10,50;");
    expect(lines[1].split(";")).toHaveLength(13);
  });

  test("tableau de bord : indicateurs, filtre d'activité, vérification des soldes", async ({ page }) => {
    const { activityId, productIds } = await insertActivityWithProducts(`Bar dashboard ${Date.now()}`, [
      { name: "Limonade maison", priceCents: 250 },
    ]);
    const card = await insertFundedCard(1000);
    const [tx] = await sql<
      { id: string }[]
    >`INSERT INTO transactions (card_id, type, amount_cents, balance_after_cents, activity_id)
      VALUES (${card.id}, 'sale', -500, 500, ${activityId}) RETURNING id`;
    await sql`INSERT INTO transaction_items (transaction_id, product_id, product_name, quantity, unit_price_cents, unit_cost_cents)
      VALUES (${tx.id}, ${productIds[0]}, 'Limonade maison', 2, 250, 100)`;
    await sql`UPDATE cards SET balance_cents = 500 WHERE id = ${card.id}`;

    await page.goto(`/dashboard?period=today&activity=${activityId}`);
    await expect(page.getByTestId("kpi-revenue")).toHaveText("5,00 €");
    await expect(page.getByTestId("kpi-margin")).toHaveText("3,00 €");
    await expect(page.getByTestId("top-products")).toContainText("Limonade maison");
    await expect(page.getByTestId("card-statuses").getByRole("img")).toHaveAttribute("aria-label", /Actives/);

    await page.getByRole("combobox", { name: "Activité" }).selectOption("");
    await expect(page).not.toHaveURL(/activity=/);
    await page.getByRole("button", { name: "Vérifier les soldes" }).click();
    await expect(page.getByText(/cartes vérifiées|écart\(s\) sur/)).toBeVisible();
  });

  test("route cron : refusée sans le secret", async ({ request }) => {
    const res = await request.post("/api/cron/daily", { headers: { Authorization: "Bearer mauvais" } });
    expect(res.status()).toBe(401);
  });
});
