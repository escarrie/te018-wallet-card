import { describe, expect, it } from "vitest";
import { STOCK_MOVEMENT_REASONS } from "@/lib/domain";
import { canAddToCart, formatStockDelta, STOCK_REASON_LABELS, stockLabel, stockLevel } from "@/lib/stock";

describe("stockLevel / stockLabel", () => {
  it.each([
    [null, 5, "untracked", null],
    [0, 5, "out", "Épuisé"],
    [3, 5, "low", "Stock bas · 3"],
    [5, 5, "low", "Stock bas · 5"],
    [6, 5, "ok", "6 en stock"],
    [2, 0, "ok", "2 en stock"],
    [0, 0, "out", "Épuisé"],
  ] as const)("quantité %s, seuil %s → %s", (q, t, level, label) => {
    expect(stockLevel(q, t)).toBe(level);
    expect(stockLabel(q, t)).toBe(label);
  });
});

describe("canAddToCart", () => {
  it("non suivi : toujours", () => expect(canAddToCart(null, 999)).toBe(true));
  it("plafonné au stock", () => {
    expect(canAddToCart(2, 1)).toBe(true);
    expect(canAddToCart(2, 2)).toBe(false);
    expect(canAddToCart(0, 0)).toBe(false);
  });
});

describe("formatStockDelta", () => {
  it("signé, avec le vrai signe moins", () => {
    expect(formatStockDelta(3)).toBe("+3");
    expect(formatStockDelta(-2)).toBe("−2");
    expect(formatStockDelta(0)).toBe("aucun écart");
  });
});

it("chaque motif de mouvement a un libellé", () => {
  for (const r of STOCK_MOVEMENT_REASONS) expect(STOCK_REASON_LABELS[r]).toBeTruthy();
});
