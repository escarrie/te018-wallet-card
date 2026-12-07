import { describe, expect, it } from "vitest";
import { EXPORT_HEADER, exportRows, type ExportTransaction } from "@/lib/history-export";

const base: ExportTransaction = {
  type: "sale",
  amountCents: -420,
  balanceAfterCents: 580,
  createdAt: new Date("2026-12-07T14:05:09Z"),
  cardNumber: 42,
  firstName: "Léo",
  lastName: "Dubois",
  totem: "Renard",
  activityName: "Bar Éclaireurs",
  paymentMethod: null,
  items: [
    { productName: "Coca-Cola 33 cl", quantity: 2, unitPriceCents: 150, stockAfter: 3 },
    { productName: "Gaufre", quantity: 1, unitPriceCents: 120, stockAfter: null },
  ],
};

describe("exportRows (plan 29)", () => {
  it("en-tête dans l'ordre demandé", () => {
    expect(EXPORT_HEADER.join(";")).toBe(
      "Date;Heure;Activité;Type;Carte;Détenteur;Produit;Quantité;Détail;Montant produit (EUR);Montant total (EUR);Solde carte après (EUR);Stock après",
    );
  });

  it("vente : une ligne par produit, total et solde sur la première seulement", () => {
    const rows = exportRows(base);
    expect(rows).toHaveLength(2);
    for (const r of rows) expect(r).toHaveLength(EXPORT_HEADER.length);
    expect(rows[0]).toEqual([
      "07/12/2026",
      "15:05:09",
      "Bar Éclaireurs",
      "Vente",
      "#042",
      "Léo Dubois · « Renard »",
      "Coca-Cola 33 cl",
      2,
      "2 × 1,50 €",
      "-3,00",
      "-4,20",
      "5,80",
      3,
    ]);
    expect(rows[1].slice(6)).toEqual(["Gaufre", 1, "1 × 1,20 €", "-1,20", "", "", ""]);
  });

  it("recharge : une seule ligne, sans produit", () => {
    const rows = exportRows({ ...base, type: "topup", amountCents: 1000, paymentMethod: "cash", items: [] });
    expect(rows).toHaveLength(1);
    expect(rows[0].slice(3)).toEqual([
      "Recharge",
      "#042",
      "Léo Dubois · « Renard »",
      "",
      "",
      "Recharge (espèces)",
      "",
      "10,00",
      "5,80",
      "",
    ]);
  });

  it("vente sans détail de produits (ancienne donnée) : une ligne", () => {
    expect(exportRows({ ...base, items: [] })).toHaveLength(1);
  });
});
