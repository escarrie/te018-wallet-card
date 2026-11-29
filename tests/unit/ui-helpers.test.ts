import { describe, expect, it } from "vitest";
import { parseCardNumber } from "@/lib/card-number";
import { applyKeypadKey, keypadDisplay } from "@/components/numeric-keypad";
import { formatCardNumber } from "@/components/wood-card";

describe("pavé numérique", () => {
  const type = (keys: string[], start = "") => keys.reduce((e, k) => applyKeypadKey(e, k), start);
  it("saisit des euros et centimes", () => {
    expect(type(["1", "2", ",", "5"])).toBe("12,5");
    expect(type(["1", ",", "5", "0", "9"])).toBe("1,50");
  });
  it("une seule virgule, virgule initiale → 0,", () => {
    expect(type([",", ",", "5"])).toBe("0,5");
  });
  it("remplace le zéro de tête et limite à 5 chiffres", () => {
    expect(type(["0", "7"])).toBe("7");
    expect(type(["9", "9", "9", "9", "9", "9"])).toBe("99999");
  });
  it("efface", () => {
    expect(type(["del"], "12,5")).toBe("12,");
    expect(type(["del"], "")).toBe("");
  });
  it("affiche ,00 si pas de décimales", () => {
    expect(keypadDisplay("")).toBe("0,00");
    expect(keypadDisplay("10")).toBe("10,00");
    expect(keypadDisplay("10,5")).toBe("10,5");
  });
});

describe("numéro de carte", () => {
  it("parse #042, 42, espaces", () => {
    expect(parseCardNumber("#042")).toBe(42);
    expect(parseCardNumber(" 42 ")).toBe(42);
    expect(parseCardNumber("0")).toBeNull();
    expect(parseCardNumber("abc")).toBeNull();
    expect(parseCardNumber("")).toBeNull();
  });
  it("formate sur 3 chiffres", () => {
    expect(formatCardNumber(42)).toBe("#042");
    expect(formatCardNumber(1234)).toBe("#1234");
    expect(formatCardNumber(null)).toBe("#—");
  });
});

describe("catalogue (affichage)", async () => {
  const { categoryColor, initialOf, productCountLabel } = await import("@/lib/catalog");
  const { marginLabel, centsToInput } = await import("@/lib/product-display");
  it("marge, saisie, libellés", () => {
    expect(marginLabel(150, 65)).toBe("0,85 € · 57 %");
    expect(centsToInput(150)).toBe("1,50");
    expect(centsToInput(null)).toBe("");
    expect(productCountLabel(0)).toBe("Aucun produit");
    expect(productCountLabel(1)).toBe("1 produit");
    expect(productCountLabel(5)).toBe("5 produits");
    expect(initialOf(" éclair")).toBe("É");
    expect(categoryColor("inconnue").label).toBe("Ardoise");
    expect(categoryColor("red").fg).toBe("#9F1239");
  });
});

describe("uuidv4 (repli hors contexte sécurisé)", async () => {
  const { uuidv4 } = await import("@/lib/uuid");
  it("format v4, même sans crypto.randomUUID", () => {
    const re = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
    expect(uuidv4()).toMatch(re);
    const original = globalThis.crypto.randomUUID;
    Object.defineProperty(globalThis.crypto, "randomUUID", { value: undefined, configurable: true });
    try {
      const ids = new Set(Array.from({ length: 50 }, () => uuidv4()));
      expect(ids.size).toBe(50);
      for (const id of ids) expect(id).toMatch(re);
    } finally {
      Object.defineProperty(globalThis.crypto, "randomUUID", { value: original, configurable: true });
    }
  });
});
