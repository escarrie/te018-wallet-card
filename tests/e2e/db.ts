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

/** Carte active avec un solde cohérent avec le journal (recharge initiale) et un détenteur. */
export async function insertFundedCard(
  balanceCents: number,
  opts: { firstName?: string | null; totem?: string; createdAt?: Date } = {},
) {
  // `firstName: null` : membre identifié par son seul totem (plan 21).
  const firstName = opts.firstName === null ? null : (opts.firstName ?? "Léo");
  const lastName = firstName === null ? null : "Dubois";
  const [member] = await sql<{ id: string }[]>`
    INSERT INTO members (first_name, last_name, totem, sections, parent_name, parent_phone)
    VALUES (${firstName}, ${lastName}, ${opts.totem ?? null}, '{eclaireurs}', 'Sophie Dubois', '0470123456') RETURNING id`;
  const uid = randomUid();
  const number = uniqueNumber();
  const createdAt = opts.createdAt ?? new Date();
  const [card] = await sql<{ id: string }[]>`
    INSERT INTO cards (uid, number, status, member_id, balance_cents, last_used_at, created_at)
    VALUES (${uid}, ${number}, 'active', ${member.id}, ${balanceCents}, ${createdAt}, ${createdAt}) RETURNING id`;
  await sql`INSERT INTO card_assignments (card_id, member_id, assigned_at) VALUES (${card.id}, ${member.id}, ${createdAt})`;
  if (balanceCents > 0) {
    await sql`INSERT INTO transactions (card_id, type, amount_cents, balance_after_cents, payment_method, created_at)
      VALUES (${card.id}, 'topup', ${balanceCents}, ${balanceCents}, 'cash', ${createdAt})`;
  }
  return { id: card.id, uid, number };
}

/** Activité ouverte avec des produits (catégorie dédiée). */
export async function insertActivityWithProducts(name: string, products: { name: string; priceCents: number }[]) {
  const [cat] = await sql<
    { id: string }[]
  >`INSERT INTO categories (name, sort_order, color) VALUES (${`Cat ${name}`}, 0, 'blue') RETURNING id`;
  const [activity] = await sql<
    { id: string }[]
  >`INSERT INTO activities (name, is_open) VALUES (${name}, true) RETURNING id`;
  await sql`INSERT INTO activity_sections (activity_id, section, share_bp) VALUES (${activity.id}, 'eclaireurs', 10000)`;
  const ids: string[] = [];
  for (const p of products) {
    const [row] = await sql<
      { id: string }[]
    >`INSERT INTO products (category_id, name, price_cents, cost_cents) VALUES (${cat.id}, ${p.name}, ${p.priceCents}, 0) RETURNING id`;
    await sql`INSERT INTO activity_products (activity_id, product_id) VALUES (${activity.id}, ${row.id})`;
    ids.push(row.id);
  }
  return { activityId: activity.id, productIds: ids };
}
