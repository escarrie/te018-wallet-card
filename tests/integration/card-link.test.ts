import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { freshDb, makeCard, makeCatalog, op } from "../helpers/fixtures";
import { db } from "@/db";
import { cards } from "@/db/schema";
import { POST as cardLinkRoute } from "@/app/api/bridge/card-link/route";
import { GET as pingRoute } from "@/app/api/bridge/ping/route";
import { decodeNdefUri, encodeNdefUri, fromHex, toHex } from "@/lib/card-link";
import { getCardRefByPublicToken, getPublicCardView } from "@/server/queries/public-card";
import { topup } from "@/server/services/balance";
import {
  authenticateBridgeDevice,
  bridgeCardLink,
  cardLinkUrl,
  createBridgeDevice,
  listBridgeDevices,
  markCardLinkWritten,
  revokeBridgeDevice,
  syncCardLinkFromScan,
} from "@/server/services/card-link";
import { closeCard, reassignCard } from "@/server/services/cards";
import { sell } from "@/server/services/sale";

let admin: string;
beforeEach(async () => {
  admin = await freshDb();
});

const cardRow = async (id: string) => (await db.select().from(cards).where(eq(cards.id, id)))[0];

describe("lien public de la carte", () => {
  it("jeton opaque généré à la création, distinct pour chaque carte", async () => {
    const a = await cardRow((await makeCard(admin)).cardId);
    const b = await cardRow((await makeCard(admin)).cardId);
    expect(a.publicToken).toMatch(/^[0-9a-f]{32}$/);
    expect(a.publicToken).not.toBe(b.publicToken);
    expect(a.publicToken).not.toContain(a.uid);
    expect(a.linkWrittenAt).toBeNull();
  });

  it("markCardLinkWritten : idempotent, ignoré si le jeton a changé", async () => {
    const { cardId } = await makeCard(admin);
    const { publicToken } = await cardRow(cardId);
    const t1 = new Date("2026-12-01T10:00:00Z");
    expect(await markCardLinkWritten(cardId, publicToken, t1)).toBe(true);
    expect(await markCardLinkWritten(cardId, publicToken, new Date("2026-12-02T10:00:00Z"))).toBe(true);
    expect((await cardRow(cardId)).linkWrittenAt).toEqual(t1);
    expect(await markCardLinkWritten(cardId, "0".repeat(32))).toBe(false);
  });

  it("remise en stock : nouveau jeton, lien à reprogrammer ; l'ancien lien ne mène plus à rien", async () => {
    const { cardId } = await makeCard(admin, 500);
    const before = await cardRow(cardId);
    await markCardLinkWritten(cardId, before.publicToken);
    expect(await getPublicCardView(before.publicToken)).not.toBeNull();
    await closeCard({ cardId, motive: "returned", balanceDestination: "refund" }, op(admin));
    const after = await cardRow(cardId);
    expect(after.status).toBe("in_stock");
    expect(after.publicToken).not.toBe(before.publicToken);
    expect(after.linkWrittenAt).toBeNull();
    expect(await getPublicCardView(before.publicToken)).toBeNull();
    // Carte en stock : page neutre, même avec le nouveau jeton.
    expect(await getPublicCardView(after.publicToken)).toBeNull();
  });

  it("carte gravée rendue (archivée) : jeton conservé, statut visible par la famille", async () => {
    const { cardId } = await makeCard(admin, 0, { engraved: true });
    const { publicToken } = await cardRow(cardId);
    await closeCard({ cardId, motive: "returned", balanceDestination: "refund" }, op(admin));
    expect((await cardRow(cardId)).publicToken).toBe(publicToken);
    expect(await getPublicCardView(publicToken)).toMatchObject({ status: "returned", balanceCents: 0 });
  });

  it("vue publique : solde, péremption, opérations depuis la dernière attribution, sans nom ni UID", async () => {
    const { coca, bar } = await makeCatalog();
    const { cardId } = await makeCard(admin, 1000, { member: { firstName: "Léo", lastName: "Secret" } });
    await closeCard({ cardId, motive: "returned", balanceDestination: "refund" }, op(admin));
    await reassignCard({ cardId, member: { totem: "Renard" }, engraved: false, initialTopupCents: 800 }, op(admin));
    await sell({ cardId, activityId: bar.id, items: [{ productId: coca.id, quantity: 2 }] }, op(admin));
    await topup({ cardId, amountCents: 200 }, op(admin));
    const card = await cardRow(cardId);
    const view = await getPublicCardView(card.publicToken);
    expect(view).toMatchObject({ number: card.number, status: "active", balanceCents: 700 });
    expect(view!.expiresAt).toBeInstanceOf(Date);
    expect(view!.operations.map((o) => [o.type, o.amountCents, o.activity])).toEqual([
      ["topup", 200, null],
      ["sale", -300, "Bar Éclaireurs"],
      ["topup", 800, null],
    ]);
    const json = JSON.stringify(view);
    for (const secret of ["Léo", "Secret", "Renard", card.uid, card.publicToken]) expect(json).not.toContain(secret);
  });

  it("jeton inconnu ou mal formé → null", async () => {
    expect(await getPublicCardView("f".repeat(32))).toBeNull();
    expect(await getPublicCardView("'; drop table cards; --")).toBeNull();
  });

  it("scan Web NFC : lien conforme → marqué inscrit ; différent → à reprogrammer", async () => {
    const { cardId } = await makeCard(admin);
    const { publicToken } = await cardRow(cardId);
    const url = cardLinkUrl(publicToken);
    expect(await syncCardLinkFromScan(cardId, [])).toBe(false);
    expect((await cardRow(cardId)).linkWrittenAt).toBeNull();
    expect(await syncCardLinkFromScan(cardId, [url])).toBe(true);
    expect((await cardRow(cardId)).linkWrittenAt).not.toBeNull();
    expect(await syncCardLinkFromScan(cardId, ["https://faux.example/s/x"])).toBe(false);
    expect((await cardRow(cardId)).linkWrittenAt).toBeNull();
  });
});

