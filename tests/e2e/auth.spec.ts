import { expect, test } from "@playwright/test";
import { ADMIN, MAILPIT_URL } from "./constants";
import { appAlert } from "./helpers";

test.describe("authentification", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("une page protégée redirige vers la connexion", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByRole("heading", { name: "Les Scouts de Châtelineau" })).toBeVisible();
  });

  test("un mauvais mot de passe affiche une erreur", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Identifiant").fill(ADMIN.username);
    await page.getByLabel("Mot de passe", { exact: true }).fill("mauvais");
    await page.getByRole("button", { name: "Se connecter" }).click();
    await expect(appAlert(page)).toContainText("Identifiant ou mot de passe incorrect");
  });

  test("l'ancien mot de passe admin ne fonctionne plus après la configuration", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Identifiant").fill("admin");
    await page.getByLabel("Mot de passe", { exact: true }).fill("admin");
    await page.getByRole("button", { name: "Se connecter" }).click();
    await expect(appAlert(page)).toBeVisible();
  });

  test("connexion avec l'identifiant puis déconnexion", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Identifiant").fill(ADMIN.username);
    await page.getByLabel("Mot de passe", { exact: true }).fill(ADMIN.password);
    await page.getByRole("button", { name: "Afficher le mot de passe" }).click();
    await expect(page.getByLabel("Mot de passe", { exact: true })).toHaveAttribute("type", "text");
    await page.getByRole("button", { name: "Se connecter" }).click();
    await page.waitForURL((u) => u.pathname === "/");
    await page.goto("/setup-account");
    await expect(page).toHaveURL((u) => u.pathname === "/");
    await page.goto("/settings");
    await page.getByRole("region", { name: "Mon compte" }).getByRole("button", { name: "Se déconnecter" }).click();
    await expect(page).toHaveURL(/\/login/);
    await page.goto("/");
    await expect(page).toHaveURL(/\/login/);
  });

  test("connexion avec l'email du compte", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Identifiant").fill(ADMIN.email);
    await page.getByLabel("Mot de passe", { exact: true }).fill(ADMIN.password);
    await page.getByRole("button", { name: "Se connecter" }).click();
    await page.waitForURL((u) => u.pathname === "/");
  });

  test("mot de passe oublié : email reçu, lien à usage unique", async ({ page, request }) => {
    await request.delete(`${MAILPIT_URL}/api/v1/messages`);
    await page.goto("/login");
    await page.getByRole("link", { name: "Mot de passe oublié ?" }).click();
    await page.getByLabel("Identifiant ou email").fill(ADMIN.username);
    await page.getByRole("button", { name: "Envoyer le lien" }).click();
    await expect(page.getByRole("status")).toContainText("Si un compte correspond");

    let link = "";
    await expect
      .poll(
        async () => {
          const list = await (await request.get(`${MAILPIT_URL}/api/v1/messages`)).json();
          const msg = list.messages?.find((m: { To: { Address: string }[] }) => m.To[0]?.Address === ADMIN.email);
          if (!msg) return "";
          const full = await (await request.get(`${MAILPIT_URL}/api/v1/message/${msg.ID}`)).json();
          link = full.Text.match(/https?:\/\/\S+reset-password\?token=\S+/)?.[0] ?? "";
          return link;
        },
        { timeout: 20_000 },
      )
      .not.toBe("");

    const resetPath = new URL(link).pathname + new URL(link).search;
    const newPassword = "mot-de-passe-reinit-1";
    await page.goto(resetPath);
    await page.getByLabel("Nouveau mot de passe").fill(newPassword);
    await page.getByLabel("Confirmation").fill(newPassword);
    await page.getByRole("button", { name: "Enregistrer et se connecter" }).click();
    await page.waitForURL((u) => u.pathname === "/");

    // Le lien ne fonctionne qu'une fois.
    await page.context().clearCookies();
    await page.goto(resetPath);
    await page.getByLabel("Nouveau mot de passe").fill("encore-un-autre-mdp");
    await page.getByLabel("Confirmation").fill("encore-un-autre-mdp");
    await page.getByRole("button", { name: "Enregistrer et se connecter" }).click();
    await expect(appAlert(page)).toContainText("invalide, expiré ou a déjà été utilisé");

    // Remet le mot de passe de référence pour les autres tests (via un nouveau lien).
    await request.delete(`${MAILPIT_URL}/api/v1/messages`);
    await page.goto("/forgot-password");
    await page.getByLabel("Identifiant ou email").fill(ADMIN.email);
    await page.getByRole("button", { name: "Envoyer le lien" }).click();
    await expect(page.getByRole("status")).toBeVisible();
    let link2 = "";
    await expect
      .poll(async () => {
        const list = await (await request.get(`${MAILPIT_URL}/api/v1/messages`)).json();
        if (!list.messages?.length) return "";
        const full = await (await request.get(`${MAILPIT_URL}/api/v1/message/${list.messages[0].ID}`)).json();
        link2 = full.Text.match(/https?:\/\/\S+reset-password\?token=\S+/)?.[0] ?? "";
        return link2;
      })
      .not.toBe("");
    await page.goto(new URL(link2).pathname + new URL(link2).search);
    await page.getByLabel("Nouveau mot de passe").fill(ADMIN.password);
    await page.getByLabel("Confirmation").fill(ADMIN.password);
    await page.getByRole("button", { name: "Enregistrer et se connecter" }).click();
    await page.waitForURL((u) => u.pathname === "/");
    // La réinitialisation révoque toutes les sessions : on réenregistre celle des autres tests.
    await page.context().storageState({ path: "tests/e2e/.auth/admin.json" });
  });
});
