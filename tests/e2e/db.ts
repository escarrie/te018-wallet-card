import { randomBytes } from "node:crypto";
import postgres from "postgres";

/**
 * Accès direct à la base e2e pour préparer des données de test.
 * Client partagé par toutes les specs du worker : ne jamais appeler `sql.end()` dans une spec
 * (les connexions inactives se ferment seules).
 */
export const sql = postgres(process.env.E2E_DATABASE_URL!, { max: 2, idle_timeout: 2, onnotice: () => {} });

let counter = 0;

export function randomUid() {
  return randomBytes(7).toString("hex");
}

/** Numéro de carte unique pour ce run (évite les collisions entre specs). */
export function uniqueNumber() {
  counter += 1;
  return 500 + (Date.now() % 400_000) + counter;
}

/** Insère une carte (solde 0, cohérent avec un journal vide). */
export async function insertCard(
  opts: { uid?: string; number?: number; status?: "active" | "blocked" | "in_stock" | "returned" | "expired" } = {},
) {
  const uid = opts.uid ?? randomUid();
  const number = opts.number ?? uniqueNumber();
  const [card] = await sql<{ id: string }[]>`
    INSERT INTO cards (uid, number, status) VALUES (${uid}, ${number}, ${opts.status ?? "active"}) RETURNING id`;
  return { id: card.id, uid, number };
}