describe("passerelle ACR122U", () => {
  it("échange : carte vierge → octets à écrire ; relecture conforme → ok et carte marquée programmée", async () => {
    const { cardId } = await makeCard(admin);
    const card = await cardRow(cardId);
    const blank = "00".repeat(144);
    const first = await bridgeCardLink({ uid: card.uid.toUpperCase(), ndef: blank });
    expect(first).toMatchObject({ status: "write", cc: "e1101200" });
    if (first.status !== "write") throw new Error();
    expect(decodeNdefUri(fromHex(first.data)!)).toBe(cardLinkUrl(card.publicToken));
    expect((await cardRow(cardId)).linkWrittenAt).toBeNull();

    // Relecture : la zone contient les octets écrits (suivis de l'ancien contenu).
    const readBack = first.data + blank.slice(first.data.length);
    expect(await bridgeCardLink({ uid: card.uid, ndef: readBack })).toEqual({ status: "ok" });
    expect((await cardRow(cardId)).linkWrittenAt).not.toBeNull();

    // Contenu modifié par un tiers → à réécrire.
    const fake = toHex(encodeNdefUri("https://faux.example/s/x"));
    expect((await bridgeCardLink({ uid: card.uid, ndef: fake })).status).toBe("write");
  });

  it("carte inconnue ou en stock → unknown ; données invalides → erreur", async () => {
    expect(await bridgeCardLink({ uid: "04a1b2c3d4e5f6", ndef: "" })).toEqual({ status: "unknown" });
    const { cardId } = await makeCard(admin);
    const { uid } = await cardRow(cardId);
    await closeCard({ cardId, motive: "returned", balanceDestination: "refund" }, op(admin));
    expect(await bridgeCardLink({ uid, ndef: "" })).toEqual({ status: "unknown" });
    await expect(bridgeCardLink({ uid, ndef: "zz" })).rejects.toMatchObject({ code: "INVALID_INPUT" });
  });

  it("jetons d'appareil : valide, révoqué, invalide ; seul le hash est stocké", async () => {
    const { id, token } = await createBridgeDevice("Mac du bar");
    expect(await authenticateBridgeDevice(token)).toMatchObject({ id, name: "Mac du bar" });
    expect((await listBridgeDevices())[0].lastUsedAt).not.toBeNull();
    expect(JSON.stringify(await db.execute("select * from bridge_devices"))).not.toContain(token);
    expect(await authenticateBridgeDevice(`${token}x`)).toBeNull();
    expect(await authenticateBridgeDevice(null)).toBeNull();
    await revokeBridgeDevice(id);
    expect(await authenticateBridgeDevice(token)).toBeNull();
    expect(await listBridgeDevices()).toEqual([]);
  });

  it("API : 401 sans jeton valide, 404 carte inconnue, 400 invalide, write puis ok", async () => {
    const { token } = await createBridgeDevice("PC");
    const { cardId } = await makeCard(admin);
    const { uid } = await cardRow(cardId);
    const call = (auth: string | null, body: Record<string, string>) =>
      cardLinkRoute(
        new Request("http://x/api/bridge/card-link", {
          method: "POST",
          headers: auth ? { authorization: `Bearer ${auth}` } : {},
          body: new URLSearchParams(body),
        }),
      );
    expect((await call(null, { uid, ndef: "" })).status).toBe(401);
    expect((await call("mauvais-jeton-mauvais-jeton", { uid, ndef: "" })).status).toBe(401);
    expect((await call(token, { uid: "04a1b2c3d4e5f6", ndef: "" })).status).toBe(404);
    expect((await call(token, { uid, ndef: "xyz" })).status).toBe(400);
    const res = await call(token, { uid, ndef: "00".repeat(144) });
    const [kind, cc, data] = (await res.text()).trim().split(" ");
    expect([res.status, kind, cc]).toEqual([200, "write", "e1101200"]);
    const ok = await call(token, { uid, ndef: data });
    expect([ok.status, (await ok.text()).trim()]).toEqual([200, "ok"]);

    const ping = await pingRoute(
      new Request("http://x/api/bridge/ping", { headers: { authorization: `Bearer ${token}` } }),
    );
    expect((await ping.text()).trim()).toBe("ok PC");
  });
});

describe("référence de la carte pour un animateur connecté (plan 24)", () => {
  it("jeton inconnu ou mal formé → null", async () => {
    expect(await getCardRefByPublicToken("0".repeat(32))).toBeNull();
    expect(await getCardRefByPublicToken("pas-un-jeton")).toBeNull();
  });

  it("carte active → id et statut", async () => {
    const { cardId } = await makeCard(admin, 500);
    const { publicToken } = await cardRow(cardId);
    expect(await getCardRefByPublicToken(publicToken)).toEqual({ id: cardId, status: "active" });
  });

  it("carte remise en stock → null (l'ancien jeton ne mène plus à rien)", async () => {
    const { cardId } = await makeCard(admin, 0);
    const { publicToken } = await cardRow(cardId);
    await closeCard({ cardId, motive: "returned", balanceDestination: "refund" }, op(admin));
    expect(await getCardRefByPublicToken(publicToken)).toBeNull();
    const { publicToken: fresh } = await cardRow(cardId);
    expect(await getCardRefByPublicToken(fresh)).toBeNull();
  });
});
