import { expect, type Page, test } from "@playwright/test";
import { insertCard, randomUid } from "./db";
import { appAlert } from "./helpers";

/** Simule un lecteur USB : frappe très rapide puis Entrée. */
async function usbScan(page: Page, text: string) {
  await page
    .locator("body")
    .click({ position: { x: 1, y: 1 } })
    .catch(() => {});
  await page.keyboard.type(text, { delay: 0 });
  await page.keyboard.press("Enter");
}

test.describe("scanner (lecteur USB clavier)", () => {
  test("carte inexistante → vente d'une carte, UID déjà rempli", async ({ page }) => {
    await page.goto("/scan");
    await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
    const uid = randomUid().toUpperCase();
    await usbScan(page, uid);
    await expect(page).toHaveURL(new RegExp(`/cards/new\\?uid=${uid.toLowerCase()}`));
  });

  test("carte active → vente ; carte en stock → fiche ; carte bloquée → alerte", async ({ page }) => {
    const active = await insertCard();
    const stock = await insertCard({ status: "in_stock" });
    const blocked = await insertCard({ status: "blocked" });
    await page.goto("/scan");
    await usbScan(page, active.uid.toUpperCase().match(/../g)!.join(":"));
    await expect(page).toHaveURL(new RegExp(`/cards/${active.id}/sell$`));
    await page.goto("/scan");
    await usbScan(page, stock.uid);
    await expect(page).toHaveURL(new RegExp(`/cards/${stock.id}$`));
    await page.goto("/scan");
    await usbScan(page, blocked.uid);
    await expect(page).toHaveURL(new RegExp(`/cards/${blocked.id}/blocked$`));
  });

  test("une frappe humaine ne déclenche pas de faux scan", async ({ page }) => {
    const card = await insertCard();
    await page.goto("/scan");
    await page
      .locator("body")
      .click({ position: { x: 1, y: 1 } })
      .catch(() => {});
    await page.keyboard.type(card.uid, { delay: 120 });
    await page.keyboard.press("Enter");
    await page.waitForTimeout(800);
    await expect(page).toHaveURL(/\/scan$/);
  });

  test("écoute permanente sur l'accueil caisse", async ({ page }) => {
    const card = await insertCard();
    await page.goto("/");
    await expect(page.getByTestId("scanner-listener")).toBeAttached();
    await usbScan(page, card.uid);
    await expect(page).toHaveURL(new RegExp(`/cards/${card.id}/sell$`));
  });

  test("accueil : scan avec le curseur dans le champ numéro", async ({ page }) => {
    const card = await insertCard();
    await page.goto("/");
    await page.waitForLoadState("load");
    await expect(page.getByTestId("scanner-listener")).toBeAttached();
    await page.waitForTimeout(500);
    const field = page.getByPlaceholder("042").filter({ visible: true });
    await field.focus();
    await page.keyboard.type(card.uid, { delay: 0 });
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(new RegExp(`/cards/${card.id}/sell$`));
  });

  test("accueil : carte inexistante → vente d'une carte", async ({ page }) => {
    const uid = randomUid();
    await page.goto("/");
    await page.waitForTimeout(500);
    await usbScan(page, uid);
    await expect(page).toHaveURL(new RegExp(`/cards/new\\?uid=${uid}$`));
  });

  for (const status of ["active", "in_stock", "blocked"] as const) {
    test(`depuis la page d'une carte (${status}) : scan d'une autre carte`, async ({ page }) => {
      const current = await insertCard({ status });
      const active = await insertCard();
      const stock = await insertCard({ status: "in_stock" });
      const blocked = await insertCard({ status: "blocked" });
      const unknown = randomUid();
      const cases: [string, RegExp][] = [
        [active.uid, new RegExp(`/cards/${active.id}/sell$`)],
        [stock.uid, new RegExp(`/cards/${stock.id}$`)],
        [blocked.uid, new RegExp(`/cards/${blocked.id}/blocked$`)],
        [unknown, new RegExp(`/cards/new\\?uid=${unknown}$`)],
      ];
      for (const [uid, url] of cases) {
        await page.goto(`/cards/${current.id}`);
        await expect(page.getByTestId("scanner-listener")).toBeAttached();
        await page.waitForTimeout(500);
        await usbScan(page, uid);
        await expect(page).toHaveURL(url);
      }
    });
  }

  test("une saisie dans un champ de recherche n'est pas interceptée", async ({ page }) => {
    const card = await insertCard();
    await page.goto("/scan");
    await page.getByRole("button", { name: "Saisir le numéro à la main" }).click();
    const field = page.getByLabel("Numéro de la carte");
    await field.click();
    await page.keyboard.type(card.uid, { delay: 0 });
    await expect(field).toHaveValue(card.uid);
  });
});

