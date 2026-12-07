import { describe, expect, it } from "vitest";
import { activityStatus, chipPreview, monthYearLabel, productsLabel, sectionBadge, todayIso } from "@/lib/activities";

describe("activités", () => {
  it("statut dérivé : ouverte > planifiée (date future) > terminée", () => {
    expect(activityStatus({ isOpen: true, startsOn: "2020-01-01" }, "2026-11-29")).toBe("open");
    expect(activityStatus({ isOpen: false, startsOn: "2027-07-14" }, "2026-11-29")).toBe("planned");
    expect(activityStatus({ isOpen: false, startsOn: "2026-11-29" }, "2026-11-29")).toBe("ended");
    expect(activityStatus({ isOpen: false, startsOn: null }, "2026-11-29")).toBe("ended");
  });
  it("date du jour à Bruxelles", () => {
    expect(todayIso(new Date("2026-11-28T23:30:00Z"))).toBe("2026-11-29");
  });
  it("libellés", () => {
    expect(monthYearLabel("2027-07-14")).toBe("Juillet 2027");
    expect(productsLabel(0)).toBe("aucun produit");
    expect(productsLabel(6)).toBe("6 produits");
    expect(chipPreview(["a", "b", "c", "d", "e", "f"])).toEqual(["a", "b", "c", "d", "+2"]);
    expect(chipPreview(["a", "b"])).toEqual(["a", "b"]);
    expect(sectionBadge("eclaireurs")).toMatchObject({ short: "ÉCL", bg: "#2647B5", fg: "#FFFFFF" });
    expect(sectionBadge("pionniers")).toMatchObject({ short: "PIO", bg: "#C8102E", fg: "#FFFFFF" });
    expect(sectionBadge("iama")).toMatchObject({ short: "IAM", label: "Iama", bg: "#0E6B6B", fg: "#FFFFFF" });
    expect(sectionBadge(null).label).toBe("Unité");
  });
});

describe("clôture : montants à rendre", async () => {
  const { closeTotals } = await import("@/lib/card-lifecycle");
  it("carte rendue, 13,50 € remboursés → 14,50 €", () => {
    expect(
      closeTotals({ motive: "returned", destination: "refund", balanceCents: 1350, returnRefundCents: 100 }),
    ).toEqual({ reprise: 100, refund: 1350, toUnit: 0, total: 1450 });
  });
  it("carte gravée rendue : caution non rendue, seul le solde est remboursé", () => {
    expect(
      closeTotals({
        motive: "returned",
        destination: "refund",
        balanceCents: 1350,
        returnRefundCents: 100,
        engraved: true,
      }),
    ).toEqual({ reprise: 0, refund: 1350, toUnit: 0, total: 1350 });
  });
  it("départ, solde reversé à l'unité → rien à rendre", () => {
    expect(closeTotals({ motive: "left", destination: "unit", balanceCents: 1350, returnRefundCents: 100 })).toEqual({
      reprise: 0,
      refund: 0,
      toUnit: 1350,
      total: 0,
    });
  });
});
