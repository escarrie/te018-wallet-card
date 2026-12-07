import { beforeEach, describe, expect, it } from "vitest";
import { freshDb, makeCard, makeCatalog, op } from "../helpers/fixtures";
import { parseHistoryFilters } from "@/lib/history";
import { exportRows } from "@/lib/history-export";
import { iterateHistoryExport } from "@/server/queries/history";
import { sell } from "@/server/services/sale";
import { setStockTracking } from "@/server/services/stock";

let admin: string;
beforeEach(async () => {
  admin = await freshDb();
});

describe("export CSV : une ligne par produit (plan 29)", () => {
  it("vente de 2 produits → 2 lignes ; stock après pour le produit suivi seulement", async () => {
    const { coca, gaufre, bar } = await makeCatalog();
    const { cardId } = await makeCard(admin, 1000);
    await setStockTracking({ productId: coca.id, enabled: true, initial: 5 }, admin);
    await sell(
      {
        cardId,
        activityId: bar.id,
        items: [
          { productId: coca.id, quantity: 2 },
          { productId: gaufre.id, quantity: 1 },
        ],
      },
      op(admin),
    );
    const all = [];
    for await (const t of iterateHistoryExport(parseHistoryFilters({ period: "all", card: cardId }))) all.push(t);
    const sale = all.find((t) => t.type === "sale")!;
    expect(sale.items.map((i) => [i.productName, i.quantity, i.unitPriceCents, i.stockAfter])).toEqual([
      ["Coca-Cola 33 cl", 2, 150, 3],
      ["Gaufre de Liège", 1, 120, null],
    ]);
    const rows = exportRows(sale);
    expect(rows).toHaveLength(2);
    expect(rows.map((r) => [r[2], r[3], r[6], r[7], r[9], r[10], r[11], r[12]])).toEqual([
      ["Bar Éclaireurs", "Vente", "Coca-Cola 33 cl", 2, "-3,00", "-4,20", "5,80", 3],
      ["Bar Éclaireurs", "Vente", "Gaufre de Liège", 1, "-1,20", "", "", ""],
    ]);
    // Les autres opérations (recharge…) restent sur une ligne.
    const topup = all.find((t) => t.type === "topup")!;
    expect(exportRows(topup)).toHaveLength(1);
  });
});
