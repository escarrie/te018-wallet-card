import { describe, expect, it } from "vitest";
import { addMonths, dayKey, formatRelativeDay, monthsBetween } from "@/lib/dates";
import { affectsBalance, TRANSACTION_TYPES } from "@/lib/domain";
import { TRANSACTION_STYLES, typesForCategory } from "@/lib/transaction-display";

describe("affectsBalance", () => {
  it("les mouvements de caisse hors solde ne touchent pas le solde", () => {
    expect(affectsBalance("card_sale")).toBe(false);
    expect(affectsBalance("engraving")).toBe(false);
    expect(affectsBalance("card_return_refund")).toBe(false);
  });
  it("les autres types touchent le solde", () => {
    for (const t of [
      "topup",
      "sale",
      "manual_debit",
      "transfer_in",
      "transfer_out",
      "balance_refund",
      "balance_to_unit",
      "expiry_to_unit",
      "adjustment",
    ] as const) {
      expect(affectsBalance(t)).toBe(true);
    }
  });
  it("chaque type a un style d'affichage", () => {
    for (const t of TRANSACTION_TYPES) expect(TRANSACTION_STYLES[t]).toBeDefined();
    expect(typesForCategory("Transfert").sort()).toEqual(["transfer_in", "transfer_out"]);
  });
});

describe("dates", () => {
  const now = new Date("2026-11-28T15:00:00+01:00");
  it("formate aujourd'hui / hier / date", () => {
    expect(formatRelativeDay(new Date("2026-11-28T14:42:00+01:00"), now)).toBe("aujourd'hui, 14:42");
    expect(formatRelativeDay(new Date("2026-11-27T10:05:00+01:00"), now)).toBe("hier, 10:05");
    expect(formatRelativeDay(new Date("2025-09-14T10:05:00+02:00"), now)).toBe("14/09/2025");
  });
  it("clé de jour dans le fuseau de Bruxelles", () => {
    expect(dayKey(new Date("2026-11-27T23:30:00Z"))).toBe("2026-11-28");
  });
  it("mois écoulés et ajout de mois", () => {
    expect(monthsBetween(new Date("2025-01-30"), new Date("2026-11-28"))).toBe(21);
    expect(monthsBetween(new Date("2024-11-28"), new Date("2026-11-28"))).toBe(24);
    expect(addMonths(new Date(2026, 0, 31), 1).getDate()).toBe(28);
    expect(addMonths(new Date(2024, 10, 10), 24).getFullYear()).toBe(2026);
  });
});

describe("sections multiples", async () => {
  const { formatSections, toggleSection } = await import("@/lib/domain");
  it("formate dans l'ordre de l'unité", () => {
    expect(formatSections(["pionniers", "baladins"])).toBe("Baladins, Pionniers");
    expect(formatSections(["staff", "iama", "pionniers"])).toBe("Pionniers, Iama, Staff d'Unité");
    expect(formatSections([])).toBe("");
    expect(formatSections(null)).toBe("");
  });
  it("ajoute / retire une section en gardant l'ordre", () => {
    expect(toggleSection([], "eclaireurs")).toEqual(["eclaireurs"]);
    expect(toggleSection(["pionniers"], "baladins")).toEqual(["baladins", "pionniers"]);
    expect(toggleSection(["baladins", "pionniers"], "baladins")).toEqual(["pionniers"]);
  });
});
