"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { SECTIONS } from "@/lib/domain";
import { parseEuroToCents } from "@/lib/money";
import { adminAction } from "@/server/action-result";
import { createProduct, deleteProduct, setProductActive, updateProduct } from "@/server/services/catalog";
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
});

/** Création / modification d'un produit (FormData : champs + photo optionnelle). */
export async function saveProductAction(id: string | null, formData: FormData) {
  return adminAction(async () => {
    const raw = {
      name: String(formData.get("name") ?? ""),
      categoryId: String(formData.get("categoryId") ?? ""),
      cost: String(formData.get("cost") ?? "0") || "0",
      price: String(formData.get("price") ?? ""),
      active: formData.get("active") === "on" || formData.get("active") === "true",
      activityIds: formData.has("activitiesSubmitted") ? formData.getAll("activityIds").map(String) : undefined,
      sections: formData.has("sectionsSubmitted") ? formData.getAll("sections").map(String) : undefined,
      removeImage: formData.get("removeImage") === "true",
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
      ...(imageUrl !== undefined ? { imageUrl } : {}),
    };
    const row = id ? await updateProduct(id, input) : await createProduct(input);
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
