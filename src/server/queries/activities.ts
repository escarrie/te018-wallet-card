import "server-only";
import { asc, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { activities, activityProducts, activitySections, categories, products } from "@/db/schema";
import { SECTIONS, type Section } from "@/lib/domain";
import type { SectionShare } from "@/lib/section-split";

export type ActivityRow = typeof activities.$inferSelect & { sections: SectionShare[] };

/** Parts des sections de chaque activité (plan 26), dans l'ordre de l'unité. `ids` absent = toutes. */
export async function sharesByActivity(ids?: string[]): Promise<Map<string, SectionShare[]>> {
  const out = new Map<string, SectionShare[]>();
  if (ids && ids.length === 0) return out;
  const rows = await db
    .select()
    .from(activitySections)
    .where(ids ? inArray(activitySections.activityId, ids) : undefined);
  rows.sort((a, b) => SECTIONS.indexOf(a.section) - SECTIONS.indexOf(b.section));
  for (const r of rows) {
    const list = out.get(r.activityId) ?? [];
    list.push({ section: r.section, shareBp: r.shareBp });
    out.set(r.activityId, list);
  }
  return out;
}

/** Ajoute `sections` (parts) à des lignes d'activités. */
export async function withShares<T extends { id: string }>(rows: T[]): Promise<(T & { sections: SectionShare[] })[]> {
  const shares = await sharesByActivity(rows.map((r) => r.id));
  return rows.map((r) => ({ ...r, sections: shares.get(r.id) ?? [] }));
}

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
  return (await withShares(rows)).map((a) => {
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
  const [withSections] = await withShares([row]);
  return { ...withSections, productIds: links.map((l) => l.productId) };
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
      mergedIntoId: products.mergedIntoId,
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
    if (r.mergedIntoId) continue; // fusionné (plan 27)
    if (!r.active && !selected.includes(r.id)) continue;
    let g = groups.find((x) => x.id === r.categoryId);
    if (!g) groups.push((g = { id: r.categoryId, name: r.categoryName, items: [] }));
    g.items.push({ id: r.id, name: r.name, priceCents: r.priceCents, active: r.active, sections: r.sections });
  }
  return groups;
}

export async function listOpenActivities() {
  return withShares(
    await db.select().from(activities).where(eq(activities.isOpen, true)).orderBy(asc(activities.name)),
  );
}
