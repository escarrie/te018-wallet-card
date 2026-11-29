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
    expect(sectionBadge("eclaireurs")).toMatchObject({ short: "ÉCL", fg: "#1B3A8F" });
    expect(sectionBadge("pionniers")).toMatchObject({ short: "PIO", fg: "#9F1239" });
    expect(sectionBadge(null).label).toBe("Unité");
  });
});
