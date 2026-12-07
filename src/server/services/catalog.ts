import "server-only";
import { and, count, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { db, type Tx } from "@/db";
import { activityProducts, categories, products, transactionItems } from "@/db/schema";
import { CATEGORY_COLOR_KEYS } from "@/lib/catalog";
import { SECTIONS } from "@/lib/domain";
import { normalizeSections } from "@/lib/sections";
import { DomainError } from "@/server/errors";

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

export async function createProduct(input: ProductInput) {
  const { activityIds, ...data } = productInputSchema.parse(input);
  return db.transaction(async (tx) => {
    await assertCategory(tx, data.categoryId);
    const [row] = await tx.insert(products).values(data).returning();
    await setProductActivities(tx, row.id, activityIds);
    return row;
  });
}

export async function updateProduct(id: string, input: ProductInput) {
  const { activityIds, ...data } = productInputSchema.parse(input);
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
        inArray(
          products.id,
          db
            .select({ id: activityProducts.productId })
            .from(activityProducts)
            .where(eq(activityProducts.activityId, activityId)),
        ),
      )
    : eq(products.active, true);
  return base.where(where).orderBy(categories.sortOrder, products.sortOrder, products.name);
}
