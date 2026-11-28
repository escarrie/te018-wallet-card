/** Données par défaut insérées par le seed (complété au plan 02 : paramètres). */
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type * as schema from "./schema";

export async function seedDefaults(_db: PostgresJsDatabase<typeof schema>) {
  // Les paramètres par défaut sont ajoutés au plan 02.
}
