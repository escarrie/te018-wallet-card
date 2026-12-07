import { expect, type Page, test } from "@playwright/test";
import { sql } from "./db";

/** PC = maquettes *Desk (panneau latéral) ; mobile et tablette portrait = maquettes mobiles. */
const isDesk = () => test.info().project.name === "pc";
const uniq = (label: string) => `${label} ${test.info().project.name} ${Date.now() % 100000}`;

async function insertCategory(name: string, sortOrder = 900) {
  const [c] = await sql<
    { id: string }[]
  >`INSERT INTO categories (name, color, sort_order) VALUES (${name}, 'blue', ${sortOrder}) RETURNING id`;
  return c.id;
}

async function openCategoryEditor(page: Page, name?: string) {
  if (name) {
    if (isDesk())
      await page
        .locator(`[data-testid=category-row][data-name="${name}"]`)
        .getByRole("button", { name: "Modifier" })
        .click();
    else await page.getByRole("button", { name: `Modifier ${name}` }).click();
  } else if (isDesk()) await page.getByRole("button", { name: "+ Nouvelle catégorie" }).click();
  else await page.getByRole("button", { name: "Nouvelle catégorie" }).click();
  return page.getByTestId("category-editor").filter({ visible: true });
}

test.describe("catégories", () => {
  test("créer puis renommer une catégorie", async ({ page }) => {
    const name = uniq("Boissons");
    await page.goto("/categories");
    let editor = await openCategoryEditor(page);
    await editor.getByLabel("Nom").fill(name);
    await editor.getByRole("button", { name: "Vert" }).click();
    await editor.getByRole("button", { name: "Enregistrer" }).click();
    await expect(page.locator(`[data-testid=category-row][data-name="${name}"]`)).toBeVisible();

    editor = await openCategoryEditor(page, name);
    await editor.getByLabel("Nom").fill(`${name} fraîches`);
    await editor.getByRole("button", { name: "Enregistrer" }).click();
    await expect(page.locator(`[data-testid=category-row][data-name="${name} fraîches"]`)).toBeVisible();
  });

  test("suppression refusée tant que des produits y sont rattachés", async ({ page }) => {
    const name = uniq("Snacks");
    const id = await insertCategory(name);
    await sql`INSERT INTO products (category_id, name, price_cents) VALUES (${id}, 'Gaufre', 120)`;
    await page.goto("/categories");
    if (isDesk()) {
      const editor = await openCategoryEditor(page, name);
      await expect(editor.getByText("Suppression impossible")).toBeVisible();
      await expect(editor.getByRole("button", { name: "Supprimer" })).toBeDisabled();
    } else {
      await page.getByRole("button", { name: `Supprimer ${name}` }).click();
      await expect(page.getByText(`« ${name} » contient encore des produits`)).toBeVisible();
    }
    await sql`DELETE FROM products WHERE category_id = ${id}`;
    await page.reload();
    if (isDesk()) {
      const editor = await openCategoryEditor(page, name);
      await editor.getByRole("button", { name: "Supprimer" }).click();
    } else {
      await page.getByRole("button", { name: `Supprimer ${name}` }).click();
      await page.getByRole("dialog").getByRole("button", { name: "Supprimer" }).click();
    }
    await expect(page.locator(`[data-testid=category-row][data-name="${name}"]`)).toHaveCount(0);
  });

  test("réordonner au clavier (glisser-déposer accessible) enregistre l'ordre", async ({ page }) => {
    const a = uniq("Alpha");
    const b = uniq("Bravo");
    await insertCategory(a, 10_000);
    await insertCategory(b, 10_001);
    await page.goto("/categories");
    const handle = page.getByRole("button", { name: `Déplacer ${b}` });
    await handle.scrollIntoViewIfNeeded();
    await handle.focus();
    // dnd-kit : Espace = saisir, flèche = déplacer, Espace = déposer (laisser le temps à chaque étape).
    await page.keyboard.press("Space");
    await page.waitForTimeout(200);
    await page.keyboard.press("ArrowUp");
    await page.waitForTimeout(400);
    await page.keyboard.press("Space");
    await expect(page.getByText("Ordre des onglets enregistré")).toBeVisible();
    const rows = await sql<
      { name: string }[]
    >`SELECT name FROM categories WHERE name IN (${a}, ${b}) ORDER BY sort_order`;
    expect(rows.map((r) => r.name)).toEqual([b, a]);
  });
});

