import "server-only";
import { asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { activities, activityProducts, categories, products } from "@/db/schema";
import type { Section } from "@/lib/domain";

export type ActivityRow = typeof activities.$inferSelect;

/** Activités avec leurs produits (noms, ordre catalogue). */
export async function listActivitiesWithProducts() {
  const rows = await db
    .select()
    .from(activities)
    .orderBy(desc(activities.isOpen), desc(activities.startsOn), asc(activities.name));
  const links = await db
    .select({
      activityId: activityProducts.activityId,
      productId: products.id,
      name: products.name,
      active: products.active,
    })
    .from(activityProducts)
    .innerJoin(products, eq(products.id, activityProducts.productId))
    .innerJoin(categories, eq(categories.id, products.categoryId))
    .orderBy(asc(categories.sortOrder), asc(products.sortOrder), asc(products.name));
  return rows.map((a) => {
    const items = links.filter((l) => l.activityId === a.id);
    return {
      ...a,
      productIds: items.map((i) => i.productId),
      productNames: items.filter((i) => i.active).map((i) => i.name),
    };
  });
}

export async function getActivity(id: string) {
  const [row] = await db.select().from(activities).where(eq(activities.id, id));
  if (!row) return null;
  const links = await db
    .select({ productId: activityProducts.productId })
    .from(activityProducts)
    .where(eq(activityProducts.activityId, id));
  return { ...row, productIds: links.map((l) => l.productId) };
}

/** Catalogue groupé par catégorie (produits actifs + ceux déjà rattachés). */
export async function catalogForActivity(selected: string[] = []) {
  const rows = await db
    .select({
      id: products.id,
      name: products.name,
      priceCents: products.priceCents,
      active: products.active,
      sections: products.sections,
      categoryId: categories.id,
      categoryName: categories.name,
    })
    .from(products)
    .innerJoin(categories, eq(categories.id, products.categoryId))
    .orderBy(asc(categories.sortOrder), asc(categories.name), asc(products.sortOrder), asc(products.name));
  const groups: {
    id: string;
    name: string;
    items: { id: string; name: string; priceCents: number; active: boolean; sections: Section[] }[];
  }[] = [];
  for (const r of rows) {
    if (!r.active && !selected.includes(r.id)) continue;
    let g = groups.find((x) => x.id === r.categoryId);
    if (!g) groups.push((g = { id: r.categoryId, name: r.categoryName, items: [] }));
    g.items.push({ id: r.id, name: r.name, priceCents: r.priceCents, active: r.active, sections: r.sections });
  }
  return groups;
}

export async function listOpenActivities() {
  return db.select().from(activities).where(eq(activities.isOpen, true)).orderBy(asc(activities.name));
}
