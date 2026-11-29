"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import { activities } from "@/db/schema";
import { adminAction } from "@/server/action-result";
import { requireAdmin } from "@/server/auth";
import { setCurrentActivityCookie } from "@/server/current-activity";
import { type ActivityInput, saveActivity } from "@/server/services/activities";

export async function saveActivityAction(id: string | null, input: ActivityInput) {
  return adminAction(async () => {
    const res = await saveActivity(id, input);
    revalidatePath("/activities");
    revalidatePath("/products");
    revalidatePath("/", "layout");
    return res;
  });
}

/** Choix de l'activité où vend cet appareil (refusé si l'activité est fermée). */
/** Retire l'activité en cours de cet appareil (badge X du bandeau « Activité en cours »). */
export async function clearActivityAction() {
  await requireAdmin();
  await setCurrentActivityCookie(null);
  revalidatePath("/", "layout");
}

export async function selectActivityAction(formData: FormData) {
  await requireAdmin();
  const id = z.string().uuid().parse(formData.get("activityId"));
  const [row] = await db.select({ isOpen: activities.isOpen }).from(activities).where(eq(activities.id, id));
  if (!row?.isOpen) redirect("/activities?closed=1");
  await setCurrentActivityCookie(id);
  revalidatePath("/", "layout");
  redirect("/");
}
