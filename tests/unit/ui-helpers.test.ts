import { describe, expect, it } from "vitest";
import { parseCardNumber } from "@/components/card-number-search";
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
