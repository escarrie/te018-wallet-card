import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { cards } from "@/db/schema";

export type CardLookup = { id: string; number: number; status: (typeof cards.$inferSelect)["status"]; uid: string };

const lookupColumns = { id: cards.id, number: cards.number, status: cards.status, uid: cards.uid };

export async function findCardByUid(uid: string): Promise<CardLookup | null> {
  const [card] = await db.select(lookupColumns).from(cards).where(eq(cards.uid, uid));
  return card ?? null;
}

export async function findCardByNumber(number: number): Promise<CardLookup | null> {
  const [card] = await db.select(lookupColumns).from(cards).where(eq(cards.number, number));
  return card ?? null;
}
