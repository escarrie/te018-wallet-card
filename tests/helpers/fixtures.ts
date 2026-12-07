import { randomBytes, randomUUID } from "node:crypto";
import { db } from "@/db";
import { activities, activityProducts, activitySections, categories, products, users } from "@/db/schema";
import { seed } from "@/db/seed";
import { sellCard } from "@/server/services/cards";
import { resetDb } from "./db";

let nextNumber = 1;

/** Base propre + compte admin + paramètres par défaut. Renvoie l'id de l'admin. */
export async function freshDb(): Promise<string> {
  await resetDb();
  await seed(process.env.DATABASE_URL!);
  nextNumber = 1;
  const [admin] = await db.select().from(users);
  return admin.id;
}

export const op = (userId: string | null) => ({ opId: randomUUID(), userId });

export function randomUid() {
  return randomBytes(7).toString("hex");
}

/** Vend une carte active avec un solde initial. */
export async function makeCard(
  userId: string,
  balanceCents = 0,
  opts: {
    engraved?: boolean;
    number?: number;
    member?: { firstName?: string; lastName?: string; totem?: string };
  } = {},
) {
  const number = opts.number ?? nextNumber++;
  const res = await sellCard(
    {
      uid: randomUid(),
      number,
      member: { ...(opts.member ?? { firstName: "Léo", lastName: `Dubois${number}` }), sections: ["eclaireurs"] },
      engraved: opts.engraved ?? false,
      engravingText: opts.engraved ? `#${number} Léo` : undefined,
      initialTopupCents: balanceCents,
    },
    op(userId),
  );
  return res;
}

export async function makeCatalog() {
  const [drinks] = await db.insert(categories).values({ name: "Boissons", sortOrder: 1 }).returning();
  const [snacks] = await db.insert(categories).values({ name: "Snacks", sortOrder: 2 }).returning();
  const [coca, gaufre, biere] = await db
    .insert(products)
    .values([
      { categoryId: drinks.id, name: "Coca-Cola 33 cl", priceCents: 150, costCents: 60 },
      { categoryId: snacks.id, name: "Gaufre de Liège", priceCents: 120, costCents: 50 },
      { categoryId: drinks.id, name: "Bière 25 cl", priceCents: 200, costCents: 90 },
    ])
    .returning();
  const [bar] = await db.insert(activities).values({ name: "Bar Éclaireurs", isOpen: true }).returning();
  await db.insert(activitySections).values({ activityId: bar.id, section: "eclaireurs", shareBp: 10_000 });
  await db.insert(activityProducts).values([
    { activityId: bar.id, productId: coca.id },
    { activityId: bar.id, productId: gaufre.id },
  ]);
  return { drinks, snacks, coca, gaufre, biere, bar };
}
