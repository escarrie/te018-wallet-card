/** Présentation du tableau de bord : parts en %, couleurs des marques (palettes validées, skill dataviz). */
import type { CategoryColor } from "./catalog";
import type { CardStatus } from "./domain";

/** Parts entières en % qui totalisent 100 (méthode du plus fort reste) ; tableau vide si total nul. */
export function percentShares(values: number[]): number[] {
  const total = values.reduce((a, b) => a + b, 0);
  if (total <= 0) return values.map(() => 0);
  const raw = values.map((v) => (v / total) * 100);
  const floors = raw.map(Math.floor);
  let rest = 100 - floors.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => ({ i, frac: r - Math.floor(r) })).sort((a, b) => b.frac - a.frac);
  for (const { i } of order) {
    if (rest <= 0) break;
    floors[i] += 1;
    rest -= 1;
  }
  return floors;
}

/** Couleur de marque par statut (ordre de la barre empilée ; palette validée CVD sur fond blanc). */
export const STATUS_MARK: Record<CardStatus, string> = {
  active: "#2647B5",
  blocked: "#C8102E",
  in_stock: "#0891B2",
  returned: "#B45309",
  expired: "#7C3AED",
};
export const STATUS_ORDER: CardStatus[] = ["active", "blocked", "in_stock", "returned", "expired"];
export const STATUS_PLURAL: Record<CardStatus, string> = {
  active: "Actives",
  blocked: "Bloquées",
  in_stock: "En stock",
  returned: "Rendues",
  expired: "Expirées",
};

/** Couleur de marque d'une catégorie (suit la couleur choisie pour la catégorie, jamais son rang). */
export const CATEGORY_MARK: Record<CategoryColor, string> = {
  blue: "#2647B5",
  red: "#C8102E",
  slate: "#64748B",
  amber: "#B45309",
  green: "#0E9F6E",
  violet: "#7C3AED",
};

/** Heures affichées pour « Ventes d'aujourd'hui par heure » : plage continue couvrant les ventes (min. 10 h → 21 h). */
export function hourRange(hours: { hour: number }[]): number[] {
  const hs = hours.map((h) => h.hour);
  const from = Math.min(10, ...hs);
  const to = Math.max(21, ...hs);
  return Array.from({ length: to - from + 1 }, (_, i) => from + i);
}
