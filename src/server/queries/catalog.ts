import "server-only";
import { asc, count, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { activities, activityProducts, categories, products } from "@/db/schema";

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

export async function listProducts() {
  const rows = await db
    .select({
      product: products,
      categoryName: categories.name,
      categoryColor: categories.color,
      sold: sql<boolean>`exists (select 1 from transaction_items ti where ti.product_id = ${products.id})`,
    })
    .from(products)
    .innerJoin(categories, eq(categories.id, products.categoryId))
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
  const [{ total }] = await db.select({ total: count() }).from(products);
  const [{ active }] = await db.select({ active: count() }).from(products).where(eq(products.active, true));
  return { total, active };
}
