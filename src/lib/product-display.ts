import { computeMargin, formatCents } from "./money";

/** « 0,85 € · 57 % » (maquette ProduitForm). */
export function marginLabel(priceCents: number, costCents: number): string {
  const { marginCents, percent } = computeMargin(priceCents, costCents);
  return `${formatCents(marginCents)} · ${Math.round(percent)} %`;
}

/** Centimes → saisie en euros (« 1,50 »), vide pour null. */
export function centsToInput(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) return "";
  return (cents / 100).toFixed(2).replace(".", ",");
}
