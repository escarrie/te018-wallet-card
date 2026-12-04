import { expect, test } from "@playwright/test";
import { insertFundedCard, sql } from "./db";

const token = async (cardId: string) =>
  (await sql<{ public_token: string }[]>`SELECT public_token FROM cards WHERE id = ${cardId}`)[0].public_token;

test.describe("page publique du solde (sans compte)", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("solde, statut et opérations ; ni nom ni UID ; pas de manifeste PWA", async ({ page }) => {
    const card = await insertFundedCard(1250, { firstName: "Confidentiel" });
    const res = await page.goto(`/s/${await token(card.id)}`);
    expect(res?.status()).toBe(200);
    expect(res?.headers()["x-robots-tag"]).toContain("noindex");
    expect(res?.headers()["referrer-policy"]).toBe("no-referrer");
    await expect(page.getByTestId("public-balance")).toHaveText("12,50 €");
    await expect(page.getByText(`#${String(card.number).padStart(3, "0")}`)).toBeVisible();
    await expect(page.getByText("Recharge").first()).toBeVisible();
    const html = await page.content();
    expect(html).not.toContain("Confidentiel");
    expect(html).not.toContain("Dubois");
    expect(html).not.toContain(card.uid);
    await expect(page.locator('link[rel="manifest"]')).toHaveCount(0);
  });

  test("jeton inconnu → page neutre « Carte introuvable »", async ({ page }) => {
    await page.goto(`/s/${"0".repeat(32)}`);
    await expect(page.getByTestId("public-card-not-found")).toBeVisible();
    await expect(page).toHaveURL(/\/s\//); // pas de redirection vers la connexion
  });
});

test.describe("programmation du lien (Web NFC simulé)", () => {
  test("fiche : « Lien non programmé » → écriture → relecture → lien inscrit", async ({ page }) => {
    const card = await insertFundedCard(500);
    const serial = card.uid.match(/../g)!.join(":");
    await page.addInitScript((serialNumber) => {
      class FakeNDEFReader extends EventTarget {
        written: string | null = null;
        fire() {
          const ev = new Event("reading") as Event & { serialNumber: string; message: unknown };
          ev.serialNumber = serialNumber;
          const records = this.written
            ? [{ recordType: "url", data: new DataView(new TextEncoder().encode(this.written).buffer) }]
            : [];
          ev.message = { records };
          this.dispatchEvent(ev);
        }
        async scan() {
          setTimeout(() => this.fire(), 300);
        }
        async write(message: { records: { data: string }[] }) {
          this.written = message.records[0].data;
          (window as unknown as { __written: string }).__written = this.written;
          setTimeout(() => this.fire(), 500); // carte retirée puis reposée
        }
      }
      (window as unknown as { NDEFReader: unknown }).NDEFReader = FakeNDEFReader;
    }, serial);
    await page.goto(`/cards/${card.id}`);
    const panel = page.getByTestId("card-link-panel");
    await expect(panel).toContainText("Lien non programmé");
    await panel.getByRole("button", { name: "Programmer le lien" }).click();
    await expect(page.getByTestId("card-link-ok")).toBeVisible();
    const written = await page.evaluate(() => (window as unknown as { __written: string }).__written);
    expect(written).toBe(`http://app-e2e:3000/s/${await token(card.id)}`);
    const [row] = await sql<
      { link_written_at: Date | null }[]
    >`SELECT link_written_at FROM cards WHERE id = ${card.id}`;
    expect(row.link_written_at).not.toBeNull();
  });

  test("autre carte posée → refus, rien n'est marqué", async ({ page }) => {
    const card = await insertFundedCard(500);
    await page.addInitScript(() => {
      class OtherCardReader extends EventTarget {
        async scan() {
          setTimeout(() => {
            const ev = new Event("reading") as Event & { serialNumber: string; message: unknown };
            ev.serialNumber = "04:00:00:00:00:00:01";
            ev.message = { records: [] };
            this.dispatchEvent(ev);
          }, 300);
        }
        async write() {
          throw new Error("ne doit pas écrire");
        }
      }
      (window as unknown as { NDEFReader: unknown }).NDEFReader = OtherCardReader;
    });
    await page.goto(`/cards/${card.id}`);
    await page.getByRole("button", { name: "Programmer le lien" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Ce n'est pas la bonne carte" })).toBeVisible();
    const [row] = await sql<
      { link_written_at: Date | null }[]
    >`SELECT link_written_at FROM cards WHERE id = ${card.id}`;
    expect(row.link_written_at).toBeNull();
  });
});

test.describe("liste et paramètres", () => {
  test("filtre « Lien non programmé »", async ({ page }) => {
    const card = await insertFundedCard(300);
    const done = await insertFundedCard(300);
    await sql`UPDATE cards SET link_written_at = now() WHERE id = ${done.id}`;
    await page.goto("/cards?status=unlinked");
    await expect(page.locator(`[data-testid="card-row"][data-number="${card.number}"]`)).toBeVisible();
    await expect(page.locator(`[data-testid="card-row"][data-number="${done.number}"]`)).toHaveCount(0);
  });

  test("appairer puis révoquer un ordinateur", async ({ page }) => {
    const name = `Mac e2e ${Date.now()}`;
    await page.goto("/settings");
    const section = page.getByTestId("bridge-devices");
    await section.getByLabel("Nom de l'ordinateur").fill(name);
    await section.getByRole("button", { name: "Appairer un ordinateur" }).click();
    await expect(section.getByTestId("pair-url")).toContainText("scoutwallet-bridge://pair?url=");
    await expect(section.getByText(name)).toBeVisible();
    const [row] = await sql<{ id: string }[]>`SELECT id FROM bridge_devices WHERE name = ${name}`;
    await section.locator("li", { hasText: name }).getByRole("button", { name: "Révoquer" }).click();
    await expect(section.getByText(name)).toHaveCount(0);
    const [revoked] = await sql<
      { revoked_at: Date | null }[]
    >`SELECT revoked_at FROM bridge_devices WHERE id = ${row.id}`;
    expect(revoked.revoked_at).not.toBeNull();
  });
});
