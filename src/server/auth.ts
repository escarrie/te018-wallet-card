import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { username } from "better-auth/plugins/username";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { env, isCredentialsChangeEnforced } from "@/env";
import { sendPasswordResetEmail } from "@/server/mail";

export { isPlaceholderEmail, PLACEHOLDER_EMAIL_DOMAIN } from "@/lib/account";

export const auth = betterAuth({
  appName: "Caisse TE018",
  secret: env.BETTER_AUTH_SECRET,
  baseURL: env.BETTER_AUTH_URL,
  trustedOrigins: [env.BETTER_AUTH_URL, "http://localhost:3000", "http://app-e2e:3000"],
  database: drizzleAdapter(db, {
    provider: "pg",
    usePlural: true,
    schema: {
      users: schema.users,
      sessions: schema.sessions,
      accounts: schema.accounts,
      verifications: schema.verifications,
    },
  }),
  telemetry: { enabled: false },
  emailAndPassword: {
    enabled: true,
    // Compte admin unique : aucune création de compte depuis l'application.
    disableSignUp: true,
    minPasswordLength: 5, // `admin` doit fonctionner ; les nouveaux mots de passe sont validés par Zod (≥ 10).
    maxPasswordLength: 128,
    resetPasswordTokenExpiresIn: 60 * 60,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, token }) => {
      const url = `${env.BETTER_AUTH_URL}/reset-password?token=${encodeURIComponent(token)}`;
      await sendPasswordResetEmail({ to: user.email, name: user.name, url });
    },
  },
  user: {
    additionalFields: {
      mustChangeCredentials: { type: "boolean", defaultValue: false, input: false },
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 30, // 30 jours (appareils de caisse)
    updateAge: 60 * 60 * 24,
  },
  // Limitation des tentatives gérée par `src/server/rate-limit.ts` (les appels serveur ne passent pas par le handler HTTP).
  rateLimit: { enabled: false },
  plugins: [
    username({
      minUsernameLength: 3,
      maxUsernameLength: 30,
      displayUsername: false,
    }),
    nextCookies(),
  ],
});

export type Session = typeof auth.$Infer.Session;
export type SessionUser = Session["user"];

/** Session courante (ou null). */
export async function getSession(): Promise<Session | null> {
  return auth.api.getSession({ headers: await headers() });
}

export class UnauthorizedError extends Error {
  constructor() {
    super("Non autorisé : connexion requise");
    this.name = "UnauthorizedError";
  }
}

export class CredentialsChangeRequiredError extends Error {
  constructor() {
    super("Changement des identifiants requis");
    this.name = "CredentialsChangeRequiredError";
  }
}

/**
 * Garde d'accès appelée par CHAQUE Server Action / Route Handler (le proxy ne suffit pas).
 * Lève une erreur si aucune session ; en prod, impose aussi le changement d'identifiants.
 */
export async function requireAdmin(options: { allowPendingSetup?: boolean } = {}): Promise<Session> {
  const session = await getSession();
  if (!session) throw new UnauthorizedError();
  if (!options.allowPendingSetup && isCredentialsChangeEnforced() && session.user.mustChangeCredentials) {
    throw new CredentialsChangeRequiredError();
  }
  return session;
}

/**
 * Session admin **facultative** (pages publiques, plan 24) : la session si elle est valide et que les
 * identifiants n'ont pas à être changés, sinon null. Ne redirige ni ne lève jamais.
 */
export async function getAdminSessionOrNull(): Promise<Session | null> {
  const session = await getSession();
  if (!session) return null;
  if (isCredentialsChangeEnforced() && session.user.mustChangeCredentials) return null;
  return session;
}

/** Variante pour les pages (Server Components) : redirige au lieu de lever. */
export async function requireAdminPage(options: { allowPendingSetup?: boolean } = {}) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (!options.allowPendingSetup && isCredentialsChangeEnforced() && session.user.mustChangeCredentials) {
    redirect("/setup-account");
  }
  return session;
}
