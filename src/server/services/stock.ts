import "server-only";
import { and, asc, eq, isNotNull, sql } from "drizzle-orm";
import { z } from "zod";
import { db, type Tx } from "@/db";
import { products, stockMovements } from "@/db/schema";
import { DomainError } from "@/server/errors";

/**
 * Stock des produits (plan 25) : quantités seulement. `products.stock_quantity` (null = non suivi) est le cache
 * du journal `stock_movements`, en ajout seul. Chaque fonction = une transaction SQL.
 */

const quantity = z.number().int().min(0).max(100_000);
const note = z.string().trim().max(200).optional();

async function lockProduct(tx: Tx, productId: string) {
  const [row] = await tx
    .select({ id: products.id, stockQuantity: products.stockQuantity })
    .from(products)
    .where(eq(products.id, productId))
    .for("update");
  if (!row) throw new DomainError("PRODUCT_NOT_FOUND");
  return row;
}

async function insertMovement(
  tx: Tx,
  m: {
    productId: string;
    delta: number;
    reason: "sale" | "restock" | "correction" | "merge";
    quantityAfter: number;
    userId: string | null;
    transactionId?: string;
    note?: string;
  },
) {
  if (m.delta === 0) return;
  await tx.insert(stockMovements).values(m);
}

/**
 * Active (avec une quantité initiale = inventaire de départ) ou désactive le suivi du stock.
 * La désactivation ramène le journal à 0 (mouvement de correction) puis met le cache à null.
 */
export async function setStockTracking(
  input: { productId: string; enabled: boolean; initial?: number; note?: string },
  userId: string | null,
) {
  const data = z
    .object({ productId: z.string().uuid(), enabled: z.boolean(), initial: quantity.default(0), note })
    .parse(input);
  return db.transaction(async (tx) => {
    const row = await lockProduct(tx, data.productId);
    if (data.enabled) {
      if (row.stockQuantity !== null) return row.stockQuantity;
      await tx.update(products).set({ stockQuantity: data.initial }).where(eq(products.id, row.id));
      await insertMovement(tx, {
        productId: row.id,
        delta: data.initial,
        reason: "correction",
        quantityAfter: data.initial,
        userId,
        note: data.note ?? "Suivi du stock activé",
      });
      return data.initial;
    }
    if (row.stockQuantity === null) return null;
    await insertMovement(tx, {
      productId: row.id,
      delta: -row.stockQuantity,
      reason: "correction",
      quantityAfter: 0,
      userId,
      note: data.note ?? "Suivi du stock désactivé",
    });
    await tx.update(products).set({ stockQuantity: null }).where(eq(products.id, row.id));
    return null;
  });
}

/** Réassort : ajoute une quantité > 0 à un produit suivi. */
export async function restock(input: { productId: string; quantity: number; note?: string }, userId: string | null) {
  const data = z
    .object({ productId: z.string().uuid(), quantity: quantity.min(1, "Quantité invalide"), note })
    .parse(input);
  return db.transaction(async (tx) => {
    const [row] = await tx
      .update(products)
      .set({ stockQuantity: sql`${products.stockQuantity} + ${data.quantity}` })
      .where(and(eq(products.id, data.productId), isNotNull(products.stockQuantity)))
      .returning({ stockQuantity: products.stockQuantity });
    if (!row) {
      await lockProduct(tx, data.productId); // PRODUCT_NOT_FOUND si le produit n'existe pas
      throw new DomainError("STOCK_NOT_TRACKED");
    }
    await insertMovement(tx, {
      productId: data.productId,
      delta: data.quantity,
      reason: "restock",
      quantityAfter: row.stockQuantity!,
      userId,
      note: data.note,
    });
    return row.stockQuantity!;
  });
}

