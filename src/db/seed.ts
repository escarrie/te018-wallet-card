/**
 * Seed idempotent : crée le compte `admin` / `admin` s'il n'existe aucun utilisateur,
 * et insère les paramètres par défaut manquants. Ne modifie jamais une valeur existante.
 */
import { hashPassword } from "better-auth/crypto";
import { count } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { randomUUID } from "node:crypto";
import * as schema from "./schema";
import { DEFAULT_ADMIN_PASSWORD, DEFAULT_ADMIN_USERNAME, placeholderEmailFor } from "../lib/account";
import { seedDefaults } from "./seed-defaults";

const log = (msg: string) => {
  if (!process.env.VITEST) console.log(msg);
};

export async function seed(url: string) {
  const client = postgres(url, { max: 1, onnotice: () => {} });
  const db = drizzle(client, { schema });
  try {
    const [{ value: userCount }] = await db.select({ value: count() }).from(schema.users);
    if (userCount === 0) {
      const userId = randomUUID();
      await db.transaction(async (tx) => {
        await tx.insert(schema.users).values({
          id: userId,
          name: "Administrateur",
          email: placeholderEmailFor(DEFAULT_ADMIN_USERNAME),
          emailVerified: false,
          username: DEFAULT_ADMIN_USERNAME,
          mustChangeCredentials: true,
        });
        await tx.insert(schema.accounts).values({
          id: randomUUID(),
          accountId: userId,
          providerId: "credential",
          userId,
          password: await hashPassword(DEFAULT_ADMIN_PASSWORD),
        });
      });
      log("👤 Compte admin créé (admin / admin)");
    } else {
      log("👤 Un compte existe déjà : aucun changement");
    }
    await seedDefaults(db);
  } finally {
    await client.end();
  }
}

const isDirectRun = process.argv[1]?.match(/seed\.(ts|mjs|js)$/);
if (isDirectRun) {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL manquant");
  seed(url)
    .then(() => console.log("✅ Seed terminé"))
    .catch((err) => {
      console.error("❌ Échec du seed", err);
      process.exit(1);
    });
}
