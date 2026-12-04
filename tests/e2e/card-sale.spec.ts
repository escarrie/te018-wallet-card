import { expect, type Page, test } from "@playwright/test";
import { insertCard, randomUid, sql, uniqueNumber } from "./db";

/** Simule un lecteur USB (frappe très rapide + Entrée). */
async function usbScan(page: Page, text: string) {
  await page
    .locator("body")
    .click({ position: { x: 1, y: 1 } })
    .catch(() => {});
  await page.keyboard.type(text, { delay: 0 });
  await page.keyboard.press("Enter");
}

const wizard = (page: Page) => page.getByTestId("card-wizard");

test.describe("vente d'une carte", () => {
  test("après une vente, scanner une autre carte lance le bon parcours", async ({ page }) => {
    const uid = randomUid();
    const number = uniqueNumber();
    const next = randomUid();
    await page.goto("/cards/new");
    await page.waitForTimeout(500);
    await usbScan(page, uid);
    await page.getByLabel("Numéro gravé sur la carte").fill(String(number));
    await page.getByRole("button", { name: "Continuer" }).click();
    await page.getByLabel("Prénom").fill("Léo");
    await page.getByLabel("Nom", { exact: true }).fill("Martin");
    await page.getByRole("button", { name: "Continuer" }).click();
    await page.getByRole("button", { name: /^Continuer · carte/ }).click();
    await page.getByRole("button", { name: "Continuer" }).click();
    await page.getByLabel(/J'ai reçu/).check();
    await page.getByRole("button", { name: "Valider la vente" }).click();
    await expect(page.getByText("vendue")).toBeVisible();
    await expect(page.getByTestId("scanner-listener")).toBeAttached();
    await usbScan(page, next);
    await expect(page).toHaveURL(new RegExp(`/cards/new\\?uid=${next}$`));
    // Nouvelle vente vierge : rien ne reste de la précédente.
    await expect(wizard(page)).toHaveAttribute("data-step", "2");
    await expect(page.getByLabel("Numéro gravé sur la carte")).not.toHaveValue(String(number));
  });

  test("totem seul : identité validée en direct, gravure = totem, le scan affiche le totem à la vente", async ({
    page,
  }) => {
    const uid = randomUid();
    const number = uniqueNumber();
    const totem = `Renard${Date.now() % 100000}`;
    await page.goto("/cards/new");
    await page.waitForTimeout(500);
    await usbScan(page, uid);
    await page.getByLabel("Numéro gravé sur la carte").fill(String(number));
    await page.getByRole("button", { name: "Continuer" }).click();

    // 6.3 : formulaire vide → « Continuer » désactivé ; prénom sans nom → erreur FR en direct.
    await expect(page.getByText("Nom et prénom, totem, ou les deux")).toBeVisible();
    const next = page.getByRole("button", { name: "Continuer" });
    await expect(next).toBeDisabled();
    await page.getByLabel("Prénom").fill("Léo");
    await expect(page.getByText("Le nom est obligatoire avec le prénom")).toBeVisible();
    await expect(next).toBeDisabled();
    await page.getByLabel("Prénom").fill("");
    await page.getByLabel("Totem").fill(totem);
    await expect(next).toBeEnabled();
    await next.click();

    // 6.4 : la gravure proposée est le totem.
    await page.getByRole("radio", { name: /Carte gravée/ }).click();
    await expect(page.getByLabel("Texte à graver")).toHaveValue(totem.slice(0, 20));
    await page.getByRole("radio", { name: /Carte standard/ }).click();
    await page.getByRole("button", { name: /^Continuer · carte/ }).click();
    await page.getByRole("button", { name: "Continuer" }).click();
    await expect(page.getByText(`« ${totem} »`).first()).toBeVisible();
    await page.getByLabel(/J'ai reçu/).check();
    await page.getByRole("button", { name: "Valider la vente" }).click();
    await expect(page.getByText(`Remettez la carte à ${totem}`)).toBeVisible();

    const [row] = await sql<{ first_name: string | null; last_name: string | null; totem: string }[]>`
      SELECT m.first_name, m.last_name, m.totem FROM cards c JOIN members m ON m.id = c.member_id WHERE c.uid = ${uid}`;
    expect(row).toEqual({ first_name: null, last_name: null, totem });

    // Scan de la carte : l'écran de vente affiche le totem.
    await usbScan(page, uid);
    await expect(page).toHaveURL(/\/cards\/[0-9a-f-]+\/sell/);
    await expect(page.getByText(totem).filter({ visible: true }).first()).toBeVisible();
  });

  test("carte gravée + 10 € → 3 lignes, solde 10,00 € ; double validation = une seule carte", async ({ page }) => {
    const uid = randomUid();
    const number = uniqueNumber();
    await page.goto("/cards/new");
    await expect(wizard(page)).toHaveAttribute("data-step", "1");
    await usbScan(page, uid.toUpperCase());

    // 6.2 Numéro gravé
    await expect(wizard(page)).toHaveAttribute("data-step", "2");
    await expect(page.getByTestId("wizard-uid")).toContainText(uid.slice(0, 2).toUpperCase());
    await page.getByLabel("Numéro gravé sur la carte").fill(String(number));
    await expect(page.getByText("Numéro disponible")).toBeVisible();
    await page.getByRole("button", { name: "Continuer" }).click();

    // 6.3 Jeune + parent (téléphone invalide d'abord)
    await page.getByLabel("Prénom").fill("Inès");
    await page.getByLabel("Nom", { exact: true }).fill("Lambert");
    // Une carte peut être liée à plusieurs sections.
    await page.getByRole("button", { name: "Louveteaux" }).click();
    await page.getByRole("button", { name: "Staff d'Unité" }).click();
    await expect(page.getByRole("button", { name: "Louveteaux" })).toHaveAttribute("aria-pressed", "true");
    await page.getByLabel("Nom du parent").fill("Claire Lambert");
    await page.getByLabel("Téléphone").fill("123");
    await page.getByRole("button", { name: "Continuer" }).click();
    await expect(page.getByText("Numéro de téléphone belge invalide")).toBeVisible();
    await page.getByLabel("Téléphone").fill("0478 25 61 90");
    await page.getByRole("button", { name: "Continuer" }).click();

    // 6.4 Gravure (pré-remplie avec le nom)
    await page.getByRole("radio", { name: /Carte gravée/ }).click();
    await expect(page.getByLabel("Texte à graver")).toHaveValue("Inès Lambert");
    await page.getByRole("button", { name: "Continuer · carte 5,00 €" }).click();

    // 6.5 Recharge initiale
    await page.getByRole("button", { name: "10 €", exact: true }).click();
    await expect(page.getByTestId("initial-topup")).toHaveText("10,00 €");
    await page.getByRole("button", { name: "Continuer" }).click();

    // 6.6 Encaissement
    await expect(page.getByTestId("checkout-total")).toHaveText("15,00 €");
    const validate = page.getByRole("button", { name: "Valider la vente" });
    await expect(validate).toBeDisabled();
    await page.getByLabel("J'ai reçu 15,00 € en espèces").check();
    await validate.dblclick();

    await expect(page.getByText(`vendue`)).toBeVisible();
    await expect(page.getByTestId("new-balance")).toHaveText("10,00 €");
    const cards = await sql<
      { id: string; balance_cents: number; engraved: boolean }[]
    >`SELECT id, balance_cents, engraved FROM cards WHERE number = ${number}`;
    expect(cards).toHaveLength(1);
    expect(cards[0]).toMatchObject({ balance_cents: 1000, engraved: true });
    const [member] = await sql<
      { sections: string[] }[]
    >`SELECT m.sections::text[] AS sections FROM members m JOIN cards c ON c.member_id = m.id WHERE c.number = ${number}`;
    expect(member.sections).toEqual(["louveteaux", "staff"]);
    const tx = await sql<
      { type: string; amount_cents: number }[]
    >`SELECT type, amount_cents FROM transactions WHERE card_id = ${cards[0].id} ORDER BY type`;
    expect(tx).toEqual([
      { type: "card_sale", amount_cents: 300 },
      { type: "engraving", amount_cents: 200 },
      { type: "topup", amount_cents: 1000 },
    ]);
  });

  test("numéro déjà utilisé et tag déjà actif : refusés", async ({ page }) => {
    const existing = await insertCard();
    await page.goto("/cards/new");
    await usbScan(page, existing.uid);
    await expect(page.getByRole("alert").filter({ hasText: "déjà la carte active" })).toBeVisible();

    await page.goto("/cards/new");
    await usbScan(page, randomUid());
    await page.getByLabel("Numéro gravé sur la carte").fill(String(existing.number));
    await expect(page.getByText("Numéro déjà utilisé par une autre carte")).toBeVisible();
    await expect(page.getByRole("button", { name: "Continuer" })).toBeDisabled();
  });

  test("depuis « carte inconnue » : l'UID est pré-rempli (étape 2)", async ({ page }) => {
    const uid = randomUid();
    await page.goto(`/cards/unknown?uid=${uid}`);
    await page.getByRole("link", { name: "Vendre une carte avec ce tag" }).click();
    await expect(wizard(page)).toHaveAttribute("data-step", "2");
  });

  test("revente d'une carte en stock : fiche, puis parcours à partir de l'étape 3", async ({ page }) => {
    const card = await insertCard({ status: "in_stock" });
    await page.goto(`/cards/${card.id}`);
    await expect(page.getByTestId("previous-holder")).toContainText("Aucun");
    await page.getByRole("link", { name: "Revendre cette carte" }).click();
    await expect(wizard(page)).toHaveAttribute("data-step", "3");
    await page.getByLabel("Prénom").fill("Noah");
    await page.getByLabel("Nom", { exact: true }).fill("Martin");
    await page.getByRole("button", { name: "Continuer" }).click();
    await page.getByRole("button", { name: /Continuer · carte/ }).click();
    await page.getByRole("button", { name: "Pas de recharge" }).click();
    await page.getByLabel(/J'ai reçu/).check();
    await page.getByRole("button", { name: "Valider la vente" }).click();
    await expect(page.getByTestId("new-balance")).toHaveText("0,00 €");
    const [row] = await sql<{ status: string }[]>`SELECT status FROM cards WHERE id = ${card.id}`;
    expect(row.status).toBe("active");
  });

  test("modifier le jeune depuis la fiche", async ({ page }) => {
    const [m] = await sql<
      { id: string }[]
    >`INSERT INTO members (first_name, last_name) VALUES ('Léo', 'Dubois') RETURNING id`;
    const [c] = await sql<
      { id: string }[]
    >`INSERT INTO cards (uid, number, status, member_id) VALUES (${randomUid()}, ${uniqueNumber()}, 'active', ${m.id}) RETURNING id`;
    await page.goto(`/cards/${c.id}/member`);
    await page.getByLabel("Totem").fill("Renard");
    await page.getByLabel("Téléphone").fill("+32 470 12 34 56");
    await page.getByRole("button", { name: "Enregistrer" }).click();
    await expect(page).toHaveURL(new RegExp(`/cards/${c.id}$`));
    const [row] = await sql<
      { totem: string; parent_phone: string }[]
    >`SELECT totem, parent_phone FROM members WHERE id = ${m.id}`;
    expect(row).toEqual({ totem: "Renard", parent_phone: "0470123456" });
  });
});
