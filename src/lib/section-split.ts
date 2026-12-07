/**
 * Répartition de l'argent par section (plan 26) : fonctions pures, testées.
 *
 * Règle « Produit › Section › pourcentage » pour une ligne de vente :
 * 1. le produit a des sections → parts égales entre elles ;
 * 2. sinon l'activité a des sections → selon leurs pourcentages, le reste à l'Unité ;
 * 3. sinon → Unité.
 */
import { SECTIONS, type Section } from "./domain";

/** Bénéficiaire : une section ou l'Unité. */
export type Beneficiary = Section | "unit";
export const BENEFICIARIES: readonly Beneficiary[] = [...SECTIONS, "unit"];

/** Part d'une section dans une activité, en points de base (10 000 = 100 %). */
export interface SectionShare {
  section: Section;
  shareBp: number;
}

export const FULL_SHARE_BP = 10_000;

/**
 * Répartit `amount` centimes selon `weights` (entiers ≥ 0), méthode du plus grand reste : la somme des parts
 * est exactement `amount`. Les égalités de reste vont au premier poids. Poids tous nuls → tout au premier.
 */
export function splitCents(amount: number, weights: readonly number[]): number[] {
  if (weights.length === 0) return [];
  if (amount < 0) return splitCents(-amount, weights).map((v) => (v === 0 ? 0 : -v));
  const total = weights.reduce((a, w) => a + w, 0);
  if (total <= 0) return weights.map((_, i) => (i === 0 ? amount : 0));
  const exact = weights.map((w) => (amount * w) / total);
  const parts = exact.map(Math.floor);
  let left = amount - parts.reduce((a, p) => a + p, 0);
  const order = exact.map((e, i) => ({ i, r: e - Math.floor(e) })).sort((a, b) => b.r - a.r || a.i - b.i);
  for (const { i } of order) {
    if (left <= 0) break;
    parts[i] += 1;
    left -= 1;
  }
  return parts;
}

/** Parts égales entre `sections` (somme = 10 000) : 3 sections → 3 334 / 3 333 / 3 333. */
export function equalShares(sections: readonly Section[]): SectionShare[] {
  const ordered = SECTIONS.filter((s) => sections.includes(s));
  const bps = splitCents(
    FULL_SHARE_BP,
    ordered.map(() => 1),
  );
  return ordered.map((section, i) => ({ section, shareBp: bps[i] }));
}

/** Somme des parts d'une activité ; le reste (10 000 − somme) revient à l'Unité. */
export function sharesTotal(shares: readonly SectionShare[]): number {
  return shares.reduce((a, s) => a + s.shareBp, 0);
}

/** Parts valides : sections uniques, entiers entre 0 et 10 000, somme ≤ 10 000. */
export function validateShares(shares: readonly SectionShare[]): string | null {
  const seen = new Set<Section>();
  for (const s of shares) {
    if (seen.has(s.section)) return "Une section apparaît deux fois.";
    seen.add(s.section);
    if (!Number.isInteger(s.shareBp) || s.shareBp < 0 || s.shareBp > FULL_SHARE_BP) return "Pourcentage invalide.";
  }
  if (sharesTotal(shares) > FULL_SHARE_BP) return "Le total des pourcentages dépasse 100 %.";
  return null;
}

/** Poids de chaque bénéficiaire d'une ligne, selon la règle du plan 26. */
export function lineWeights(
  productSections: readonly Section[],
  activityShares: readonly SectionShare[],
): Map<Beneficiary, number> {
  const out = new Map<Beneficiary, number>();
  const product = SECTIONS.filter((s) => productSections.includes(s));
  if (product.length) {
    for (const s of product) out.set(s, 1);
    return out;
  }
  const shares = activityShares.filter((s) => s.shareBp > 0);
  if (shares.length) {
    for (const s of SECTIONS) {
      const share = shares.find((x) => x.section === s);
      if (share) out.set(s, share.shareBp);
    }
    const rest = FULL_SHARE_BP - sharesTotal(shares);
    if (rest > 0) out.set("unit", rest);
    return out;
  }
  out.set("unit", 1);
  return out;
}

/** Montant d'une ligne réparti entre bénéficiaires (somme exacte). */
export function attributeLine(
  amountCents: number,
  productSections: readonly Section[],
  activityShares: readonly SectionShare[],
): Map<Beneficiary, number> {
  const weights = lineWeights(productSections, activityShares);
  const keys = [...weights.keys()];
  const parts = splitCents(
    amountCents,
    keys.map((k) => weights.get(k)!),
  );
  return new Map(keys.map((k, i) => [k, parts[i]]));
}

/** « 33,34 % » à partir de 3 334 points de base. */
export function formatShare(bp: number): string {
  const pct = bp / 100;
  return `${pct.toLocaleString("fr-BE", { maximumFractionDigits: 2 })} %`;
}

/** « 33,34 » (saisie) → 3 334 ; null si invalide. Accepte la virgule ou le point, 2 décimales max. */
export function parsePercentToBp(input: string): number | null {
  const v = input.trim().replace(",", ".");
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(v)) return null;
  const bp = Math.round(Number(v) * 100);
  return bp <= FULL_SHARE_BP ? bp : null;
}

/** 3 334 → « 33,34 » (champ de saisie). */
export function bpToPercentInput(bp: number): string {
  return (bp / 100).toLocaleString("fr-BE", { maximumFractionDigits: 2, useGrouping: false });
}
