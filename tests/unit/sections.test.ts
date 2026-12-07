import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { SECTIONS } from "@/lib/domain";
import {
  matchesSectionFilter,
  normalizeSections,
  parseProductSectionFilter,
  productSectionFilterLabel,
  SECTION_COLORS,
  sectionBadgeInfo,
  sectionCssVar,
  sortProductsForSection,
} from "@/lib/sections";

/** Luminance relative WCAG 2.x d'une couleur #RRGGBB. */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe("couleurs des sections", () => {
  it("chaque section a une couleur pleine et un texte blanc lisible (≥ 4,5:1)", () => {
    for (const s of SECTIONS) {
      const c = SECTION_COLORS[s];
      expect(c.bg).toMatch(/^#[0-9A-F]{6}$/i);
      expect(c.fg.toUpperCase()).toBe("#FFFFFF");
      expect(contrast(c.bg, c.fg)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("couleurs demandées : Baladins bleu foncé, Louveteaux vert foncé, Éclaireurs bleu roi, Pionniers rouge", () => {
    expect(SECTION_COLORS.baladins.bg).toBe("#0F2259");
    expect(SECTION_COLORS.louveteaux.bg).toBe("#1E6B3A");
    expect(SECTION_COLORS.eclaireurs.bg).toBe("#2647B5");
    expect(SECTION_COLORS.pionniers.bg).toBe("#C8102E");
    // Baladins plus foncé que le bleu primaire, distinct des Éclaireurs.
    expect(luminance(SECTION_COLORS.baladins.bg)).toBeLessThan(luminance("#1B3A8F"));
  });

  it("les variables CSS --section-<id> reprennent exactement SECTION_COLORS", () => {
    const css = readFileSync(path.join(process.cwd(), "src/app/globals.css"), "utf8");
    for (const s of SECTIONS) {
      const m = css.match(new RegExp(`${sectionCssVar(s)}:\\s*(#[0-9a-fA-F]{6})`));
      expect(m?.[1].toUpperCase(), s).toBe(SECTION_COLORS[s].bg);
      expect(css).toContain(`--color-section-${s}: var(${sectionCssVar(s)})`);
    }
  });

  it("pastille : abréviation, nom complet, « Unité » en ardoise", () => {
    expect(sectionBadgeInfo("baladins")).toMatchObject({ short: "BAL", label: "Baladins", bg: "#0F2259" });
    expect(sectionBadgeInfo(null)).toMatchObject({ short: "—", label: "Unité", bg: "#EEF0F4" });
  });
});

describe("sections d'un produit", () => {
  it("normalisation : doublons retirés, ordre de l'unité", () => {
    expect(normalizeSections(["pionniers", "baladins", "pionniers"])).toEqual(["baladins", "pionniers"]);
    expect(normalizeSections([])).toEqual([]);
  });

  it("filtre de liste", () => {
    expect(parseProductSectionFilter("pionniers")).toBe("pionniers");
    expect(parseProductSectionFilter("unit")).toBe("unit");
    expect(parseProductSectionFilter("xyz")).toBe("all");
    expect(parseProductSectionFilter(undefined)).toBe("all");
    expect(productSectionFilterLabel("all")).toBe("Toutes");
    expect(productSectionFilterLabel("unit")).toBe("Unité");
    expect(productSectionFilterLabel("eclaireurs")).toBe("ÉCL");

    expect(matchesSectionFilter(["pionniers"], "all")).toBe(true);
    expect(matchesSectionFilter([], "unit")).toBe(true);
    expect(matchesSectionFilter(["pionniers"], "unit")).toBe(false);
    expect(matchesSectionFilter(["eclaireurs", "pionniers"], "pionniers")).toBe(true);
    expect(matchesSectionFilter([], "pionniers")).toBe(false);
    expect(matchesSectionFilter([], "pionniers", true)).toBe(true);
    expect(matchesSectionFilter(["baladins"], "pionniers", true)).toBe(false);
  });

  it("sélecteur de l'activité : section, puis Unité, puis les autres (ordre conservé)", () => {
    const items = [
      { id: "a", sections: ["baladins" as const] },
      { id: "b", sections: [] },
      { id: "c", sections: ["pionniers" as const] },
      { id: "d", sections: ["eclaireurs" as const, "pionniers" as const] },
      { id: "e", sections: [] },
    ];
    const r = sortProductsForSection(items, "pionniers");
    expect(r.featured.map((p) => p.id)).toEqual(["c", "d", "b", "e"]);
    expect(r.others.map((p) => p.id)).toEqual(["a"]);
    // Plan 26 : plusieurs sections → union des produits des sections, puis « Unité ».
    const multi = sortProductsForSection(items, ["pionniers", "baladins"]);
    expect(multi.featured.map((p) => p.id)).toEqual(["a", "c", "d", "b", "e"]);
    expect(multi.others).toEqual([]);
    expect(sortProductsForSection(items, []).featured).toEqual([]);
    const none = sortProductsForSection(items, null);
    expect(none.featured).toEqual([]);
    expect(none.others.map((p) => p.id)).toEqual(["a", "b", "c", "d", "e"]);
  });
});
