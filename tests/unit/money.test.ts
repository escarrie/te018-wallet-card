import { describe, expect, it } from "vitest";
import { computeMargin, formatCents, keypadEntryToCents, parseEuroToCents } from "@/lib/money";

/** Remplace les espaces insécables par des espaces simples pour lisibilité des assertions. */
const plain = (s: string) => s.replace(/[  ]/g, " ");

describe("formatCents", () => {
  it.each([
    [0, "0,00 €"],
    [5, "0,05 €"],
    [50, "0,50 €"],
    [1350, "13,50 €"],
    [100000, "1 000,00 €"],
    [128450, "1 284,50 €"],
    [123456789, "1 234 567,89 €"],
  ])("%i → %s", (cents, expected) => {
    expect(plain(formatCents(cents))).toBe(expected);
  });

  it("utilise le signe moins typographique pour les négatifs", () => {
    expect(plain(formatCents(-270))).toBe("−2,70 €");
    expect(plain(formatCents(-128450))).toBe("−1 284,50 €");
  });

  it("option signed : + pour les positifs, rien pour zéro", () => {
    expect(plain(formatCents(1000, { signed: true }))).toBe("+10,00 €");
    expect(plain(formatCents(0, { signed: true }))).toBe("0,00 €");
    expect(plain(formatCents(-100, { signed: true }))).toBe("−1,00 €");
  });

  it("option noSymbol", () => {
    expect(formatCents(150, { noSymbol: true })).toBe("1,50");
  });

  it("utilise des espaces insécables (pas de retour à la ligne entre le montant et €)", () => {
    expect(formatCents(1350)).toBe("13,50 €");
    expect(formatCents(128450)).toBe("1 284,50 €");
  });

  it("refuse les montants non entiers", () => {
    expect(() => formatCents(1.5)).toThrow(TypeError);
    expect(() => formatCents(Number.NaN)).toThrow(TypeError);
  });
});

describe("parseEuroToCents", () => {
  it.each([
    ["1,50", 150],
    ["1.5", 150],
    ["2", 200],
    ["0,05", 5],
    ["  3 € ", 300],
    ["1 284,50", 128450],
    ["1 284,50", 128450],
    ["10,", 1000],
    ["0", 0],
  ])("%s → %i", (input, expected) => {
    expect(parseEuroToCents(input)).toBe(expected);
  });

  it.each(["", "abc", "1,505", "-2", "1,2,3", "1.234,5", "€"])("refuse « %s »", (input) => {
    expect(parseEuroToCents(input)).toBeNull();
  });

  it("accepte un nombre", () => {
    expect(parseEuroToCents(1.1)).toBe(110);
    expect(parseEuroToCents(-1)).toBeNull();
    expect(parseEuroToCents(null)).toBeNull();
  });
});

describe("keypadEntryToCents / computeMargin", () => {
  it("convertit la saisie du pavé", () => {
    expect(keypadEntryToCents("")).toBe(0);
    expect(keypadEntryToCents("12,5")).toBe(1250);
  });

  it("calcule la marge en € et en %", () => {
    expect(computeMargin(150, 60)).toEqual({ marginCents: 90, percent: 60 });
    expect(computeMargin(0, 0)).toEqual({ marginCents: 0, percent: 0 });
    expect(computeMargin(100, 120)).toEqual({ marginCents: -20, percent: -20 });
  });
});
