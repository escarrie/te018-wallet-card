import "server-only";
import { and, eq, gte, inArray } from "drizzle-orm";
import { z } from "zod";
import { activities, activityProducts, products, transactionItems, transactions } from "@/db/schema";
import { DomainError } from "@/server/errors";
import { debitCard } from "./cards-common";
import { type OperationContext, runOperation } from "./operation";
import { getSettings } from "./settings";
import { recordSaleMovements, reserveStock } from "./stock";

const sellSchema = z.object({
  cardId: z.string().uuid(),
  items: z.array(z.object({ productId: z.string().uuid(), quantity: z.number().int().min(1).max(99) })).max(50),
  activityId: z.string().uuid().optional(),
});

export interface SaleResult extends Record<string, unknown> {
  cardId: string;
  transactionId: string;
  totalCents: number;
  balanceCents: number;
  suspicious: boolean;
  items: { productId: string; name: string; quantity: number; unitPriceCents: number }[];
}

/**
 * Vente de produits : prix et coûts RECALCULÉS côté serveur (snapshot dans transaction_items),

 * décrément du stock des produits suivis (plan 25), débit atomique, drapeau `suspicious` si la carte a déjà été débitée dans la fenêtre configurée.
 */
export async function sell(input: z.input<typeof sellSchema>, ctx: OperationContext) {
  const data = sellSchema.parse(input);
  // Regroupe les doublons (même produit envoyé deux fois).
  const quantities = new Map<string, number>();
  for (const it of data.items) quantities.set(it.productId, (quantities.get(it.productId) ?? 0) + it.quantity);
  if (quantities.size === 0) throw new DomainError("EMPTY_CART");

  return runOperation<SaleResult>("sale", ctx, async (tx, groupId) => {
    const now = new Date();
    const ids = [...quantities.keys()];

    if (data.activityId) {
      const [activity] = await tx.select().from(activities).where(eq(activities.id, data.activityId));
      if (!activity) throw new DomainError("ACTIVITY_NOT_FOUND");
      if (!activity.isOpen) throw new DomainError("ACTIVITY_CLOSED");
      const allowed = await tx
        .select({ productId: activityProducts.productId })
        .from(activityProducts)
        .where(and(eq(activityProducts.activityId, data.activityId), inArray(activityProducts.productId, ids)));
      if (allowed.length !== ids.length) throw new DomainError("PRODUCT_UNAVAILABLE");
    }

    const rows = await tx
      .select()
      .from(products)
      .where(and(inArray(products.id, ids), eq(products.active, true)));
    if (rows.length !== ids.length) throw new DomainError("PRODUCT_UNAVAILABLE");

    const lines = rows.map((p) => ({
      productId: p.id,
      productName: p.name,
      quantity: quantities.get(p.id)!,
      unitPriceCents: p.priceCents,
      unitCostCents: p.costCents,
    }));
    const totalCents = lines.reduce((sum, l) => sum + l.unitPriceCents * l.quantity, 0);
    if (totalCents <= 0) throw new DomainError("INVALID_AMOUNT");

    // Stock (plan 25) : décrément atomique des produits suivis, avant le débit (même transaction SQL).
    const reservations = await reserveStock(
      tx,
      rows.map((p) => ({
        productId: p.id,
        productName: p.name,
        quantity: quantities.get(p.id)!,
        stockQuantity: p.stockQuantity,
      })),
    );

    const { suspicious_window_seconds: windowSec } = await getSettings(tx);
    const balanceCents = await debitCard(tx, data.cardId, totalCents, now);

    let suspicious = false;
    if (windowSec > 0) {
      const since = new Date(now.getTime() - windowSec * 1000);
      const recent = await tx
        .select({ id: transactions.id })
        .from(transactions)
        .where(
          and(
            eq(transactions.cardId, data.cardId),
            inArray(transactions.type, ["sale", "manual_debit"]),
            gte(transactions.createdAt, since),
          ),
        )
        .limit(1);
      suspicious = recent.length > 0;
    }

    const [t] = await tx
      .insert(transactions)
      .values({
        cardId: data.cardId,
        type: "sale",
        amountCents: -totalCents,
        balanceAfterCents: balanceCents,
        userId: ctx.userId,
        activityId: data.activityId,
        suspicious,
        groupId,
        createdAt: now,
      })
      .returning({ id: transactions.id });
    await tx.insert(transactionItems).values(lines.map((l) => ({ ...l, transactionId: t.id })));
    await recordSaleMovements(tx, reservations, t.id, ctx.userId);

    return {
      cardId: data.cardId,
      transactionId: t.id,
      totalCents,
      balanceCents,
      suspicious,
      items: lines.map((l) => ({
        productId: l.productId,
        name: l.productName,
        quantity: l.quantity,
        unitPriceCents: l.unitPriceCents,
      })),
    };
  });
}
