import { z } from "zod";
import { READER_UID_FORMATS } from "./lib/uid";

const emptyToUndefined = (v: unknown) => (v === "" ? undefined : v);
const optionalString = z.preprocess(emptyToUndefined, z.string().optional());

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.string().url(),
  BETTER_AUTH_SECRET: z.string().min(16),
  BETTER_AUTH_URL: z.string().url().default("http://localhost:3000"),
  ENFORCE_CREDENTIALS_CHANGE: z.preprocess(
    emptyToUndefined,
    z
      .enum(["true", "false", "1", "0"])
      .transform((v) => v === "true" || v === "1")
      .optional(),
  ),
  READER_UID_FORMAT: z.enum(READER_UID_FORMATS).default("hex"),
  SMTP_HOST: optionalString,
  SMTP_PORT: z.preprocess(emptyToUndefined, z.coerce.number().int().positive().default(1025)),
  SMTP_USER: optionalString,
  SMTP_PASSWORD: optionalString,
  SMTP_SECURE: z.preprocess(
    emptyToUndefined,
    z
      .enum(["true", "false"])
      .transform((v) => v === "true")
      .default(false),
  ),
  MAIL_FROM: z.string().default("Caisse TE018 <caisse@localhost>"),
  S3_ENDPOINT: optionalString,
  S3_PUBLIC_URL: optionalString,
  S3_REGION: z.preprocess(emptyToUndefined, z.string().default("us-east-1")),
  S3_BUCKET_NAME: optionalString,
  S3_ACCESS_KEY: optionalString,
  S3_SECRET_KEY: optionalString,
  S3_PATH_STYLE: z.preprocess(
    emptyToUndefined,
    z
      .enum(["true", "false"])
      .transform((v) => v === "true")
      .default(true),
  ),
  UPLOADS_DIR: z.preprocess(emptyToUndefined, z.string().default("./data/uploads")),
  CRON_SECRET: optionalString,
  /** Domaine du lien inscrit sur les cartes (`https://te018.be`) ; défaut : BETTER_AUTH_URL (plan 20). */
  PUBLIC_CARD_BASE_URL: z.preprocess(emptyToUndefined, z.string().url().optional()),
  /** Sauvegardes complètes (plan 18). */
  BACKUP_DIR: z.preprocess(emptyToUndefined, z.string().default("./data/backups")),
  BACKUP_KEEP_DAYS: z.preprocess(emptyToUndefined, z.coerce.number().int().positive().default(30)),
  BACKUP_ENCRYPTION_KEY: z.preprocess(emptyToUndefined, z.string().min(12).optional()),
  APP_VERSION: z.preprocess(emptyToUndefined, z.string().default("dev")),
});

export type Env = z.infer<typeof envSchema>;

function loadEnv(): Env {
  if (process.env.SKIP_ENV_VALIDATION) {
    // Build Docker : les vraies valeurs sont injectées au démarrage.
    return envSchema.parse({
      DATABASE_URL: "postgres://build:build@localhost:5432/build",
      BETTER_AUTH_SECRET: "build-time-placeholder-secret",
      ...process.env,
    });
  }
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    console.error("❌ Variables d'environnement invalides :", z.treeifyError(parsed.error));
    throw new Error("Variables d'environnement invalides");
  }
  return parsed.data;
}

export const env = loadEnv();

/** Le changement des identifiants admin est-il imposé à la première connexion ? (prod uniquement par défaut) */
export function isCredentialsChangeEnforced(): boolean {
  // Lu à chaque appel (permet de basculer dans les tests).
  const raw = process.env.ENFORCE_CREDENTIALS_CHANGE;
  if (raw === "true" || raw === "1") return true;
  if (raw === "false" || raw === "0") return false;
  return process.env.NODE_ENV === "production";
}

/** Base du lien public des cartes (`${base}/s/<jeton>`). */
export function publicCardBaseUrl(): string {
  return env.PUBLIC_CARD_BASE_URL ?? env.BETTER_AUTH_URL;
}
