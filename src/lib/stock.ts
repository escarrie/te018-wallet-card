/** Stock des produits (plan 25) : fonctions pures partagées client / serveur. */

export type StockLevel = "untracked" | "ok" | "low" | "out";

/** Niveau de stock : null = non suivi ; 0 = épuisé ; ≤ seuil (seuil > 0) = bas. */
export function stockLevel(quantity: number | null, threshold: number): StockLevel {
  if (quantity === null) return "untracked";
  if (quantity <= 0) return "out";
  if (threshold > 0 && quantity <= threshold) return "low";
  return "ok";
}

/** Libellé court : « Épuisé », « Stock bas · 3 », « 12 en stock » ; null si non suivi. */
export function stockLabel(quantity: number | null, threshold: number): string | null {
  const level = stockLevel(quantity, threshold);
  if (level === "untracked") return null;
  if (level === "out") return "Épuisé";
  if (level === "low") return `Stock bas · ${quantity}`;
  return `${quantity} en stock`;
}

/** Peut-on ajouter un article de plus au panier ? (stock non suivi = toujours). */
export function canAddToCart(quantity: number | null, inCart: number): boolean {
  return quantity === null || inCart < quantity;
}

/** Écart d'un inventaire, signé et lisible : « +3 », « −2 », « aucun écart ». */
export function formatStockDelta(delta: number): string {
  if (delta === 0) return "aucun écart";
  return delta > 0 ? `+${delta}` : `−${Math.abs(delta)}`;
}

export const STOCK_REASON_LABELS = {
  sale: "Vente",
  restock: "Réassort",
  correction: "Inventaire",
  merge: "Fusion",
} as const;