test.describe("saisie manuelle du numéro", () => {
  test("numéro existant → vente ; inconnu → message", async ({ page }) => {
    const card = await insertCard();
    await page.goto("/scan");
    await page.getByRole("button", { name: "Saisir le numéro à la main" }).click();
    await page.getByLabel("Numéro de la carte").fill("987654");
    await page.getByRole("button", { name: "Ouvrir" }).click();
    await expect(appAlert(page)).toContainText("introuvable");
    await page.getByLabel("Numéro de la carte").fill(`#${card.number}`);
    await page.getByRole("button", { name: "Ouvrir" }).click();
    await expect(page).toHaveURL(new RegExp(`/cards/${card.id}/sell$`));
  });

  test("/cards/find : redirection ou « carte introuvable »", async ({ page }) => {
    const card = await insertCard();
    await page.goto(`/cards/find?number=${card.number}`);
    await expect(page).toHaveURL(new RegExp(`/cards/${card.id}$`));
    await page.goto("/cards/find?number=999999");
    await expect(page.getByRole("heading", { name: "Carte #999999 introuvable" })).toBeVisible();
  });
});

test.describe("Web NFC (simulé)", () => {
  test("lecture NFC → vente de produits", async ({ page }) => {
    const card = await insertCard();
    const serial = card.uid.match(/../g)!.join(":");
    await page.addInitScript((serialNumber) => {
      class FakeNDEFReader extends EventTarget {
        async scan() {
          setTimeout(() => {
            const ev = new Event("reading") as Event & { serialNumber: string };
            ev.serialNumber = serialNumber;
            this.dispatchEvent(ev);
          }, 600);
        }
      }
      (window as unknown as { NDEFReader: unknown }).NDEFReader = FakeNDEFReader;
    }, serial);
    await page.goto("/scan");
    await expect(page.getByTestId("scan-screen")).toHaveAttribute("data-mode", "webnfc");
    await expect(page.getByText("NFC actif")).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`/cards/${card.id}/sell$`));
  });

  test("permission refusée → écran NFC indisponible avec explication", async ({ page }) => {
    await page.addInitScript(() => {
      class DeniedNDEFReader extends EventTarget {
        async scan() {
          throw new DOMException("refusé", "NotAllowedError");
        }
      }
      (window as unknown as { NDEFReader: unknown }).NDEFReader = DeniedNDEFReader;
    });
    await page.goto("/scan");
    await expect(page.getByTestId("nfc-unavailable")).toHaveAttribute("data-error", "permission-denied");
    await expect(page.getByRole("heading", { name: "Autorisation NFC refusée" })).toBeVisible();
    await page.getByRole("button", { name: "Réglages NFC" }).click();
    await expect(page.getByText("Utiliser le NFC")).toBeVisible();
  });

  test("NFC désactivé → message dédié", async ({ page }) => {
    await page.addInitScript(() => {
      class OffNDEFReader extends EventTarget {
        async scan() {
          throw new DOMException("off", "NotReadableError");
        }
      }
      (window as unknown as { NDEFReader: unknown }).NDEFReader = OffNDEFReader;
    });
    await page.goto("/scan");
    await expect(page.getByTestId("nfc-unavailable")).toHaveAttribute("data-error", "nfc-disabled");
  });
});
