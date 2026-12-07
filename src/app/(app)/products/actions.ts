"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { SECTIONS } from "@/lib/domain";
import { parseEuroToCents } from "@/lib/money";
import { adminAction } from "@/server/action-result";
import {
  createProduct,
  deleteProduct,
  mergeProducts,
  previewProductMerge,
  setProductActive,
  updateProduct,
} from "@/server/services/catalog";
import { requireDeveloperMode } from "@/server/services/settings";
import { listStockMovements } from "@/server/queries/stock";
import { countStock, restock, setStockTracking } from "@/server/services/stock";
import { saveProductImage } from "@/server/storage";

function revalidate() {
  revalidatePath("/products");
  revalidatePath("/categories");
  revalidatePath("/sell", "layout");
}

const euro = (label: string) =>
  z.string().transform((v, ctx) => {
    const cents = parseEuroToCents(v);
    if (cents === null) {
      ctx.addIssue({ code: "custom", message: `${label} invalide (ex. 1,50)` });
      return z.NEVER;
    }
    return cents;
  });

const formSchema = z.object({
  name: z.string(),
  categoryId: z.string().min(1, "Choisissez une catégorie"),
  cost: euro("Coût d'achat"),
  price: euro("Prix de vente"),
  active: z.boolean(),
  activityIds: z.array(z.string()).optional(),
  sections: z.array(z.enum(SECTIONS)).optional(),
  removeImage: z.boolean().optional(),
  initialStock: z
    .string()
    .optional()
    .transform((v, ctx) => {
      if (v === undefined) return undefined;
      const n = Number(v.trim() || "0");
      if (!Number.isInteger(n) || n < 0) {
        ctx.addIssue({ code: "custom", message: "Quantité invalide (nombre entier)" });
        return z.NEVER;
      }
      return n;
    }),
});

/** Création / modification d'un produit (FormData : champs + photo optionnelle). */
export async function saveProductAction(id: string | null, formData: FormData) {
  return adminAction(async (userId) => {
    const raw = {
      name: String(formData.get("name") ?? ""),
      categoryId: String(formData.get("categoryId") ?? ""),
      cost: String(formData.get("cost") ?? "0") || "0",
      price: String(formData.get("price") ?? ""),
      active: formData.get("active") === "on" || formData.get("active") === "true",
      activityIds: formData.has("activitiesSubmitted") ? formData.getAll("activityIds").map(String) : undefined,
      sections: formData.has("sectionsSubmitted") ? formData.getAll("sections").map(String) : undefined,
      removeImage: formData.get("removeImage") === "true",
      // Plan 25 : présent seulement si « Suivre le stock » est coché à la création.
      initialStock: formData.has("initialStock") ? String(formData.get("initialStock")) : undefined,
    };
    const data = formSchema.parse(raw);
    const photo = formData.get("photo");
    let imageUrl: string | null | undefined = data.removeImage ? null : undefined;
    if (photo instanceof File && photo.size > 0) imageUrl = await saveProductImage(photo);
    const input = {
      name: data.name,
      categoryId: data.categoryId,
      costCents: data.cost,
      priceCents: data.price,
      active: data.active,
      activityIds: data.activityIds,
      sections: data.sections,
      initialStock: data.initialStock ?? null,
      ...(imageUrl !== undefined ? { imageUrl } : {}),
    };
    const row = id ? await updateProduct(id, input) : await createProduct(input, userId);
    revalidate();
    return { id: row.id };
  });
}

export async function toggleProductAction(id: string, active: boolean) {
  return adminAction(async () => {
    await setProductActive(id, active);
    revalidate();
  });
}

export async function deleteProductAction(id: string) {
  return adminAction(async () => {
    await deleteProduct(id);
    revalidate();
  });
}

// ─── Stock (plan 25) ────────────────────────────────────────────────────────

export async function restockAction(productId: string, quantity: number, note?: string) {
  return adminAction(async (userId) => {
    const stockQuantity = await restock({ productId, quantity, note }, userId);
    revalidate();
    return { stockQuantity };
  });
}

export async function countStockAction(productId: string, counted: number, note?: string) {
  return adminAction(async (userId) => {
    const res = await countStock({ productId, counted, note }, userId);
    revalidate();
    return res;
  });
}

export async function setStockTrackingAction(productId: string, enabled: boolean, initial?: number) {
  return adminAction(async (userId) => {
    const stockQuantity = await setStockTracking({ productId, enabled, initial }, userId);
    revalidate();
    return { stockQuantity };
  });
}

export async function stockMovementsAction(productId: string) {
  return adminAction(async () => {
    const rows = await listStockMovements(z.string().uuid().parse(productId));
    return rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() }));
  });
}

// ─── Fusion (plan 27, mode développeur) ─────────────────────────────────────

export async function previewMergeAction(sourceId: string, targetId: string) {
  return adminAction(async () => {
    await requireDeveloperMode();
    return previewProductMerge({ sourceId, targetId });
  });
}

export async function mergeProductsAction(sourceId: string, targetId: string, sections: "target" | "union") {
  return adminAction(async (userId) => {
    const res = await mergeProducts({ sourceId, targetId, sections }, userId);
    revalidate();
    revalidatePath("/dashboard");
    revalidatePath("/activities");
    return res;
  });
}
