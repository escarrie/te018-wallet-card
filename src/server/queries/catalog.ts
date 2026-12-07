import "server-only";
import { and, asc, count, eq, isNull, type SQL, sql } from "drizzle-orm";
import { db } from "@/db";
import { activities, activityProducts, categories, products } from "@/db/schema";
import type { ProductSectionFilter } from "@/lib/sections";

export async function listCategoriesWithCounts() {
  return db
    .select({
      id: categories.id,
      name: categories.name,
      color: categories.color,
      sortOrder: categories.sortOrder,
      // Colonne qualifiée en dur : sur une requête mono-table, Drizzle écrit `"id"` sans le nom de la table.
      productCount: sql<number>`(select count(*)::int from ${products} p where p.category_id = "categories"."id")`,
    })
    .from(categories)
    .orderBy(asc(categories.sortOrder), asc(categories.name));
}

export type CategoryRow = Awaited<ReturnType<typeof listCategoriesWithCounts>>[number];

/**
 * Produits du catalogue. Filtre facultatif par section (plan 22) : `"unit"` = sans section ;
 * une section = produits liés à cette section, plus les produits « Unité » si `includeUnit`.
 */
export async function listProducts(filter: { section?: ProductSectionFilter; includeUnit?: boolean } = {}) {
  const { section = "all", includeUnit = false } = filter;
  let where: SQL | undefined;
  if (section === "unit") where = sql`cardinality(${products.sections}) = 0`;
  else if (section !== "all") {
    where = includeUnit
      ? sql`(${section}::section = any(${products.sections}) or cardinality(${products.sections}) = 0)`
      : sql`${section}::section = any(${products.sections})`;
  }
  const rows = await db
    .select({
      product: products,
      categoryName: categories.name,
      categoryColor: categories.color,
      sold: sql<boolean>`exists (select 1 from transaction_items ti where ti.product_id = ${products.id})`,
    })
    .from(products)
    .innerJoin(categories, eq(categories.id, products.categoryId))
    // Produits fusionnés (plan 27) : masqués, leurs ventes comptent pour la cible.
    .where(and(isNull(products.mergedIntoId), where))
    .orderBy(asc(categories.sortOrder), asc(products.sortOrder), asc(products.name));
  const links = await db
    .select({ productId: activityProducts.productId, activityId: activities.id, name: activities.name })
    .from(activityProducts)
    .innerJoin(activities, eq(activities.id, activityProducts.activityId))
    .orderBy(asc(activities.name));
  return rows.map((r) => {
    const acts = links.filter((l) => l.productId === r.product.id);
    return {
      ...r.product,
      categoryName: r.categoryName,
      categoryColor: r.categoryColor,
      sold: Boolean(r.sold),
      activityIds: acts.map((a) => a.activityId),
      activityNames: acts.map((a) => a.name),
    };
  });
}

export type ProductRow = Awaited<ReturnType<typeof listProducts>>[number];

export async function listActivitiesBrief() {
  return db.select({ id: activities.id, name: activities.name }).from(activities).orderBy(asc(activities.name));
}

export async function countProducts() {
  const [{ total }] = await db.select({ total: count() }).from(products).where(isNull(products.mergedIntoId));
  const [{ active }] = await db
    .select({ active: count() })
    .from(products)
    .where(and(eq(products.active, true), isNull(products.mergedIntoId)));
  return { total, active };
}
