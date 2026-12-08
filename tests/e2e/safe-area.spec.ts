import { expect, type Page, test } from "@playwright/test";
import { insertFundedCard } from "./db";

/**
 * Plan 31 : diagnostic de l'affichage sur téléphone (app installée sur iPhone).
 * Chromium ne simule pas `env(safe-area-inset-*)` : on force les variables CSS qui les relaient
 * (encoche 47 px, indicateur d'accueil 34 px, valeurs d'un iPhone 15).
 */
const TOP = 47;
const BOTTOM = 34;

test.skip(() => test.info().project.name !== "mobile", "zones sûres : téléphone uniquement");

async function simulateNotch(page: Page) {
  await page.addStyleTag({
    content: `:root { --safe-top: ${TOP}px !important; --safe-bottom: ${BOTTOM}px !important; }`,
  });
}

async function checkScreen(page: Page, path: string, { nav }: { nav: boolean }) {
  await page.goto(path);
  await simulateNotch(page);
  await page.evaluate(() => window.scrollTo(0, 0));

  // 1. Rien ne passe sous l'heure / la batterie.
  const firstTop = await page.evaluate(() => {
    const el = document.querySelector("main header, main h1, header, h1, main");
    return el!.getBoundingClientRect().top;
  });
  expect(firstTop, `${path} : en-tête sous l'encoche`).toBeGreaterThanOrEqual(TOP);

  // 2. Pas de défilement horizontal.
  // `scrollWidth` du document contre `clientWidth` : sur mobile, Chrome élargit `innerWidth` (dézoom)
  // dès qu'un élément sort de l'écran, même un libellé `sr-only` positionné hors d'une barre défilante.
  const overflow = await page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const culprits = [...document.body.querySelectorAll("*")]
      .filter((el) => !el.closest("nav[data-testid=bottom-nav]") && el.getBoundingClientRect().right > width + 0.5)
      .slice(-3)
      .map((el) => `${el.tagName.toLowerCase()}[${(el.getAttribute("class") ?? "").slice(0, 60)}]`);
    return { px: document.documentElement.scrollWidth - width, culprits };
  });
  expect(overflow.px, `${path} : débordement horizontal ${overflow.culprits.join(" | ")}`).toBeLessThanOrEqual(0);

  // 3. Bandeau opaque sous la barre d'état, de la hauteur de l'encoche.
  const cover = await page.evaluate(() => {
    const s = getComputedStyle(document.body, "::before");
    return { height: s.height, bg: s.backgroundColor };
  });
  expect(cover.height).toBe(`${TOP}px`);
  expect(cover.bg).not.toBe("rgba(0, 0, 0, 0)");

  const navEl = page.getByTestId("bottom-nav");
  if (!nav) {
    await expect(navEl).toHaveCount(0);
    return;
  }
  // 4. Barre du bas : onglets au-dessus de l'indicateur d'accueil, marges égales à gauche et à droite.
  const box = await page.evaluate(() => {
    const ul = document.querySelector("[data-testid=bottom-nav] ul")!;
    const items = [...ul.querySelectorAll("li")].map((li) => li.getBoundingClientRect());
    return {
      vh: window.innerHeight,
      vw: document.documentElement.clientWidth,
      navTop: document.querySelector("[data-testid=bottom-nav]")!.getBoundingClientRect().top,
      first: items[0],
      last: items.at(-1)!,
    };
  });
  expect(box.vh - box.last.bottom, "espace sous les onglets").toBeGreaterThanOrEqual(BOTTOM - 14);
  expect(Math.abs(box.first.left - (box.vw - box.last.right)), "marges latérales égales").toBeLessThanOrEqual(1);

  // 5. En bas de page, le contenu n'est pas caché sous la barre.
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  // Dernier bloc de l'écran : juste avant l'espaceur qui réserve la hauteur de la barre.
  const mainBottom = await page.evaluate(
    () =>
      document
        .querySelector("[data-testid=bottom-nav]")!
        .previousElementSibling!.previousElementSibling!.getBoundingClientRect().bottom,
  );
  expect(mainBottom, `${path} : contenu sous la barre du bas`).toBeLessThanOrEqual(box.navTop + 1);
}

test.describe("affichage téléphone : encoche et barre du bas", () => {
  for (const path of [
    "/",
    "/cards",
    "/activities",
    "/dashboard",
    "/history",
    "/products",
    "/categories",
    "/settings",
  ]) {
    test(`écran ${path}`, async ({ page }) => {
      await checkScreen(page, path, { nav: true });
    });
  }

  test("fiche carte, vente, recharge et scan", async ({ page }) => {
    const card = await insertFundedCard(1000);
    await checkScreen(page, `/cards/${card.id}`, { nav: true });
    await checkScreen(page, `/cards/${card.id}/topup`, { nav: false });
    await checkScreen(page, `/scan`, { nav: false });

    // Vente : le panier collé en bas laisse la place de l'indicateur d'accueil.
    await checkScreen(page, `/cards/${card.id}/sell`, { nav: false });
    const pad = await page.evaluate(
      () => getComputedStyle(document.querySelector("aside[aria-label=Panier]")!).paddingBottom,
    );
    expect(pad).toBe(`${20 + BOTTOM}px`);
  });

  test("écran de scan : barre d'état bleue", async ({ page }) => {
    await page.goto("/scan");
    const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(bg).toBe("rgb(27, 58, 143)");
  });
});
