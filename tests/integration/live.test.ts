import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { freshDb, makeCard, op } from "../helpers/fixtures";
import { db } from "@/db";
import { cards } from "@/db/schema";
import { type LiveTopic, subscribeLive } from "@/server/live";
import { topup } from "@/server/services/balance";

let admin: string;
let received: LiveTopic[] = [];
let unsubscribe: () => void = () => {};

beforeEach(async () => {
  admin = await freshDb();
  unsubscribe = await subscribeLive((t) => received.push(t));
  await new Promise((r) => setTimeout(r, 100)); // laisse passer les notifications des fixtures
  received = [];
});

afterEach(() => unsubscribe());

const settle = () => new Promise((r) => setTimeout(r, 300));

describe("actualisation en direct (LISTEN/NOTIFY)", () => {
  it("une opération validée notifie le journal et les cartes", async () => {
    const card = await makeCard(admin);
    await settle();
    received = [];
    await topup({ cardId: card.cardId, amountCents: 500 }, op(admin));
    await settle();
    expect(received).toContain("transactions");
    expect(received).toContain("cards");
    // NOTIFY fusionne les notifications identiques d'une même transaction.
    expect(received.filter((t) => t === "transactions")).toHaveLength(1);
  });

  it("une transaction annulée ne notifie rien", async () => {
    const card = await makeCard(admin);
    await settle();
    received = [];
    await expect(
      db.transaction(async (tx) => {
        await tx.update(cards).set({ lastUsedAt: new Date() });
        throw new Error("rollback");
      }),
    ).rejects.toThrow("rollback");
    await settle();
    expect(received).toEqual([]);
    expect(card.cardId).toBeTruthy();
  });
});
