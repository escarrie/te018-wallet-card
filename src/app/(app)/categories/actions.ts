"use server";

import { revalidatePath } from "next/cache";
import { adminAction } from "@/server/action-result";
import {
  type CategoryInput,
  createCategory,
  deleteCategory,
  reorderCategories,
  updateCategory,
} from "@/server/services/catalog";

function revalidate() {
  revalidatePath("/categories");
  revalidatePath("/products");
  revalidatePath("/sell", "layout");
}

export async function saveCategoryAction(id: string | null, input: CategoryInput) {
  return adminAction(async () => {
    const row = id ? await updateCategory(id, input) : await createCategory(input);
    revalidate();
    return { id: row.id };
  });
}

export async function reorderCategoriesAction(ids: string[]) {
  return adminAction(async () => {
    await reorderCategories(ids);
    revalidate();
  });
}

export async function deleteCategoryAction(id: string) {
  return adminAction(async () => {
    await deleteCategory(id);
    revalidate();
  });
}