/** Inventaire : on saisit la quantité comptée, l'écart est enregistré comme correction. */
export async function countStock(input: { productId: string; counted: number; note?: string }, userId: string | null) {
  const data = z.object({ productId: z.string().uuid(), counted: quantity, note }).parse(input);
  return db.transaction(async (tx) => {
    const row = await lockProduct(tx, data.productId);
    if (row.stockQuantity === null) throw new DomainError("STOCK_NOT_TRACKED");
    const delta = data.counted - row.stockQuantity;
    if (delta === 0) return { stockQuantity: row.stockQuantity, delta };
    await tx.update(products).set({ stockQuantity: data.counted }).where(eq(products.id, row.id));
    await insertMovement(tx, {
      productId: row.id,
      delta,
      reason: "correction",
      quantityAfter: data.counted,
      userId,
      note: data.note ?? "Inventaire",
    });
    return { stockQuantity: data.counted, delta };
  });
}

export interface StockReservation {
  productId: string;
  quantity: number;
  quantityAfter: number;
}

/**
 * Vente : décrémente le stock des produits **suivis** du panier, dans la transaction de la vente.
 * Verrouille les lignes dans l'ordre de leur id (pas d'interblocage entre caisses). Stock insuffisant →
 * `OUT_OF_STOCK` (le message nomme le produit) et toute la vente est annulée.
 */
export async function reserveStock(
  tx: Tx,
  lines: { productId: string; productName: string; quantity: number; stockQuantity: number | null }[],
): Promise<StockReservation[]> {
  const tracked = lines.filter((l) => l.stockQuantity !== null).sort((a, b) => a.productId.localeCompare(b.productId));
  const out: StockReservation[] = [];
  for (const l of tracked) {
    const [row] = await tx
      .update(products)
      .set({ stockQuantity: sql`${products.stockQuantity} - ${l.quantity}` })
      .where(and(eq(products.id, l.productId), sql`${products.stockQuantity} >= ${l.quantity}`))
      .returning({ stockQuantity: products.stockQuantity });
    if (!row) {
      const [cur] = await tx
        .select({ stockQuantity: products.stockQuantity })
        .from(products)
        .where(eq(products.id, l.productId));
      // Suivi désactivé entre la lecture et la vente : rien à décrémenter.
      if (cur && cur.stockQuantity === null) continue;
      const available = cur?.stockQuantity ?? 0;
      throw new DomainError(
        "OUT_OF_STOCK",
        { productId: l.productId, available },
        available > 0
          ? `Stock insuffisant pour « ${l.productName} » : il n'en reste que ${available}.`
          : `« ${l.productName} » est épuisé.`,
      );
    }
    out.push({ productId: l.productId, quantity: l.quantity, quantityAfter: row.stockQuantity! });
  }
  return out;
}

/** Inscrit les mouvements `sale` d'une vente (après l'insertion de la transaction). */
export async function recordSaleMovements(
  tx: Tx,
  reservations: StockReservation[],
  transactionId: string,
  userId: string | null,
) {
  if (!reservations.length) return;
  await tx.insert(stockMovements).values(
    reservations.map((r) => ({
      productId: r.productId,
      delta: -r.quantity,
      reason: "sale" as const,
      quantityAfter: r.quantityAfter,
      transactionId,
      userId,
    })),
  );
}

/**
 * Vérifie le cache `stock_quantity` contre le journal : produit suivi → somme des deltas ; non suivi → 0.
 * Renvoie les écarts (vide si tout est cohérent).
 */
export async function verifyStock() {
  const rows = await db
    .select({
      productId: products.id,
      name: products.name,
      cached: products.stockQuantity,
      // Colonne qualifiée en dur : sur une requête mono-table, Drizzle écrit `"id"` sans le nom de la table.
      journal: sql<number>`coalesce((select sum(m.delta)::int from ${stockMovements} m where m.product_id = "products"."id"), 0)`,
    })
    .from(products)
    .orderBy(asc(products.name));
  return rows.map((r) => ({ ...r, journal: Number(r.journal) })).filter((r) => (r.cached ?? 0) !== r.journal);
}
