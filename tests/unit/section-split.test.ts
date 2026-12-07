import { describe, expect, it } from "vitest";
import {
  attributeLine,
  bpToPercentInput,
  equalShares,
  formatShare,
  lineWeights,
  parsePercentToBp,
  splitCents,
  validateShares,
} from "@/lib/section-split";

const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);

describe("splitCents", () => {
  it("la somme des parts vaut toujours le total", () => {
    for (const amount of [0, 1, 2, 7, 100, 101, 999, 123457]) {
      for (const w of [[1], [1, 1], [1, 1, 1], [6000, 4000], [3334, 3333, 3333], [1, 0, 2], [7, 13, 80]]) {
        expect(sum(splitCents(amount, w))).toBe(amount);
      }
    }
  });
  it("1 centime sur 3 sections → au premier", () => expect(splitCents(1, [1, 1, 1])).toEqual([1, 0, 0]));
  it("10 centimes à 60 / 40", () => expect(splitCents(10, [6000, 4000])).toEqual([6, 4]));
  it("plus grand reste", () => expect(splitCents(100, [1, 1, 1])).toEqual([34, 33, 33]));
  it("poids nul → rien", () => expect(splitCents(10, [1, 0, 1])).toEqual([5, 0, 5]));
  it("tous les poids nuls → tout au premier", () => expect(splitCents(10, [0, 0])).toEqual([10, 0]));
  it("montant négatif (remboursement)", () => {
    expect(splitCents(-100, [1, 1, 1])).toEqual([-34, -33, -33]);
    expect(sum(splitCents(-7, [1, 1]))).toBe(-7);
  });
  it("aucun poids → aucune part", () => expect(splitCents(10, [])).toEqual([]));
});

describe("equalShares", () => {
  it("parts égales dans l'ordre des sections, somme = 100 %", () => {
    expect(equalShares(["pionniers", "louveteaux"])).toEqual([
      { section: "louveteaux", shareBp: 5000 },
      { section: "pionniers", shareBp: 5000 },
    ]);
    const three = equalShares(["baladins", "louveteaux", "eclaireurs"]);
    expect(three.map((s) => s.shareBp)).toEqual([3334, 3333, 3333]);
    expect(equalShares([])).toEqual([]);
  });
});

describe("validateShares", () => {
  it("accepte ≤ 100 %", () => {
    expect(validateShares([{ section: "baladins", shareBp: 6000 }])).toBeNull();
    expect(validateShares([])).toBeNull();
  });
  it("refuse doublon, > 100 %, valeur invalide", () => {
    expect(
      validateShares([
        { section: "baladins", shareBp: 10 },
        { section: "baladins", shareBp: 10 },
      ]),
    ).toMatch(/deux fois/);
    expect(
      validateShares([
        { section: "baladins", shareBp: 6000 },
        { section: "pionniers", shareBp: 5000 },
      ]),
    ).toMatch(/100 %/);
    expect(validateShares([{ section: "baladins", shareBp: 1.5 }])).toMatch(/invalide/);
  });
});

describe("règle de répartition d'une ligne", () => {
  const act = [
    { section: "louveteaux" as const, shareBp: 6000 },
    { section: "eclaireurs" as const, shareBp: 4000 },
  ];
  it("1. le produit a une section → tout à elle, quelle que soit l'activité", () => {
    expect([...attributeLine(250, ["baladins"], act)]).toEqual([["baladins", 250]]);
  });
  it("1. plusieurs sections du produit → parts égales", () => {
    expect([...attributeLine(101, ["pionniers", "baladins"], act)]).toEqual([
      ["baladins", 51],
      ["pionniers", 50],
    ]);
  });
  it("2. produit « Unité » dans une activité 60 / 40", () => {
    expect([...attributeLine(1000, [], act)]).toEqual([
      ["louveteaux", 600],
      ["eclaireurs", 400],
    ]);
  });
  it("2. total < 100 % → le reste à l'Unité", () => {
    expect([...attributeLine(1000, [], [{ section: "pionniers", shareBp: 7000 }])]).toEqual([
      ["pionniers", 700],
      ["unit", 300],
    ]);
  });
  it("2. une part à 0 % est ignorée", () => {
    expect([...lineWeights([], [{ section: "pionniers", shareBp: 0 }])]).toEqual([["unit", 1]]);
  });
  it("3. ni section produit ni activité → Unité", () => {
    expect([...attributeLine(150, [], [])]).toEqual([["unit", 150]]);
  });
});

describe("saisie et affichage des pourcentages", () => {
  it.each([
    ["50", 5000],
    ["33,34", 3334],
    ["33.3", 3330],
    ["100", 10000],
    ["0", 0],
  ])("%s → %d", (v, bp) => expect(parsePercentToBp(v)).toBe(bp));
  it.each(["", "abc", "101", "-5", "12,345"])("« %s » refusé", (v) => expect(parsePercentToBp(v)).toBeNull());
  it("affichage", () => {
    expect(formatShare(3334)).toBe("33,34 %");
    expect(formatShare(5000)).toBe("50 %");
    expect(bpToPercentInput(3334)).toBe("33,34");
    expect(bpToPercentInput(10000)).toBe("100");
  });
});
