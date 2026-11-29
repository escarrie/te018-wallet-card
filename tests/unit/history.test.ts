import { describe, expect, it } from "vitest";
import {
  brusselsMidnight,
  csvAmount,
  csvCell,
  csvLine,
  decodeCursor,
  encodeCursor,
  historyQuery,
  parseHistoryFilters,
  periodRange,
  withCardNumber,
} from "@/lib/history";

describe("périodes (Europe/Brussels)", () => {
  it("minuit de Bruxelles en hiver (UTC+1) et en été (UTC+2)", () => {
    expect(brusselsMidnight(2026, 11, 28).toISOString()).toBe("2026-11-27T23:00:00.000Z");
    expect(brusselsMidnight(2026, 7, 1).toISOString()).toBe("2026-06-30T22:00:00.000Z");
  });
  it("aujourd'hui, 7 jours, mois, saison (1er septembre)", () => {
    const now = new Date("2026-11-28T15:00:00Z");
    expect(periodRange("today", now).from?.toISOString()).toBe("2026-11-27T23:00:00.000Z");
    expect(periodRange("7d", now).from?.toISOString()).toBe("2026-11-21T23:00:00.000Z");
    expect(periodRange("month", now).from?.toISOString()).toBe("2026-10-31T23:00:00.000Z");
    expect(periodRange("season", now).from?.toISOString()).toBe("2026-08-31T22:00:00.000Z");
    expect(periodRange("season", new Date("2027-03-01T10:00:00Z")).from?.toISOString()).toBe(
      "2026-08-31T22:00:00.000Z",
    );
    expect(periodRange("all", now).from).toBeNull();
  });
  it("juste après minuit en heure locale = déjà le jour suivant", () => {
    expect(periodRange("today", new Date("2026-11-27T23:30:00Z")).from?.toISOString()).toBe("2026-11-27T23:00:00.000Z");
  });
});

describe("filtres d'URL", () => {
  it("valeurs invalides ignorées, défauts appliqués", () => {
    const f = parseHistoryFilters({ period: "nope", activity: "x", type: "Vente", suspect: "1", q: "  " });
    expect(f).toMatchObject({ period: "7d", activity: undefined, type: "Vente", suspect: true, q: undefined });
    expect(parseHistoryFilters({}, { period: "today" }).period).toBe("today");
  });
  it("aller-retour query string", () => {
    const q = historyQuery({ period: "today", type: "Recharge", suspect: true }, { q: "#042" });
    expect(q).toBe("?period=today&type=Recharge&q=%23042&suspect=1");
    expect(parseHistoryFilters(Object.fromEntries(new URLSearchParams(q)))).toMatchObject({
      period: "today",
      type: "Recharge",
      q: "#042",
      suspect: true,
    });
  });
  it("curseur", () => {
    const id = "11111111-1111-4111-8111-111111111111";
    const d = new Date("2026-11-28T10:00:00.123Z");
    expect(decodeCursor(encodeCursor(d, id))).toEqual({ createdAt: d, id });
    expect(decodeCursor("n'importe|quoi")).toBeNull();
    expect(decodeCursor(undefined)).toBeNull();
  });
});

describe("CSV pour Excel FR", () => {
  it("montants avec virgule, signe", () => {
    expect(csvAmount(150)).toBe("1,50");
    expect(csvAmount(-270)).toBe("-2,70");
    expect(csvAmount(5)).toBe("0,05");
    expect(csvAmount(0)).toBe("0,00");
  });
  it("échappement et neutralisation des formules", () => {
    expect(csvCell('Vente · "Coca"; Ice Tea')).toBe('"Vente · ""Coca""; Ice Tea"');
    expect(csvCell("=SUM(A1)")).toBe("'=SUM(A1)");
    expect(csvCell("-2,70")).toBe("-2,70");
    expect(csvCell("-cmd")).toBe("'-cmd");
    expect(csvCell(null)).toBe("");
    expect(csvLine(["a", 1, "b"])).toBe("a;1;b\r\n");
  });
});

describe("libellé de l'historique", () => {
  it("numéro de carte juste après le type", () => {
    expect(withCardNumber("Recharge (espèces)", 42)).toBe("Recharge · #042 (espèces)");
    expect(withCardNumber("Vente · Coca, Gaufre", 18)).toBe("Vente · #018 · Coca, Gaufre");
    expect(withCardNumber("Vente de carte", 57)).toBe("Vente de carte · #057");
  });
});
