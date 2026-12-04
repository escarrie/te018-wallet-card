import { beforeEach, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { members } from "@/db/schema";
import { getCardHeader } from "@/server/queries/card-header";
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
    expect(await nextFreeCardNumber()).toBe(1);
    await makeCard(admin, 0, { number: 1 });
    await makeCard(admin, 0, { number: 2 });
    await makeCard(admin, 0, { number: 4 });
    expect(await nextFreeCardNumber()).toBe(3);
    await makeCard(admin, 0, { number: 3 });
    expect(await nextFreeCardNumber()).toBe(5);
    expect(await lastEndedAssignment(c.cardId)).toBeNull();
    await closeCard({ cardId: c.cardId, motive: "returned", balanceDestination: "refund" }, op(admin));
    expect(await lastEndedAssignment(c.cardId)).toMatchObject({ firstName: "Léo", endReason: "returned" });
  });

  it("identité : totem seul, nom seul ou les deux ; recherche et tri avec un membre sans nom", async () => {
    const totemOnly = await makeCard(admin, 0, { number: 1, member: { totem: "Renard" } });
    const nameOnly = await makeCard(admin, 0, { number: 2, member: { firstName: "Inès", lastName: "Narbonne" } });
    const both = await makeCard(admin, 0, {
      number: 3,
      member: { firstName: "Léo", lastName: "Dubois", totem: "Narval" },
    });
    const [m] = await db
      .select()
      .from(members)
      .where(sql`${members.id} = ${totemOnly.memberId}`);
    expect(m).toMatchObject({ firstName: null, lastName: null, totem: "Renard" });

    expect((await searchMembers("renard")).map((r) => r.totem)).toEqual(["Renard"]);
    expect((await searchMembers("Léo Dub")).map((r) => r.totem)).toEqual(["Narval"]);
    // Tri : coalesce(nom, totem) puis prénom → Dubois (« Narval »), Narbonne, Renard.
    expect((await searchMembers("na")).map((r) => r.lastName ?? r.totem)).toEqual(["Dubois", "Narbonne", "Renard"]);

    expect(await getCardHeader(totemOnly.cardId)).toMatchObject({
      shortName: "Renard",
      holder: "Renard · Éclaireurs",
      fullName: "« Renard »",
      engravingName: "Renard",
    });
    expect(await getCardHeader(nameOnly.cardId)).toMatchObject({ shortName: "Inès", fullName: "Inès Narbonne" });
    expect(await getCardHeader(both.cardId)).toMatchObject({
      shortName: "Narval",
      holder: "Narval · Éclaireurs",
      fullName: "Léo Dubois · « Narval »",
    });

    // Modification : passer en totem seul efface bien le nom et le prénom ; prénom seul refusé.
    await updateMember(both.memberId, { totem: "Narval" });
    expect(await getCardHeader(both.cardId)).toMatchObject({ fullName: "« Narval »" });
    await expect(updateMember(both.memberId, { firstName: "Léo", totem: "Narval" })).rejects.toThrow(
      /Le nom est obligatoire avec le prénom/,
    );
  });

  it("la base refuse un membre sans nom complet ni totem (contraintes CHECK)", async () => {
    await expect(db.insert(members).values({ sections: [] })).rejects.toMatchObject({
      cause: expect.objectContaining({ constraint_name: "members_identity_chk" }),
    });
    await expect(db.insert(members).values({ firstName: "Léo", totem: "Renard" })).rejects.toMatchObject({
      cause: expect.objectContaining({ constraint_name: "members_name_pair_chk" }),
    });
    await db.insert(members).values({ totem: "Renard" });
    await db.insert(members).values({ firstName: "Léo", lastName: "Dubois" });
  });
});
