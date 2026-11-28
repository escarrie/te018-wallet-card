import "server-only";
import { hashPassword, verifyPassword } from "better-auth/crypto";
import { and, eq, ne, or } from "drizzle-orm";
import { db } from "@/db";
import { accounts, sessions, users } from "@/db/schema";

export class AccountError extends Error {
  constructor(
    public readonly code: "USERNAME_TAKEN" | "EMAIL_TAKEN" | "WRONG_PASSWORD" | "NOT_FOUND",
    message: string,
  ) {
    super(message);
    this.name = "AccountError";
  }
}

export interface UpdateAccountInput {
  userId: string;
  username?: string;
  email?: string;
  newPassword?: string;
  /** Si fourni, le mot de passe actuel est vérifié avant toute modification. */
  currentPassword?: string;
  /** Met `must_change_credentials` à false (fin de la configuration initiale). */
  completeSetup?: boolean;
  /** Session à conserver lors de l'invalidation des autres sessions (changement de mot de passe). */
  keepSessionToken?: string;
}

/** Met à jour les identifiants du compte admin (une seule transaction SQL). */
export async function updateAccount(input: UpdateAccountInput) {
  return db.transaction(async (tx) => {
    const [user] = await tx.select().from(users).where(eq(users.id, input.userId)).for("update");
    if (!user) throw new AccountError("NOT_FOUND", "Compte introuvable");

    const [credential] = await tx
      .select()
      .from(accounts)
      .where(and(eq(accounts.userId, user.id), eq(accounts.providerId, "credential")));

    if (input.currentPassword !== undefined) {
      const ok = credential?.password
        ? await verifyPassword({ hash: credential.password, password: input.currentPassword })
        : false;
      if (!ok) throw new AccountError("WRONG_PASSWORD", "Mot de passe actuel incorrect");
    }

    if (input.username && input.username !== user.username) {
      const [taken] = await tx
        .select({ id: users.id })
        .from(users)
        .where(and(ne(users.id, user.id), or(eq(users.username, input.username))));
      if (taken) throw new AccountError("USERNAME_TAKEN", "Cet identifiant est déjà utilisé");
    }
    if (input.email && input.email !== user.email) {
      const [taken] = await tx
        .select({ id: users.id })
        .from(users)
        .where(and(ne(users.id, user.id), eq(users.email, input.email)));
      if (taken) throw new AccountError("EMAIL_TAKEN", "Cette adresse email est déjà utilisée");
    }

    const patch: Partial<typeof users.$inferInsert> = {};
    if (input.username) patch.username = input.username;
    if (input.email) patch.email = input.email;
    if (input.completeSetup) patch.mustChangeCredentials = false;
    if (Object.keys(patch).length > 0) {
      await tx.update(users).set(patch).where(eq(users.id, user.id));
    }

    if (input.newPassword) {
      const hash = await hashPassword(input.newPassword);
      if (credential) {
        await tx.update(accounts).set({ password: hash }).where(eq(accounts.id, credential.id));
      } else {
        await tx.insert(accounts).values({
          id: crypto.randomUUID(),
          accountId: user.id,
          providerId: "credential",
          userId: user.id,
          password: hash,
        });
      }
      // Invalide toutes les autres sessions.
      await tx
        .delete(sessions)
        .where(
          input.keepSessionToken
            ? and(eq(sessions.userId, user.id), ne(sessions.token, input.keepSessionToken))
            : eq(sessions.userId, user.id),
        );
    }

    const [updated] = await tx.select().from(users).where(eq(users.id, user.id));
    return updated;
  });
}

/** Trouve le compte par identifiant ou par email. */
export async function findUserByIdentifier(identifier: string) {
  const value = identifier.trim().toLowerCase();
  const [user] = await db
    .select()
    .from(users)
    .where(value.includes("@") ? eq(users.email, value) : eq(users.username, value));
  return user ?? null;
}
