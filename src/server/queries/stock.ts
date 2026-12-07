import "server-only";
import { and, asc, desc, eq, isNotNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { products, stockMovements, users } from "@/db/schema";

/** Mouvements d'un produit, du plus récent au plus ancien. */
export async function listStockMovements(productId: string, limit = 50) {
  return db
    .select({
      id: stockMovements.id,
      delta: stockMovements.delta,
      reason: stockMovements.reason,
      quantityAfter: stockMovements.quantityAfter,
      note: stockMovements.note,
      createdAt: stockMovements.createdAt,
      user: users.username,
    })
    .from(stockMovements)
    .leftJoin(users, eq(users.id, stockMovements.userId))
    .where(eq(stockMovements.productId, productId))
    .orderBy(desc(stockMovements.createdAt), desc(stockMovements.id))
    .limit(limit);
}

/** Produits suivis dont le stock est au seuil d'alerte ou en dessous (0 = alerte désactivée). */
export async function lowStockProducts(threshold: number) {
  if (threshold <= 0) return [];
  return db
    .select({ id: products.id, name: products.name, stockQuantity: products.stockQuantity })
    .from(products)
    .where(
      and(eq(products.active, true), isNotNull(products.stockQuantity), sql`${products.stockQuantity} <= ${threshold}`),
    )
    .orderBy(asc(products.stockQuantity), asc(products.name));
}
