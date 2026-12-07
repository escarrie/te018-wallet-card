import "server-only";
import { eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { activities, activityProducts, activitySections, products } from "@/db/schema";
import { SECTIONS } from "@/lib/domain";
import { validateShares } from "@/lib/section-split";
import { DomainError } from "@/server/errors";

export const activityInputSchema = z.object({
  name: z.string().trim().min(1, "Le nom est obligatoire").max(60, "60 caractères maximum"),
  /**
   * Sections de l'activité et leur part de l'argent (plan 26), en points de base. Somme ≤ 10 000 ;
   * le reste revient à l'Unité. [] = activité de l'Unité.
   */
  sections: z
    .array(z.object({ section: z.enum(SECTIONS), shareBp: z.number().int().min(0).max(10_000) }))
    .default([])
    .superRefine((shares, ctx) => {
      const error = validateShares(shares);
      if (error) ctx.addIssue({ code: "custom", message: error });
    })
    .transform((shares) => [...shares].sort((a, b) => SECTIONS.indexOf(a.section) - SECTIONS.indexOf(b.section))),
  startsOn: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Date invalide")
    .nullable()
    .default(null),
  isOpen: z.boolean().default(false),
  productIds: z.array(z.string().uuid()).default([]),
});
export type ActivityInput = z.input<typeof activityInputSchema>;

/** Création / modification d'une activité, de ses sections (parts) et de ses produits (prix = catalogue), en une transaction. */
export async function saveActivity(id: string | null, input: ActivityInput) {
  const { productIds, sections, ...data } = activityInputSchema.parse(input);
  const unique = [...new Set(productIds)];
  return db.transaction(async (tx) => {
    if (unique.length) {
      const found = await tx.select({ id: products.id }).from(products).where(inArray(products.id, unique));
      if (found.length !== unique.length) throw new DomainError("PRODUCT_NOT_FOUND");
    }
    let activityId = id;
    if (activityId) {
      const [row] = await tx
        .update(activities)
        .set(data)
        .where(eq(activities.id, activityId))
        .returning({ id: activities.id });
      if (!row) throw new DomainError("ACTIVITY_NOT_FOUND");
    } else {
      const [row] = await tx.insert(activities).values(data).returning({ id: activities.id });
      activityId = row.id;
    }
    await tx.delete(activitySections).where(eq(activitySections.activityId, activityId));
    if (sections.length)
      await tx.insert(activitySections).values(sections.map((s) => ({ activityId: activityId!, ...s })));
    await tx.delete(activityProducts).where(eq(activityProducts.activityId, activityId));
    if (unique.length)
      await tx.insert(activityProducts).values(unique.map((productId) => ({ activityId: activityId!, productId })));
    return { id: activityId };
  });
}

export async function setActivityOpen(id: string, isOpen: boolean) {
  const [row] = await db.update(activities).set({ isOpen }).where(eq(activities.id, id)).returning();
  if (!row) throw new DomainError("ACTIVITY_NOT_FOUND");
  return row;
}
