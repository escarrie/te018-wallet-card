import { SECTION_LABELS, SECTION_SHORT, SECTIONS, type Section } from "./domain";

/**
 * Couleurs des sections (plan 22) : pastille pleine, texte blanc, contraste ≥ 4,5:1 (WCAG AA).
 * Source unique : les variables CSS `--section-<id>` de `globals.css` doivent reprendre ces valeurs
 * (vérifié par `tests/unit/sections.test.ts`).
 */
export const SECTION_COLORS: Record<Section, { bg: string; fg: string }> = {
  baladins: { bg: "#0F2259", fg: "#FFFFFF" },
  louveteaux: { bg: "#1E6B3A", fg: "#FFFFFF" },
  eclaireurs: { bg: "#2647B5", fg: "#FFFFFF" },
  pionniers: { bg: "#C8102E", fg: "#FFFFFF" },
  iama: { bg: "#0E6B6B", fg: "#FFFFFF" },
  staff: { bg: "#5B3AA8", fg: "#FFFFFF" },
};

/** « Unité » (aucune section) : ardoise pastel, comme les catégories. */
export const UNIT_COLORS = { bg: "#EEF0F4", fg: "#3B4456" } as const;
export const UNIT_LABEL = "Unité";

/** Nom de la variable CSS d'une section (`--section-staff`). */
export function sectionCssVar(s: Section): string {
  return `--section-${s}`;
}

export function sectionBadgeInfo(section: Section | null) {
  if (!section) return { short: "—", label: UNIT_LABEL, ...UNIT_COLORS };
  return { short: SECTION_SHORT[section], label: SECTION_LABELS[section], ...SECTION_COLORS[section] };
}

/** Sections dédoublonnées, dans l'ordre de l'unité (Baladins → Staff). */
export function normalizeSections(sections: readonly Section[]): Section[] {
  return SECTIONS.filter((s) => sections.includes(s));
}

/** Filtre de la liste des produits : toutes, « Unité » (aucune section) ou une section. */
export type ProductSectionFilter = "all" | "unit" | Section;
export const PRODUCT_SECTION_FILTERS: readonly ProductSectionFilter[] = ["all", "unit", ...SECTIONS];

export function parseProductSectionFilter(v: string | null | undefined): ProductSectionFilter {
  return PRODUCT_SECTION_FILTERS.includes(v as ProductSectionFilter) ? (v as ProductSectionFilter) : "all";
}

export function productSectionFilterLabel(f: ProductSectionFilter): string {
  if (f === "all") return "Toutes";
  if (f === "unit") return UNIT_LABEL;
  return SECTION_SHORT[f];
}

/**
 * Un produit correspond-il au filtre ? Une section seule (`includeUnit` faux) ne garde que les produits
 * liés à cette section ; avec `includeUnit`, les produits « Unité » s'y ajoutent.
 */
export function matchesSectionFilter(
  productSections: readonly Section[],
  filter: ProductSectionFilter,
  includeUnit = false,
): boolean {
  if (filter === "all") return true;
  if (filter === "unit") return productSections.length === 0;
  return productSections.includes(filter) || (includeUnit && productSections.length === 0);
}

/**
 * Sélecteur de produits d'une activité : avec une ou plusieurs sections (plan 26), les produits de ces sections
 * puis les produits « Unité » d'abord (ordre d'origine conservé à l'intérieur de chaque groupe), puis les autres.
 */
export function sortProductsForSection<T extends { sections: readonly Section[] }>(
  items: readonly T[],
  section: Section | null | readonly Section[],
): { featured: T[]; others: T[] } {
  const wanted: readonly Section[] = section === null ? [] : typeof section === "string" ? [section] : section;
  if (wanted.length === 0) return { featured: [], others: [...items] };
  const mine = (p: T) => p.sections.some((s) => wanted.includes(s));
  const own = items.filter(mine);
  const unit = items.filter((p) => p.sections.length === 0);
  const others = items.filter((p) => p.sections.length > 0 && !mine(p));
  return { featured: [...own, ...unit], others };
}
