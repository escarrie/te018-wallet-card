import { describe, expect, it } from "vitest";
import { computeExpiry } from "@/lib/expiry";
import { transactionLabel, transactionMeta } from "@/lib/transaction-label";

const S = { expiry_months: 24, expiry_alert_months: 2 };

describe("computeExpiry", () => {
  it("carte utilisée récemment : pas d'alerte", () => {
    const e = computeExpiry(new Date("2026-11-01T12:00:00Z"), S, new Date("2026-11-29T12:00:00Z"));
    expect(e).toMatchObject({ soon: false, monthsInactive: 0, monthsLeft: 23 });
    expect(e.expiresAt.toISOString().slice(0, 10)).toBe("2028-11-01");
  });
  it("22 mois sans transaction : alerte « expire bientôt » (2 mois)", () => {
    const e = computeExpiry(new Date("2025-01-20T12:00:00Z"), S, new Date("2026-11-29T12:00:00Z"));
    expect(e).toMatchObject({ soon: true, monthsInactive: 22, monthsLeft: 1, monthsLeftRounded: 2 });
    expect(e.expiresAt.toISOString().slice(0, 10)).toBe("2027-01-20");
  });
  it("juste avant la fenêtre d'alerte, puis au-delà de l'échéance", () => {
    expect(computeExpiry(new Date("2025-02-01T12:00:00Z"), S, new Date("2026-11-29T12:00:00Z")).soon).toBe(false);
    expect(computeExpiry(new Date("2024-10-01T12:00:00Z"), S, new Date("2026-11-29T12:00:00Z")).soon).toBe(false);
  });
  it("alerte désactivée (0 mois)", () => {
    expect(
      computeExpiry(
        new Date("2025-01-20T12:00:00Z"),
        { expiry_months: 24, expiry_alert_months: 0 },
        new Date("2026-11-29T12:00:00Z"),
      ).soon,
    ).toBe(false);
  });
});

describe("libellés de transaction", () => {
  const now = new Date("2026-11-29T15:00:00Z");
  it("vente avec produits, recharge, transferts", () => {
    expect(
      transactionLabel({ type: "sale", amountCents: -270, createdAt: now, itemNames: ["Ice Tea", "Gaufre"] }),
    ).toBe("Vente · Ice Tea, Gaufre");
    expect(transactionLabel({ type: "topup", amountCents: 1000, createdAt: now, paymentMethod: "cash" })).toBe(
      "Recharge (espèces)",
    );
    expect(transactionLabel({ type: "manual_debit", amountCents: -250, createdAt: now, note: "Entrée piscine" })).toBe(
      "Débit manuel · Entrée piscine",
    );
    expect(transactionLabel({ type: "transfer_out", amountCents: -840, createdAt: now, relatedCardNumber: 57 })).toBe(
      "Transfert vers #057",
    );
    expect(transactionLabel({ type: "transfer_in", amountCents: 840, createdAt: now, relatedCardNumber: 31 })).toBe(
      "Transfert depuis #031",
    );
    expect(transactionLabel({ type: "expiry_to_unit", amountCents: -420, createdAt: now })).toBe(
      "Péremption · reversement à l'unité",
    );
  });
  it("méta : jour, heure, activité, utilisateur (ou automatique)", () => {
    const t = new Date("2026-11-29T14:42:00Z");
    expect(
      transactionMeta(
        { type: "sale", amountCents: -270, createdAt: t, activityName: "Bar Éclaireurs", username: "castor" },
        now,
      ),
    ).toBe("Aujourd'hui 15:42 · Bar Éclaireurs · castor");
    expect(
      transactionMeta({ type: "expiry_to_unit", amountCents: -420, createdAt: new Date("2026-11-10T10:00:00Z") }, now),
    ).toBe("10/11/2026 · automatique");
  });
});
