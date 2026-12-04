/** Validation des infos du jeune et du contact parent (partagé client/serveur). */
import { z } from "zod";
import { SECTIONS } from "./domain";

/** Normalise un numéro belge (`+32 470 12 34 56`, `0032470…`, `0470/12.34.56`) en `0470123456` ; null si invalide. */
export function normalizeBelgianPhone(input: string): string | null {
  let digits = input.replace(/[\s./()-]/g, "");
  if (digits.startsWith("+32")) digits = `0${digits.slice(3)}`;
  else if (digits.startsWith("0032")) digits = `0${digits.slice(4)}`;
  if (!/^0\d{8,9}$/.test(digits)) return null;
  // Mobile : 04xx xx xx xx (10 chiffres) ; fixe : 0x xxx xx xx (9 chiffres).
  if (digits.startsWith("04") && digits.length !== 10) return null;
  if (!digits.startsWith("04") && digits.length !== 9) return null;
  return digits;
}

/** `0470123456` → `0470 12 34 56` ; `071123456` → `071 12 34 56`. */
export function formatBelgianPhone(digits: string): string {
  if (digits.length === 10)
    return `${digits.slice(0, 4)} ${digits.slice(4, 6)} ${digits.slice(6, 8)} ${digits.slice(8)}`;
  if (digits.length === 9)
    return `${digits.slice(0, 3)} ${digits.slice(3, 5)} ${digits.slice(5, 7)} ${digits.slice(7)}`;
  return digits;
}

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v ? v : undefined));

export const IDENTITY_REQUIRED = "Indiquez le nom et le prénom, ou le totem";
export const IDENTITY_HINT = "Nom et prénom, totem, ou les deux";
export const LAST_NAME_REQUIRED = "Le nom est obligatoire avec le prénom";
export const FIRST_NAME_REQUIRED = "Le prénom est obligatoire avec le nom";

export const newMemberSchema = z
  .object({
    firstName: optionalText(60),
    lastName: optionalText(60),
    totem: optionalText(40),
    sections: z.array(z.enum(SECTIONS)).max(SECTIONS.length).default([]),
    parentName: optionalText(120),
    parentPhone: z
      .string()
      .trim()
      .optional()
      .transform((v, ctx) => {
        if (!v) return undefined;
        const n = normalizeBelgianPhone(v);
        if (!n) {
          ctx.addIssue({ code: "custom", message: "Numéro de téléphone belge invalide (ex. 0470 12 34 56)" });
          return z.NEVER;
        }
        return n;
      }),
    parentEmail: z
      .string()
      .trim()
      .toLowerCase()
      .optional()
      .transform((v) => (v ? v : undefined))
      .pipe(z.string().email("Adresse email invalide").optional()),
  })
  .superRefine((m, ctx) => {
    const issue = identityIssue(m);
    if (issue) ctx.addIssue({ code: "custom", path: [issue.field], message: issue.message });
  });

export type NewMemberInput = z.input<typeof newMemberSchema>;

const existingMemberSchema = z.object({ id: z.string().uuid() });

/**
 * Soit un membre existant (id), soit un nouveau membre. Le choix se fait sur la présence de `id`
 * (et non par `z.union`) pour remonter les messages FR du nouveau membre plutôt qu'un « invalid_union ».
 */
export const memberRefSchema = z.custom<MemberRef>().transform((v, ctx) => {
  const schema = v && typeof v === "object" && "id" in v ? existingMemberSchema : newMemberSchema;
  const parsed = schema.safeParse(v);
  if (parsed.success) return parsed.data;
  for (const issue of parsed.error.issues) ctx.addIssue({ ...issue, code: "custom" } as never);
  return z.NEVER;
});
export type MemberRef = z.input<typeof existingMemberSchema> | NewMemberInput;

// ─── Identité du détenteur (plan 21) : nom et prénom, totem, ou les deux ────

export interface MemberIdentity {
  firstName?: string | null;
  lastName?: string | null;
  totem?: string | null;
}

const clean = (v: string | null | undefined) => v?.trim().replace(/\s+/g, " ") || null;

/**
 * Règle d'identité : prénom et nom ensemble (les deux ou aucun), et au moins le couple ou le totem.
 * Renvoie le premier problème (champ + message FR), ou null si l'identité est valide.
 */
export function identityIssue(
  m: MemberIdentity,
): { field: "firstName" | "lastName" | "identity"; message: string } | null {
  const first = clean(m.firstName);
  const last = clean(m.lastName);
  if (first && !last) return { field: "lastName", message: LAST_NAME_REQUIRED };
  if (last && !first) return { field: "firstName", message: FIRST_NAME_REQUIRED };
  if (!first && !clean(m.totem)) return { field: "identity", message: IDENTITY_REQUIRED };
  return null;
}

/** Nom court (écrans d'opération après un scan) : le totem à la place du prénom s'il existe. */
export function memberShortName(m: MemberIdentity | null | undefined): string | null {
  if (!m) return null;
  return clean(m.totem) ?? clean(m.firstName);
}

/** Nom complet : `Léo Dubois · « Renard »`, `Léo Dubois` ou `« Renard »` ; null sans membre. */
export function memberFullName(m: MemberIdentity | null | undefined): string | null {
  if (!m) return null;
  const name = [clean(m.firstName), clean(m.lastName)].filter(Boolean).join(" ");
  const totem = clean(m.totem);
  if (name && totem) return `${name} · « ${totem} »`;
  return name || (totem ? `« ${totem} »` : null);
}

/** Nom sans guillemets (gravure, recherche « Déjà inscrit ») : totem prioritaire, sinon « Prénom Nom ». */
export function memberPlainName(m: MemberIdentity | null | undefined): string {
  if (!m) return "";
  return clean(m.totem) ?? [clean(m.firstName), clean(m.lastName)].filter(Boolean).join(" ");
}

/** Initiales de l'avatar : prénom + nom, sinon les deux premières lettres du totem. */
export function memberInitials(m: MemberIdentity | null | undefined): string {
  if (!m) return "";
  const first = clean(m.firstName);
  const last = clean(m.lastName);
  if (first && last) return `${first[0]}${last[0]}`.toUpperCase();
  const totem = clean(m.totem) ?? first ?? last ?? "";
  return Array.from(totem.replace(/[^\p{L}\p{N}]/gu, ""))
    .slice(0, 2)
    .join("")
    .toUpperCase();
}
