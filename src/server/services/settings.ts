import "server-only";
import { db, type DbOrTx } from "@/db";
import { settings } from "@/db/schema";
import { type Settings, SETTINGS_DEFAULTS, settingsSchema } from "@/lib/settings";

/** Lit tous les paramètres (valeurs par défaut pour les clés absentes). */
export async function getSettings(conn: DbOrTx = db): Promise<Settings> {
  const rows = await conn.select().from(settings);
  const values: Record<string, unknown> = { ...SETTINGS_DEFAULTS };
  for (const row of rows) if (row.key in SETTINGS_DEFAULTS) values[row.key] = row.value;
  return settingsSchema.parse(values);
}

/** Met à jour des paramètres (validés), versionnés par `updated_by` / `updated_at`. */
export async function updateSettings(patch: Partial<Settings>, userId: string | null): Promise<Settings> {
  const parsed = settingsSchema.partial().parse(patch);
  const entries = Object.entries(parsed).filter(([, v]) => v !== undefined);
  if (entries.length === 0) return getSettings();
  await db.transaction(async (tx) => {
    for (const [key, value] of entries) {
      await tx
        .insert(settings)
        .values({ key, value, updatedBy: userId, updatedAt: new Date() })
        .onConflictDoUpdate({ target: settings.key, set: { value, updatedBy: userId, updatedAt: new Date() } });
    }
  });
  return getSettings();
}
