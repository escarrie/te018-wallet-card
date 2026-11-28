/** Données par défaut insérées par le seed : paramètres manquants (n'écrase jamais une valeur existante). */
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { SETTINGS_DEFAULTS } from "../lib/settings";
import * as schema from "./schema";

export async function seedDefaults(db: PostgresJsDatabase<typeof schema>) {
  const rows = Object.entries(SETTINGS_DEFAULTS).map(([key, value]) => ({ key, value }));
  const inserted = await db
    .insert(schema.settings)
    .values(rows)
    .onConflictDoNothing()
    .returning({ key: schema.settings.key });
  if (inserted.length && !process.env.VITEST)
    console.log(`⚙️  Paramètres par défaut ajoutés : ${inserted.map((r) => r.key).join(", ")}`);
}
