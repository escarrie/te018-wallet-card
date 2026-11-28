/**
 * Montants en centimes (integer), devise EUR. Jamais de float pour de l'argent.
 * Formatage déterministe (identique serveur/navigateur, indépendant de l'ICU) au format fr-BE :
 * `1 284,50 €` (espace insécable fine pour les milliers, espace insécable avant €), signe moins typographique `−`.
 */
const NBSP = " ";
const THIN_NBSP = " ";
export const MINUS = "−";

export interface FormatCentsOptions {
  /** Affiche `+` pour les montants positifs. */
  signed?: boolean;
  /** Masque le symbole €. */
  noSymbol?: boolean;
}

export function formatCents(cents: number, options: FormatCentsOptions = {}): string {
  if (!Number.isFinite(cents) || !Number.isInteger(cents)) {
    throw new TypeError(`Montant invalide (centimes entiers attendus) : ${cents}`);
  }
  const negative = cents < 0;
  const abs = Math.abs(cents);
  const euros = Math.floor(abs / 100);
  const rest = abs % 100;
  const grouped = String(euros).replace(/\B(?=(\d{3})+(?!\d))/g, THIN_NBSP);
  const body = `${grouped},${String(rest).padStart(2, "0")}${options.noSymbol ? "" : `${NBSP}€`}`;
  if (negative) return `${MINUS}${body}`;
  if (options.signed && cents > 0) return `+${body}`;
  return body;
}

/**
 * Convertit une saisie en euros (`1,50`, `1.5`, `2`, `1 284,50`, `3 €`) en centimes.
 * Renvoie `null` si la saisie est invalide (plus de 2 décimales, caractères parasites, négatif).
 */
export function parseEuroToCents(input: string | number | null | undefined): number | null {
  if (input === null || input === undefined) return null;
  if (typeof input === "number") {
    if (!Number.isFinite(input) || input < 0) return null;
    return Math.round(input * 100);
  }
  const cleaned = input
    .trim()
    .replace(/€/g, "")
    .replace(/[\s  ]/g, "")
    .replace(",", ".");
  if (!/^\d+(\.\d{0,2})?$/.test(cleaned)) return null;
  const [int, dec = ""] = cleaned.split(".");
  const cents = Number(int) * 100 + Number(dec.padEnd(2, "0") || "0");
  return Number.isSafeInteger(cents) ? cents : null;
}

/** Saisie du pavé numérique (chaîne `12,5`) → centimes (0 si vide). */
export function keypadEntryToCents(entry: string): number {
  return parseEuroToCents(entry === "" ? "0" : entry) ?? 0;
}

/** Marge d'un produit : montant et pourcentage du prix de vente. */
export function computeMargin(priceCents: number, costCents: number) {
  const marginCents = priceCents - costCents;
  const percent = priceCents > 0 ? Math.round((marginCents / priceCents) * 1000) / 10 : 0;
  return { marginCents, percent };
}
