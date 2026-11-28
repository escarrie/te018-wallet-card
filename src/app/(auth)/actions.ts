"use server";

import { APIError } from "better-auth/api";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import { isCredentialsChangeEnforced } from "@/env";
import { users, verifications } from "@/db/schema";
import { emailSchema, isPlaceholderEmail, passwordPairSchema, usernameSchema } from "@/lib/account";
import { type FormState, zodFieldErrors } from "@/lib/action-state";
import { safeNext } from "@/lib/navigation";
import { auth, requireAdmin } from "@/server/auth";
import { checkRateLimit, resetRateLimit } from "@/server/rate-limit";
import { AccountError, findUserByIdentifier, updateAccount } from "@/server/services/account";

async function clientIp() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "local";
}

export async function loginAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const identifier = String(formData.get("identifier") ?? "")
    .trim()
    .toLowerCase();
  const password = String(formData.get("password") ?? "");
  const values = { identifier };
  if (!identifier || !password) {
    return { error: "Renseignez votre identifiant et votre mot de passe.", values };
  }

  const key = `login:${await clientIp()}:${identifier}`;
  const limit = checkRateLimit(key, { max: 8, windowMs: 10 * 60 * 1000 });
  if (!limit.allowed) {
    return {
      error: `Trop de tentatives. Réessayez dans ${Math.ceil(limit.retryAfterSeconds / 60)} min.`,
      values,
    };
  }

  try {
    const h = await headers();
    if (identifier.includes("@")) {
      await auth.api.signInEmail({ body: { email: identifier, password }, headers: h });
    } else {
      await auth.api.signInUsername({ body: { username: identifier, password }, headers: h });
    }
  } catch (err) {
    if (err instanceof APIError) return { error: "Identifiant ou mot de passe incorrect.", values };
    throw err;
  }
  resetRateLimit(key);
  // Redirection directe : une redirection déclenchée pendant le rendu qui suit l'action ne mettrait pas l'URL à jour.
  const user = await findUserByIdentifier(identifier);
  if (user?.mustChangeCredentials && isCredentialsChangeEnforced()) redirect("/setup-account");
  redirect(safeNext(formData.get("next")));
}

export async function logoutAction() {
  await auth.api.signOut({ headers: await headers() });
  redirect("/login");
}

export async function forgotPasswordAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const identifier = String(formData.get("identifier") ?? "").trim();
  if (!identifier) return { fieldErrors: { identifier: "Renseignez votre identifiant ou votre email." } };

  const limit = checkRateLimit(`forgot:${await clientIp()}`, { max: 5, windowMs: 15 * 60 * 1000 });
  if (!limit.allowed) return { error: "Trop de demandes. Réessayez plus tard.", values: { identifier } };

  const neutral: FormState = {
    ok: true,
    message: "Si un compte correspond, un email contenant un lien de réinitialisation vient d'être envoyé.",
  };

  const user = await findUserByIdentifier(identifier);
  if (!user) return neutral;
  if (isPlaceholderEmail(user.email)) {
    return {
      error:
        "Aucune adresse email n'est encore configurée pour ce compte : impossible d'envoyer un lien. Contactez le responsable technique de l'unité (il peut réinitialiser le compte en relançant le seed sur une base vide).",
      values: { identifier },
    };
  }
  try {
    await auth.api.requestPasswordReset({ body: { email: user.email } });
  } catch (err) {
    console.error("[forgot-password] envoi impossible", err);
    return { error: "L'email n'a pas pu être envoyé. Réessayez dans quelques minutes.", values: { identifier } };
  }
  return neutral;
}

export async function resetPasswordAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const token = String(formData.get("token") ?? "");
  const parsed = passwordPairSchema.safeParse({
    password: formData.get("password"),
    confirm: formData.get("confirm"),
  });
  if (!token) return { error: "Lien de réinitialisation invalide." };
  if (!parsed.success) return { fieldErrors: zodFieldErrors(parsed.error.issues) };

  // Retrouve le compte avant que Better Auth ne consomme le jeton (pour la connexion automatique).
  const [verification] = await db
    .select()
    .from(verifications)
    .where(eq(verifications.identifier, `reset-password:${token}`));

  try {
    await auth.api.resetPassword({ body: { token, newPassword: parsed.data.password } });
  } catch (err) {
    if (err instanceof APIError) {
      return { error: "Ce lien est invalide, expiré ou a déjà été utilisé. Refaites une demande." };
    }
    throw err;
  }

  if (verification) {
    const [user] = await db.select().from(users).where(eq(users.id, verification.value));
    if (user?.username) {
      try {
        await auth.api.signInUsername({
          body: { username: user.username, password: parsed.data.password },
          headers: await headers(),
        });
        redirect("/");
      } catch (err) {
        if (!(err instanceof APIError)) throw err;
      }
    }
  }
  redirect("/login?reset=1");
}

const setupSchema = z.object({
  username: z.preprocess((v) => (v === "" ? undefined : v), usernameSchema.optional()),
  email: emailSchema,
});

export async function setupAccountAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireAdmin({ allowPendingSetup: true });
  const values = {
    username: String(formData.get("username") ?? ""),
    email: String(formData.get("email") ?? ""),
  };
  const base = setupSchema.safeParse(values);
  const pwd = passwordPairSchema.safeParse({ password: formData.get("password"), confirm: formData.get("confirm") });
  if (!base.success || !pwd.success) {
    return {
      fieldErrors: {
        ...(base.success ? {} : zodFieldErrors(base.error.issues)),
        ...(pwd.success ? {} : zodFieldErrors(pwd.error.issues)),
      },
      values,
    };
  }
  try {
    await updateAccount({
      userId: session.user.id,
      username: base.data.username,
      email: base.data.email,
      newPassword: pwd.data.password,
      completeSetup: true,
      keepSessionToken: session.session.token,
    });
  } catch (err) {
    if (err instanceof AccountError) return { error: err.message, values };
    throw err;
  }
  redirect("/");
}
