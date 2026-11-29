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

export const newMemberSchema = z.object({
  firstName: z.string().trim().min(1, "Le prénom est obligatoire").max(60),
  lastName: z.string().trim().min(1, "Le nom est obligatoire").max(60),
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
});

export type NewMemberInput = z.input<typeof newMemberSchema>;

/** Soit un membre existant (id), soit un nouveau membre. */
export const memberRefSchema = z.union([z.object({ id: z.string().uuid() }), newMemberSchema]);
export type MemberRef = z.input<typeof memberRefSchema>;
