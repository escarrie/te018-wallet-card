import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mockedHeaders, signInAs, signOutMock } from "../helpers/auth";
import { resetDb } from "../helpers/db";
import { db } from "@/db";
import { seed } from "@/db/seed";
import { sessions, users } from "@/db/schema";
import { auth, CredentialsChangeRequiredError, requireAdmin, UnauthorizedError } from "@/server/auth";
import { AccountError, updateAccount } from "@/server/services/account";

describe("authentification (compte admin unique)", () => {
  beforeEach(async () => {
    await resetDb();
    await seed(process.env.DATABASE_URL!);
    signOutMock();
  });
  afterEach(() => {
    delete process.env.ENFORCE_CREDENTIALS_CHANGE;
  });

  it("le seed crée admin une seule fois (idempotent)", async () => {
    await seed(process.env.DATABASE_URL!);
    const all = await db.select().from(users);
    expect(all).toHaveLength(1);
    expect(all[0].username).toBe("admin");
    expect(all[0].mustChangeCredentials).toBe(true);
  });

  it("admin / admin permet de se connecter", async () => {
    await signInAs("admin", "admin");
    const session = await requireAdmin();
    expect(session.user.username).toBe("admin");
  });

  it("un mauvais mot de passe est refusé", async () => {
    await expect(auth.api.signInUsername({ body: { username: "admin", password: "faux" } })).rejects.toThrow();
  });

  it("une Server Action appelée sans session est refusée", async () => {
    mockedHeaders.current = new Headers();
    await expect(requireAdmin()).rejects.toBeInstanceOf(UnauthorizedError);
  });

  it("l'inscription publique est désactivée", async () => {
    await expect(
      auth.api.signUpEmail({ body: { email: "pirate@test.be", password: "motdepasse123", name: "Pirate" } }),
    ).rejects.toThrow();
    expect(await db.select().from(users)).toHaveLength(1);
  });

  it("en dev, aucun changement d'identifiants n'est imposé", async () => {
    process.env.ENFORCE_CREDENTIALS_CHANGE = "false";
    await signInAs();
    await expect(requireAdmin()).resolves.toBeTruthy();
  });

  it("en prod, tout est bloqué tant que mot de passe + email ne sont pas définis", async () => {
    process.env.ENFORCE_CREDENTIALS_CHANGE = "true";
    await signInAs();
    await expect(requireAdmin()).rejects.toBeInstanceOf(CredentialsChangeRequiredError);
    const session = await requireAdmin({ allowPendingSetup: true });

    await updateAccount({
      userId: session.user.id,
      email: "chef@te018.be",
      newPassword: "nouveau-mot-de-passe",
      completeSetup: true,
      keepSessionToken: session.session.token,
    });
    await expect(requireAdmin()).resolves.toBeTruthy();
    // Le nouveau mot de passe fonctionne, l'ancien non.
    await expect(auth.api.signInUsername({ body: { username: "admin", password: "admin" } })).rejects.toThrow();
    await expect(
      auth.api.signInUsername({ body: { username: "admin", password: "nouveau-mot-de-passe" } }),
    ).resolves.toBeTruthy();
  });

  it("changer le mot de passe invalide les autres sessions", async () => {
    const [user] = await db.select().from(users);
    await signInAs(); // session A
    const cookiesA = mockedHeaders.current;
    await signInAs(); // session B (courante)
    const current = await requireAdmin();
    expect(await db.select().from(sessions).where(eq(sessions.userId, user.id))).toHaveLength(2);

    await updateAccount({
      userId: user.id,
      newPassword: "autre-mot-de-passe",
      keepSessionToken: current.session.token,
    });
    const remaining = await db.select().from(sessions).where(eq(sessions.userId, user.id));
    expect(remaining).toHaveLength(1);
    expect(remaining[0].token).toBe(current.session.token);

    mockedHeaders.current = cookiesA;
    await expect(requireAdmin()).rejects.toBeInstanceOf(UnauthorizedError);
  });

  it("vérifie le mot de passe actuel si demandé", async () => {
    const [user] = await db.select().from(users);
    await expect(
      updateAccount({ userId: user.id, currentPassword: "faux", newPassword: "x".repeat(12) }),
    ).rejects.toBeInstanceOf(AccountError);
    await expect(
      updateAccount({ userId: user.id, currentPassword: "admin", newPassword: "x".repeat(12) }),
    ).resolves.toBeTruthy();
  });

  it("le lien de réinitialisation ne sert qu'une fois", async () => {
    const [user] = await db.select().from(users);
    await updateAccount({ userId: user.id, email: "chef@te018.be" });
    let token = "";
    const ctx = await auth.$context;
    const original = ctx.options.emailAndPassword!.sendResetPassword!;
    ctx.options.emailAndPassword!.sendResetPassword = async (data) => {
      token = data.token;
    };
    try {
      await auth.api.requestPasswordReset({ body: { email: "chef@te018.be" } });
    } finally {
      ctx.options.emailAndPassword!.sendResetPassword = original;
    }
    expect(token).not.toBe("");
    await auth.api.resetPassword({ body: { token, newPassword: "reinitialise-123" } });
    await expect(auth.api.resetPassword({ body: { token, newPassword: "encore-un-autre" } })).rejects.toThrow();
    await expect(
      auth.api.signInUsername({ body: { username: "admin", password: "reinitialise-123" } }),
    ).resolves.toBeTruthy();
  });
});
