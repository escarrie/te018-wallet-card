/** Applique les migrations Drizzle (`pnpm db:migrate`, et au démarrage en prod). */
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL manquant");
  const client = postgres(url, { max: 1, onnotice: () => {} });
  await migrate(drizzle(client), { migrationsFolder: process.env.MIGRATIONS_DIR ?? "./drizzle" });
  await client.end();
  console.log("✅ Migrations appliquées");
}

main().catch((err) => {
  console.error("❌ Échec des migrations", err);
  process.exit(1);
});