test.describe("produits", () => {
  test("affichage en cartes par défaut, bascule en liste mémorisée", async ({ page }) => {
    const cat = uniq("Snacks");
    const id = await insertCategory(cat, 0);
    const name = uniq("Gaufre");
    await sql`INSERT INTO products (category_id, name, price_cents) VALUES (${id}, ${name}, 120)`;
    await page.goto("/products");
    const toggle = page.getByRole("group", { name: "Affichage des produits" }).filter({ visible: true });
    const card = page.locator(`[data-testid=product-card][data-name="${name}"]`).filter({ visible: true });
    await expect(toggle.getByRole("button", { name: "Affichage en cartes" })).toHaveAttribute("aria-pressed", "true");
    await expect(card).toBeVisible();
    await expect(card).toContainText("1,20 €");

    await toggle.getByRole("button", { name: "Affichage en liste" }).click();
    await expect(card).toHaveCount(0);
    await expect(page.getByText(name, { exact: true }).filter({ visible: true }).first()).toBeVisible();

    await page.reload();
    await expect(toggle.getByRole("button", { name: "Affichage en liste" })).toHaveAttribute("aria-pressed", "true");
    await expect(card).toHaveCount(0);

    // Retour aux cartes : la carte ouvre la fiche (mobile) ou le panneau d'édition (PC).
    await toggle.getByRole("button", { name: "Affichage en cartes" }).click();
    await card.getByText(name, { exact: true }).click();
    if (isDesk()) await expect(page.getByRole("heading", { name: `Modifier · ${name}` })).toBeVisible();
    else await expect(page).toHaveURL(/\/products\/[0-9a-f-]+$/);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test("créer un produit : marge en direct, photo, puis désactivation", async ({ page }) => {
    const cat = uniq("Boissons");
    await insertCategory(cat, 0);
    const name = uniq("Coca");
    await page.goto("/products");
    if (isDesk()) await page.getByRole("button", { name: "+ Nouveau produit" }).click();
    else await page.getByRole("link", { name: "Ajouter" }).click();
    const form = page.getByTestId("product-form").filter({ visible: true });
    await form.getByLabel("Nom").fill(name);
    await form.getByLabel("Catégorie").selectOption({ label: cat });
    await form.getByLabel("Coût d'achat").fill("0,65");
    await form.getByLabel("Prix de vente").fill("1,50");
    await expect(form.getByTestId("margin")).toContainText("0,85 € · 57 %");
    const png = await page.screenshot({ clip: { x: 0, y: 0, width: 40, height: 40 } });
    await form.getByLabel("Photo du produit").setInputFiles({ name: "coca.png", mimeType: "image/png", buffer: png });
    await form.getByRole("button", { name: "Enregistrer" }).click();
    await expect(page.getByText("Produit créé")).toBeVisible();
    await expect(page).toHaveURL(/\/products$/);
    const [row] = await sql<
      { image_url: string | null; price_cents: number; cost_cents: number }[]
    >`SELECT image_url, price_cents, cost_cents FROM products WHERE name = ${name}`;
    expect(row).toMatchObject({ price_cents: 150, cost_cents: 65 });
    expect(row.image_url).toMatch(/products\/.+\.webp$/);

    // Désactivation : le produit est masqué de la vente (filtre « Inactifs »).
    await page.getByRole("switch", { name: isDesk() ? `Actif : ${name}` : `Produit actif : ${name}` }).click();
    await expect(page.getByText(`${name} : masqué de la vente`)).toBeVisible();
    await page.getByRole("button", { name: "Inactifs" }).filter({ visible: true }).click();
    await expect(page.getByText(name).filter({ visible: true }).first()).toBeVisible();
    const [after] = await sql<{ active: boolean }[]>`SELECT active FROM products WHERE name = ${name}`;
    expect(after.active).toBe(false);
  });

  test("prix invalide → message d'erreur", async ({ page }) => {
    await insertCategory(uniq("Cat"), 0);
    await page.goto(isDesk() ? "/products" : "/products/new");
    if (isDesk()) await page.getByRole("button", { name: "+ Nouveau produit" }).click();
    const form = page.getByTestId("product-form").filter({ visible: true });
    await form.getByLabel("Nom").fill(uniq("Produit"));
    await form.getByLabel("Prix de vente").fill("abc");
    await form.getByRole("button", { name: "Enregistrer" }).click();
    await expect(form.getByText("Prix de vente invalide")).toBeVisible();
  });
});

test.describe("paramètres", () => {
  test("modifier le prix de la carte et la péremption", async ({ page }) => {
    await page.goto("/settings");
    await page.getByLabel("Prix de la carte").fill("3,50");
    await expect(page.getByTestId("engraved-total")).toContainText("5,50 € au total");
    await page.getByRole("button", { name: "Augmenter : Expiration après" }).click();
    await expect(page.getByRole("group", { name: "Expiration après" })).toContainText("3 ans");
    await page.getByRole("button", { name: "Enregistrer les paramètres" }).click();
    await expect(page.getByText("Paramètres enregistrés")).toBeVisible();
    const rows = await sql<
      { key: string; value: number }[]
    >`SELECT key, value FROM settings WHERE key IN ('card_price_cents', 'expiry_months') ORDER BY key`;
    expect(rows).toEqual([
      { key: "card_price_cents", value: 350 },
      { key: "expiry_months", value: 36 },
    ]);
    // Remise aux valeurs par défaut pour les autres tests.
    await sql`UPDATE settings SET value = '300'::jsonb WHERE key = 'card_price_cents'`;
    await sql`UPDATE settings SET value = '24'::jsonb WHERE key = 'expiry_months'`;
  });

  test("coût d'achat d'une carte : aperçu de la marge et enregistrement", async ({ page }) => {
    await page.goto("/settings");
    await page.getByLabel("Coût d'achat d'une carte").fill("1,20");
    await expect(page.getByTestId("card-margin")).toContainText("1,80 € · gravée 3,80 €");
    await page.getByRole("button", { name: "Enregistrer les paramètres" }).click();
    await expect(page.getByText("Paramètres enregistrés")).toBeVisible();
    const [row] = await sql<{ value: number }[]>`SELECT value FROM settings WHERE key = 'card_cost_cents'`;
    expect(row.value).toBe(120);
    await sql`UPDATE settings SET value = '0'::jsonb WHERE key = 'card_cost_cents'`;
  });

  test("mise en page tablette / PC (maquette TabParametres)", async ({ page }, info) => {
    await page.goto("/settings");
    const panel = page.getByTestId("context-panel");
    if (info.project.name === "pc") {
      await expect(panel).toBeVisible();
      await expect(panel).toContainText("Une modification ne s'applique qu'aux ventes et échéances futures.");
    } else {
      await expect(panel).toBeHidden();
    }
    // Champs montant à largeur fixe, quel que soit l'écran.
    const box = await page.getByLabel("Prix de la carte").locator("..").boundingBox();
    expect(Math.round(box?.width ?? 0)).toBe(104);
  });

  test("mon compte : mot de passe actuel vérifié", async ({ page }) => {
    await page.goto("/settings");
    await page.getByLabel("Mot de passe actuel").fill("pas-le-bon-mot-de-passe");
    await page.getByLabel("Nouveau mot de passe").fill("un-nouveau-mdp-2026");
    await page.getByLabel("Confirmation").fill("un-nouveau-mdp-2026");
    await page.getByRole("button", { name: "Changer le mot de passe" }).click();
    await expect(page.getByText("Mot de passe actuel incorrect")).toBeVisible();
    await expect(
      page.getByRole("region", { name: "Mon compte" }).getByRole("button", { name: "Se déconnecter" }),
    ).toBeVisible();
  });
});
