import { expect, type Page, test } from "@playwright/test";
import { insertCard, insertFundedCard, randomUid, sql, uniqueNumber } from "./db";

async function usbScan(page: Page, text: string) {
  await page
    .locator("body")
    .click({ position: { x: 1, y: 1 } })
    .catch(() => {});
  await page.keyboard.type(text, { delay: 0 });
  await page.keyboard.press("Enter");
}

test.describe("fin de vie d'une carte", () => {
  test("carte perdue 8,40 € : blocage, alerte, nouvelle carte 3 € et transfert gratuit", async ({ page }) => {
    const old = await insertFundedCard(840, { firstName: "Noah" });
    await page.goto(`/cards/${old.id}`);
    await page.getByRole("link", { name: "Perdue" }).click();
    await expect(page).toHaveURL(new RegExp(`/cards/${old.id}/block$`));
    await page.getByRole("radio", { name: "Perdue" }).click();
    await page.getByLabel("Précision (optionnel)").fill("grand jeu");
    await page.getByRole("button", { name: `Bloquer la carte #${String(old.number).padStart(3, "0")}` }).click();

    // Alerte « Carte bloquée » ; un nouveau scan de cette carte y renvoie aussi.
    await expect(page).toHaveURL(new RegExp(`/cards/${old.id}/blocked$`));
    await expect(page.getByRole("heading", { name: "Carte bloquée", level: 1 })).toBeVisible();
    await expect(page.getByTestId("recoverable-balance")).toHaveText("8,40 €");
    await page.goto(`/cards/${old.id}`);
    await expect(page).toHaveURL(new RegExp(`/cards/${old.id}/blocked$`));

    await page.getByRole("link", { name: "Nouvelle carte + transfert" }).click();
    await expect(page.getByTestId("replace-total")).toHaveText("3,00 €");
    await page.getByRole("button", { name: "Scanner la nouvelle carte" }).click();
    await usbScan(page, randomUid());
    await expect(page.getByTestId("replace-screen")).toHaveAttribute("data-phase", "confirm");
    const number = uniqueNumber();
    await page.getByLabel("Numéro gravé sur la nouvelle carte").fill(String(number));
    await expect(page.getByText("Numéro disponible")).toBeVisible();
    await page.getByLabel("J'ai reçu 3,00 € en espèces").check();
    await page.getByRole("button", { name: "Valider et transférer 8,40 €" }).dblclick();
    await expect(page.getByTestId("new-balance")).toHaveText("8,40 €");

    const [o] = await sql<
      { status: string; balance_cents: number }[]
    >`SELECT status, balance_cents FROM cards WHERE id = ${old.id}`;
    expect(o).toEqual({ status: "blocked", balance_cents: 0 });
    const newCards = await sql<
      { id: string; balance_cents: number }[]
    >`SELECT id, balance_cents FROM cards WHERE number = ${number}`;
    expect(newCards).toHaveLength(1);
    expect(newCards[0].balance_cents).toBe(840);
    const cash = await sql<
      { type: string; amount_cents: number }[]
    >`SELECT type, amount_cents FROM transactions WHERE card_id = ${newCards[0].id} AND payment_method = 'cash'`;
    expect(cash).toEqual([{ type: "card_sale", amount_cents: 300 }]);
  });

  test("transfert libre : destination saisie au numéro, montant partiel au pavé", async ({ page }) => {
    const src = await insertFundedCard(1000, { firstName: "Mila" });
    const dst = await insertFundedCard(0, { firstName: "Lou" });
    await page.goto(`/transfer?from=${src.id}`);
    await expect(page.getByTestId("transfer-screen")).toHaveAttribute("data-step", "2");
    // Même carte refusée
    await page.getByLabel("Saisir le numéro à la main").fill(String(src.number));
    await page.getByRole("button", { name: "Choisir" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "doivent être différentes" })).toBeVisible();
    await page.getByLabel("Saisir le numéro à la main").fill(String(dst.number));
    await page.getByRole("button", { name: "Choisir" }).click();
    await expect(page.getByTestId("transfer-screen")).toHaveAttribute("data-step", "3");
    await page.getByRole("radio", { name: /Autre montant/ }).click();
    for (const k of ["4", "Virgule", "5", "0"]) await page.getByRole("button", { name: k, exact: true }).click();
    await expect(page.getByTestId("transfer-amount")).toHaveText("4,50 €");
    await page.getByRole("button", { name: "Confirmer le transfert de 4,50 €" }).click();
    await expect(page.getByTestId("new-balance")).toHaveText("4,50 €");
    const rows = await sql<
      { id: string; balance_cents: number }[]
    >`SELECT id, balance_cents FROM cards WHERE id IN (${src.id}, ${dst.id})`;
    expect(Object.fromEntries(rows.map((r) => [r.id, r.balance_cents]))).toEqual({ [src.id]: 550, [dst.id]: 450 });
  });

  test("clôture : carte non gravée rendue, 13,50 € remboursés → 14,50 €, carte en stock", async ({ page }) => {
    const card = await insertFundedCard(1350);
    await page.goto(`/cards/${card.id}/close`);
    await page.getByRole("radio", { name: /Carte rendue/ }).click();
    await page.getByRole("radio", { name: "Rembourser au détenteur" }).click();
    await expect(page.getByTestId("close-total")).toHaveText("14,50 €");
    await page.getByRole("radio", { name: "Reverser à l'unité" }).click();
    await expect(page.getByTestId("close-total")).toHaveText("1,00 €");
    await page.getByRole("radio", { name: "Rembourser au détenteur" }).click();
    await page.getByRole("button", { name: "Confirmer · 14,50 € rendus" }).click();
    await expect(page).toHaveURL(new RegExp(`/cards/${card.id}$`));
    await expect(page.getByRole("link", { name: "Revendre cette carte" })).toBeVisible();
    await expect(page.getByTestId("previous-holder")).toContainText("Léo Dubois");
    const [row] = await sql<
      { status: string; balance_cents: number }[]
    >`SELECT status, balance_cents FROM cards WHERE id = ${card.id}`;
    expect(row).toEqual({ status: "in_stock", balance_cents: 0 });
  });

  test("départ de l'unité, solde reversé : membre désactivé", async ({ page }) => {
    const card = await insertFundedCard(500, { firstName: "Zoé" });
    await page.goto(`/cards/${card.id}/close`);
    await page.getByRole("radio", { name: /Départ de l'unité/ }).click();
    await page.getByRole("radio", { name: "Reverser à l'unité" }).click();
    await expect(page.getByTestId("close-total")).toHaveText("0,00 €");
    await page.getByRole("button", { name: "Confirmer la clôture" }).click();
    await expect(page).toHaveURL(new RegExp(`/cards/${card.id}$`));
    const [m] = await sql<
      { active: boolean }[]
    >`SELECT m.active FROM members m JOIN card_assignments a ON a.member_id = m.id WHERE a.card_id = ${card.id} UNION ALL SELECT m.active FROM members m WHERE m.first_name = 'Zoé' ORDER BY 1 LIMIT 1`;
    expect(m.active).toBe(false);
  });

  test("une carte en stock ne peut pas être source d'un transfert", async ({ page }) => {
    const stock = await insertCard({ status: "in_stock" });
    await page.goto("/transfer");
    await page.getByLabel("Saisir le numéro à la main").fill(String(stock.number));
    await page.getByRole("button", { name: "Choisir" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "active ou bloquée" })).toBeVisible();
  });
});
