import { beforeEach, describe, expect, it } from "vitest";
import { freshDb, makeCard, op } from "../helpers/fixtures";
import { lastEndedAssignment, nextFreeCardNumber, searchMembers } from "@/server/queries/members";
import { closeCard } from "@/server/services/cards";
import { updateMember } from "@/server/services/members";

let admin: string;
beforeEach(async () => {
  admin = await freshDb();
});

describe("membres", () => {
  it("recherche par prénom, nom ou totem (≥ 2 caractères), membres actifs seulement", async () => {
    const a = await makeCard(admin, 0, { number: 5 });
    await updateMember(a.memberId, {
      firstName: "Inès",
      lastName: "Lambert",
      totem: "Hirondelle",
      sections: ["louveteaux", "staff"],
    });
    expect(await searchMembers("i")).toEqual([]);
    expect((await searchMembers("hiron")).map((m) => m.firstName)).toEqual(["Inès"]);
    expect((await searchMembers("Inès Lam"))[0]).toMatchObject({ lastName: "Lambert", activeCards: 1 });
    await closeCard({ cardId: a.cardId, motive: "left", balanceDestination: "unit" }, op(admin));
    expect(await searchMembers("hiron")).toEqual([]);
  });

  it("modification : téléphone belge normalisé, validation", async () => {
    const a = await makeCard(admin, 0);
    const m = await updateMember(a.memberId, { firstName: "Léo", lastName: "Dubois", parentPhone: "+32 470 12 34 56" });
    expect(m.parentPhone).toBe("0470123456");
    await expect(
      updateMember(a.memberId, { firstName: "Léo", lastName: "Dubois", parentPhone: "12" }),
    ).rejects.toThrow();
    await expect(
      updateMember("00000000-0000-4000-8000-000000000000", { firstName: "X", lastName: "Y" }),
    ).rejects.toMatchObject({ code: "MEMBER_NOT_FOUND" });
  });

  it("prochain numéro libre et ancien détenteur d'une carte rendue", async () => {
    expect(await nextFreeCardNumber()).toBe(1);
    const c = await makeCard(admin, 200, { number: 57 });
    expect(await nextFreeCardNumber()).toBe(58);
    expect(await lastEndedAssignment(c.cardId)).toBeNull();
    await closeCard({ cardId: c.cardId, motive: "returned", balanceDestination: "refund" }, op(admin));
    expect(await lastEndedAssignment(c.cardId)).toMatchObject({ firstName: "Léo", endReason: "returned" });
  });
});
