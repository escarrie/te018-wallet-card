import { describe, expect, it } from "vitest";
import { hourRange, percentShares } from "@/lib/dashboard";

describe("parts en %", () => {
  it("totalisent toujours 100", () => {
    expect(percentShares([2226, 1540, 323])).toEqual([54, 38, 8]);
    expect(percentShares([1, 1, 1])).toEqual([34, 33, 33]);
    expect(percentShares([5])).toEqual([100]);
  });
  it("total nul → zéros", () => {
    expect(percentShares([0, 0])).toEqual([0, 0]);
    expect(percentShares([])).toEqual([]);
  });
});

describe("plage horaire", () => {
  it("10 h → 21 h par défaut, élargie si besoin", () => {
    expect(hourRange([])).toHaveLength(12);
    expect(hourRange([{ hour: 8 }, { hour: 23 }])).toEqual(Array.from({ length: 16 }, (_, i) => 8 + i));
  });
});
