import "server-only";
import { and, count, eq, inArray, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { db, type Tx } from "@/db";
import { activityProducts, categories, products, stockMovements, transactionItems } from "@/db/schema";
import { CATEGORY_COLOR_KEYS } from "@/lib/catalog";
import { SECTIONS } from "@/lib/domain";
import { normalizeSections } from "@/lib/sections";
import { DomainError } from "@/server/errors";
import { requireDeveloperMode } from "./settings";

const nameSchema = z.string().trim().min(1, "Le nom est obligatoire").max(60, "60 caractères maximum");

// ─── Catégories ─────────────────────────────────────────────────────────────

export const categoryInputSchema = z.object({
  name: nameSchema,
  color: z.enum(CATEGORY_COLOR_KEYS as [string, ...string[]]).default("blue"),
});
export type CategoryInput = z.input<typeof categoryInputSchema>;

export async function createCategory(input: CategoryInput) {
  const data = categoryInputSchema.parse(input);
  const [{ max }] = await db.select({ max: sql<number>`coalesce(max(${categories.sortOrder}), 0)` }).from(categories);
  const [row] = await db
    .insert(categories)
    .values({ ...data, sortOrder: Number(max) + 1 })
    .returning();
  return row;
}

export async function updateCategory(id: string, input: CategoryInput) {
  const data = categoryInputSchema.parse(input);
  const [row] = await db.update(categories).set(data).where(eq(categories.id, id)).returning();
  if (!row) throw new DomainError("CATEGORY_NOT_FOUND");
  return row;
}

/** Nouvel ordre des onglets de vente : `ids` dans l'ordre voulu, en une transaction. */
export async function reorderCategories(ids: string[]) {
  const list = z.array(z.string().uuid()).min(1).parse(ids);
  await db.transaction(async (tx) => {
    for (const [i, id] of list.entries()) {
      await tx
        .update(categories)
        .set({ sortOrder: i + 1 })
        .where(eq(categories.id, id));
    }
  });
}

/** Suppression interdite tant que des produits (même inactifs) y sont rattachés. */
export async function deleteCategory(id: string) {
  const [{ n }] = await db.select({ n: count() }).from(products).where(eq(products.categoryId, id));
  if (n > 0) throw new DomainError("CATEGORY_NOT_EMPTY", { products: n });
  const deleted = await db.delete(categories).where(eq(categories.id, id)).returning({ id: categories.id });
  if (!deleted.length) throw new DomainError("CATEGORY_NOT_FOUND");
}

// ─── Produits ───────────────────────────────────────────────────────────────

export const productInputSchema = z.object({
  name: nameSchema,
  categoryId: z.string().uuid("Choisissez une catégorie"),
  costCents: z.number().int().min(0).max(1000_00),
  priceCents: z.number().int().min(0).max(1000_00),
  active: z.boolean().default(true),
  imageUrl: z.string().max(500).nullable().optional(),
  /**
   * Sections du produit (plan 22), dédoublonnées et triées ; [] = « Unité ». Ne restreint pas la vente.
   * Absent à la création → [] ; absent à la modification → inchangé.
   */
  sections: z.array(z.enum(SECTIONS)).transform(normalizeSections).optional(),
  /** Activités où le produit est vendu (undefined = inchangé). */
  activityIds: z.array(z.string().uuid()).optional(),
  /**
   * Stock initial (plan 25), **à la création seulement** : null / absent = stock non suivi.
   * Ensuite, le stock ne change que par une vente, un réassort ou un inventaire (`services/stock.ts`).
   */
  initialStock: z.number().int().min(0).max(100_000).nullable().optional(),
});
export type ProductInput = z.input<typeof productInputSchema>;

async function setProductActivities(tx: Tx, productId: string, activityIds: string[] | undefined) {
  if (activityIds === undefined) return;
  await tx.delete(activityProducts).where(eq(activityProducts.productId, productId));
  if (activityIds.length) {
    await tx
      .insert(activityProducts)
      .values([...new Set(activityIds)].map((activityId) => ({ activityId, productId })));
  }
}

async function assertCategory(tx: Tx, id: string) {
  const [cat] = await tx.select({ id: categories.id }).from(categories).where(eq(categories.id, id));
  if (!cat) throw new DomainError("CATEGORY_NOT_FOUND");
}

export async function createProduct(input: ProductInput, userId: string | null = null) {
  const { activityIds, initialStock, ...data } = productInputSchema.parse(input);
  return db.transaction(async (tx) => {
    await assertCategory(tx, data.categoryId);
    const stockQuantity = initialStock ?? null;
    const [row] = await tx
      .insert(products)
      .values({ ...data, stockQuantity })
      .returning();
    if (stockQuantity) {
      await tx.insert(stockMovements).values({
        productId: row.id,
        delta: stockQuantity,
        reason: "correction",
        quantityAfter: stockQuantity,
        userId,
        note: "Stock initial",
      });
    }
    await setProductActivities(tx, row.id, activityIds);
    return row;
  });
}

export async function updateProduct(id: string, input: ProductInput) {
  // `initialStock` est ignoré : la modification d'un produit ne touche jamais au stock.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { activityIds, initialStock, ...data } = productInputSchema.parse(input);
  return db.transaction(async (tx) => {
    await assertCategory(tx, data.categoryId);
    const [row] = await tx.update(products).set(data).where(eq(products.id, id)).returning();
    if (!row) throw new DomainError("PRODUCT_NOT_FOUND");
    await setProductActivities(tx, id, activityIds);
    return row;
  });
}

/** Désactivation : le produit disparaît de la vente, son historique reste intact. */
export async function setProductActive(id: string, active: boolean) {
  const [row] = await db.update(products).set({ active }).where(eq(products.id, id)).returning();
  if (!row) throw new DomainError("PRODUCT_NOT_FOUND");
  return row;
}

export async function hasBeenSold(productId: string): Promise<boolean> {
  const [row] = await db
    .select({ id: transactionItems.id })
    .from(transactionItems)
    .where(eq(transactionItems.productId, productId))
    .limit(1);
  return Boolean(row);
}

/** Suppression définitive uniquement si le produit n'a jamais été vendu. */
export async function deleteProduct(id: string) {
  if (await hasBeenSold(id)) throw new DomainError("PRODUCT_ALREADY_SOLD");
  // Le journal des mouvements de stock (plan 25) est en ajout seul : un produit qui en a ne se supprime plus.
  const [moved] = await db
    .select({ id: stockMovements.id })
    .from(stockMovements)
    .where(eq(stockMovements.productId, id))
    .limit(1);
  if (moved) throw new DomainError("PRODUCT_HAS_STOCK_HISTORY");
  // Un produit qui en a absorbé d'autres (plan 27) porte leurs ventes dans les rapports.
  const [absorbed] = await db.select({ id: products.id }).from(products).where(eq(products.mergedIntoId, id)).limit(1);
  if (absorbed) throw new DomainError("PRODUCT_HAS_MERGED");
  await db.transaction(async (tx) => {
    await tx.delete(activityProducts).where(eq(activityProducts.productId, id));
    const deleted = await tx.delete(products).where(eq(products.id, id)).returning({ id: products.id });
    if (!deleted.length) throw new DomainError("PRODUCT_NOT_FOUND");
  });
}

/** Produits vendables pour une activité (ou tous les actifs), groupés par ordre de catégorie. */
export async function sellableProducts(activityId?: string) {
  const base = db
    .select({ product: products, category: categories })
    .from(products)
    .innerJoin(categories, eq(categories.id, products.categoryId));
  const where = activityId
    ? and(
        eq(products.active, true),
        isNull(products.mergedIntoId),
        inArray(
          products.id,
          db
            .select({ id: activityProducts.productId })
            .from(activityProducts)
            .where(eq(activityProducts.activityId, activityId)),
        ),
      )
    : and(eq(products.active, true), isNull(products.mergedIntoId));
  return base.where(where).orderBy(categories.sortOrder, products.sortOrder, products.name);
}

// ─── Fusion de produits (plan 27, mode développeur) ─────────────────────────

const mergeSchema = z.object({
  sourceId: z.string().uuid(),
  targetId: z.string().uuid(),
  /** Sections après fusion : celles de la cible (défaut) ou l'union des deux. */
  sections: z.enum(["target", "union"]).default("target"),
});
export type MergeInput = z.input<typeof mergeSchema>;

/** Ce que la fusion va changer (aperçu affiché avant confirmation). */
export async function previewProductMerge(input: MergeInput) {
  const { sourceId, targetId } = mergeSchema.parse(input);
  if (sourceId === targetId) throw new DomainError("MERGE_SAME_PRODUCT");
  const rows = await db
    .select()
    .from(products)
    .where(inArray(products.id, [sourceId, targetId]));
  const source = rows.find((r) => r.id === sourceId);
  const target = rows.find((r) => r.id === targetId);
  if (!source || !target) throw new DomainError("PRODUCT_NOT_FOUND");
  if (source.mergedIntoId || target.mergedIntoId) throw new DomainError("PRODUCT_MERGED");
  const [sales] = await db
    .select({
      lines: sql<number>`count(*)::int`,
      quantity: sql<number>`coalesce(sum(${transactionItems.quantity}), 0)::int`,
    })
    .from(transactionItems)
    .where(
      inArray(
        transactionItems.productId,
        db
          .select({ id: products.id })
          .from(products)
          .where(sql`${products.id} = ${sourceId} or ${products.mergedIntoId} = ${sourceId}`),
      ),
    );
  const acts = await db
    .select({ activityId: activityProducts.activityId, productId: activityProducts.productId })
    .from(activityProducts)
    .where(inArray(activityProducts.productId, [sourceId, targetId]));
  const sourceActs = acts.filter((a) => a.productId === sourceId).map((a) => a.activityId);
  const targetActs = new Set(acts.filter((a) => a.productId === targetId).map((a) => a.activityId));
  return {
    source: { id: source.id, name: source.name, sections: source.sections, stockQuantity: source.stockQuantity },
    target: { id: target.id, name: target.name, sections: target.sections, stockQuantity: target.stockQuantity },
    salesLines: Number(sales.lines),
    salesQuantity: Number(sales.quantity),
    /** Activités de la source qui recevront la cible. */
    activitiesAdded: sourceActs.filter((a) => !targetActs.has(a)).length,
    stockAfter:
      source.stockQuantity === null && target.stockQuantity === null
        ? null
        : (source.stockQuantity ?? 0) + (target.stockQuantity ?? 0),
    unionSections: normalizeSections([...target.sections, ...source.sections]),
  };
}

/**
 * Fusionne `source` dans `target`, en une transaction, **sans réécrire le journal** (`transaction_items` garde
 * l'id et le nom d'origine) : la source est désactivée et pointe vers la cible ; ses activités, son stock
 * (mouvements `merge`) et les produits déjà fusionnés en elle passent à la cible. Irréversible.
 */
export async function mergeProducts(input: MergeInput, userId: string | null) {
  const data = mergeSchema.parse(input);
  if (data.sourceId === data.targetId) throw new DomainError("MERGE_SAME_PRODUCT");
  return db.transaction(async (tx) => {
    await requireDeveloperMode(tx);
    // Verrou des deux produits dans l'ordre de leur id.
    const locked = await tx
      .select()
      .from(products)
      .where(inArray(products.id, [data.sourceId, data.targetId]))
      .orderBy(products.id)
      .for("update");
    const source = locked.find((r) => r.id === data.sourceId);
    const target = locked.find((r) => r.id === data.targetId);
    if (!source || !target) throw new DomainError("PRODUCT_NOT_FOUND");
    if (source.mergedIntoId || target.mergedIntoId) throw new DomainError("PRODUCT_MERGED");

    // Activités : la cible remplace la source.
    const acts = await tx
      .select({ activityId: activityProducts.activityId })
      .from(activityProducts)
      .where(eq(activityProducts.productId, source.id));
    if (acts.length) {
      await tx
        .insert(activityProducts)
        .values(acts.map((a) => ({ activityId: a.activityId, productId: target.id })))
        .onConflictDoNothing();
    }
    await tx.delete(activityProducts).where(eq(activityProducts.productId, source.id));

    // Stock (plan 25) : la quantité de la source passe à la cible ; la cible devient suivie si la source l'était.
    let targetStock = target.stockQuantity;
    if (source.stockQuantity !== null) {
      const q = source.stockQuantity;
      targetStock = (target.stockQuantity ?? 0) + q;
      if (q > 0) {
        await tx.insert(stockMovements).values([
          {
            productId: source.id,
            delta: -q,
            reason: "merge",
            quantityAfter: 0,
            userId,
            note: `Fusionné dans « ${target.name} »`,
          },
          {
            productId: target.id,
            delta: q,
            reason: "merge",
            quantityAfter: targetStock,
            userId,
            note: `Fusion de « ${source.name} »`,
          },
        ]);
      }
    }

    const sections =
      data.sections === "union" ? normalizeSections([...target.sections, ...source.sections]) : target.sections;
    await tx.update(products).set({ stockQuantity: targetStock, sections }).where(eq(products.id, target.id));
    // Chaînes aplaties : ce qui avait été fusionné dans la source pointe désormais vers la cible.
    await tx.update(products).set({ mergedIntoId: target.id }).where(eq(products.mergedIntoId, source.id));
    await tx
      .update(products)
      .set({ mergedIntoId: target.id, active: false, stockQuantity: null })
      .where(eq(products.id, source.id));
    return { targetId: target.id };
  });
}
