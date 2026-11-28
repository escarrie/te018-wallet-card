/** Règles du compte admin unique (fonctions pures, partagées client/serveur). */
import { z } from "zod";

/** Email de remplacement tant que l'admin n'a pas configuré le sien (Better Auth exige un email). */
export const PLACEHOLDER_EMAIL_DOMAIN = "scout-wallet.invalid";
export const DEFAULT_ADMIN_USERNAME = "admin";
export const DEFAULT_ADMIN_PASSWORD = "admin";

export function placeholderEmailFor(username: string): string {
  return `${username}@${PLACEHOLDER_EMAIL_DOMAIN}`;
}

export function isPlaceholderEmail(email: string | null | undefined): boolean {
  return !email || email.endsWith(`@${PLACEHOLDER_EMAIL_DOMAIN}`);
}

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "L'identifiant doit faire au moins 3 caractères")
  .max(30, "L'identifiant doit faire au plus 30 caractères")
  .regex(/^[a-z0-9_.]+$/, "Lettres, chiffres, point et tiret bas uniquement");

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email("Adresse email invalide")
  .refine((e) => !isPlaceholderEmail(e), "Adresse email invalide");

export const newPasswordSchema = z
  .string()
  .min(10, "Le mot de passe doit faire au moins 10 caractères")
  .max(128, "Le mot de passe est trop long")
  .refine((p) => p.toLowerCase() !== DEFAULT_ADMIN_PASSWORD, "Choisissez un autre mot de passe que « admin »");

/** Nouveau mot de passe + confirmation. */
export const passwordPairSchema = z
  .object({ password: newPasswordSchema, confirm: z.string() })
  .refine((v) => v.password === v.confirm, {
    message: "Les deux mots de passe ne correspondent pas",
    path: ["confirm"],
  });
