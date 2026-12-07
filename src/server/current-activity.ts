import "server-only";
import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { db } from "@/db";
import { activities } from "@/db/schema";
import { withShares } from "@/server/queries/activities";

export const ACTIVITY_COOKIE = "activity_id";

/**
 * Activité courante **de cet appareil** (cookie httpOnly) ; null si aucune, inconnue ou fermée
 * (l'appareil revient alors au sélecteur).
 */
export async function getCurrentActivity() {
  const id = (await cookies()).get(ACTIVITY_COOKIE)?.value;
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [row] = await db.select().from(activities).where(eq(activities.id, id));
  if (!row?.isOpen) return null;
  // Plan 26 : sections de l'activité et leurs parts.
  const [withSections] = await withShares([row]);
  return withSections;
}

export async function setCurrentActivityCookie(id: string | null) {
  const store = await cookies();
  if (!id) {
    store.delete(ACTIVITY_COOKIE);
    return;
  }
  store.set(ACTIVITY_COOKIE, id, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
}
