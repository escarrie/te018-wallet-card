/** Palette des catégories (maquette Catégories) : clé stockée en base → libellé, fond, texte. */
export const CATEGORY_COLORS = {
  blue: { label: "Bleu", bg: "#E8EDFB", fg: "#1B3A8F" },
  red: { label: "Rouge", bg: "#FCEBEC", fg: "#9F1239" },
  slate: { label: "Ardoise", bg: "#EEF0F4", fg: "#3B4456" },
  amber: { label: "Ambre", bg: "#FDF3E1", fg: "#8A5300" },
  green: { label: "Vert", bg: "#E3F4EA", fg: "#18794E" },
  violet: { label: "Violet", bg: "#F1ECFB", fg: "#5B3AA8" },
} as const;

export type CategoryColor = keyof typeof CATEGORY_COLORS;
export const CATEGORY_COLOR_KEYS = Object.keys(CATEGORY_COLORS) as CategoryColor[];

export function categoryColor(key: string | null | undefined) {
  return CATEGORY_COLORS[(key ?? "") as CategoryColor] ?? CATEGORY_COLORS.slate;
}

/** Initiale affichée dans la pastille (catégorie ou produit sans photo). */
export function initialOf(name: string): string {
  return (name.trim()[0] ?? "?").toLocaleUpperCase("fr-BE");
}

/** Libellé « 5 produits » / « 1 produit » / « Aucun produit ». */
export function productCountLabel(n: number): string {
  if (n === 0) return "Aucun produit";
  return n === 1 ? "1 produit" : `${n} produits`;
}
