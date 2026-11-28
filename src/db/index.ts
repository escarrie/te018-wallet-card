import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { env } from "@/env";
import * as schema from "./schema";

export type Database = PostgresJsDatabase<typeof schema>;
/** Transaction Drizzle (même API que `db`). */
export type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];
export type DbOrTx = Database | Tx;

const globalForDb = globalThis as unknown as { pgClient?: postgres.Sql };

// Réutilise la connexion entre les rechargements à chaud en dev.
const client =
  globalForDb.pgClient ??
  postgres(env.DATABASE_URL, {
    max: env.NODE_ENV === "test" ? 30 : 10,
    onnotice: () => {},
  });
if (env.NODE_ENV !== "production") globalForDb.pgClient = client;

export const db: Database = drizzle(client, { schema });
export const sql = client;
export { schema };
