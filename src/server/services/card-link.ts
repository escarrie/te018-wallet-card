import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { db, type DbOrTx } from "@/db";
import { bridgeDevices, cards } from "@/db/schema";
import { publicCardBaseUrl } from "@/env";
import {
  buildCardLinkUrl,
  decodeNdefUri,
  encodeNdefUri,
  fromHex,
  isExpectedCardLink,
  NTAG213_CC,
  toHex,
} from "@/lib/card-link";
import { tryNormalizeUid } from "@/lib/uid";
import { DomainError } from "@/server/errors";

/** Une carte en stock n'a pas de lien public (page neutre) : rien à programmer. */
const hasPublicLink = (status: string) => status !== "in_stock";

export function cardLinkUrl(token: string): string {
  return buildCardLinkUrl(publicCardBaseUrl(), token);
}

/** Nouveau jeton (même forme que la valeur par défaut de la colonne : 32 hex, 128 bits). */
export function newPublicToken(): string {
  return randomBytes(16).toString("hex");
}

/**
 * Change le jeton d'une carte (remise en stock) : l'ancien lien ne mène plus à rien, la carte est à reprogrammer.
 * À appeler dans la transaction du changement de statut.
 */
export async function rotatePublicToken(tx: DbOrTx, cardId: string): Promise<string> {
  const token = newPublicToken();
  await tx.update(cards).set({ publicToken: token, linkWrittenAt: null }).where(eq(cards.id, cardId));
  return token;
}

/**
 * Marque le lien comme inscrit (après relecture conforme). Idempotent ; sans effet si le jeton a changé entre-temps.
 * Renvoie `true` si le jeton est toujours celui de la carte.
 */
export async function markCardLinkWritten(cardId: string, token: string, now = new Date()): Promise<boolean> {
  const [row] = await db
    .update(cards)
    .set({ linkWrittenAt: sql`coalesce(${cards.linkWrittenAt}, ${now.toISOString()}::timestamptz)` })
    .where(and(eq(cards.id, cardId), eq(cards.publicToken, token)))
    .returning({ id: cards.id });
  return Boolean(row);
}

/**
 * Contenu NDEF lu lors d'un scan (Web NFC ou passerelle) : met `link_written_at` à jour.
 * Lien conforme → marqué inscrit ; absent ou différent → à reprogrammer. Renvoie `true` si le lien est conforme.
 */
export async function syncCardLinkFromScan(cardId: string, urls: readonly (string | null)[]): Promise<boolean> {
  const [card] = await db
    .select({ token: cards.publicToken, status: cards.status, writtenAt: cards.linkWrittenAt })
    .from(cards)
    .where(eq(cards.id, cardId));
  if (!card || !hasPublicLink(card.status)) return true;
  const ok = isExpectedCardLink(urls, cardLinkUrl(card.token));
  if (ok) await markCardLinkWritten(cardId, card.token);
  else if (card.writtenAt) {
    await db
      .update(cards)
      .set({ linkWrittenAt: null })
      .where(and(eq(cards.id, cardId), eq(cards.publicToken, card.token)));
  }
  return ok;
}

/** Lien attendu d'une carte (fiche : bouton « Programmer le lien »). */
export async function getCardLink(cardId: string) {
  const [card] = await db
    .select({ token: cards.publicToken, status: cards.status, uid: cards.uid, writtenAt: cards.linkWrittenAt })
    .from(cards)
    .where(eq(cards.id, cardId));
  if (!card || !hasPublicLink(card.status)) return null;
  return { url: cardLinkUrl(card.token), token: card.token, uid: card.uid, writtenAt: card.writtenAt };
}

// ─── Passerelle ACR122U ─────────────────────────────────────────────────────

export type BridgeCardLinkResult =
  { status: "unknown" } | { status: "ok" } | { status: "write"; cc: string; data: string };

/**
 * Échange avec la passerelle : elle envoie l'UID et la zone utilisateur lue (pages 4 et suivantes, hex).
 * - contenu conforme → la carte est marquée programmée (c'est la relecture), réponse `ok` ;
 * - sinon → octets à écrire à partir de la page 4 (et le CC de la page 3 si la carte est vierge).
 * Carte inconnue ou en stock → `unknown`.
 */
export async function bridgeCardLink(input: { uid: string; ndef: string }): Promise<BridgeCardLinkResult> {
  const uid = tryNormalizeUid(input.uid, "hex");
  const read = fromHex(input.ndef);
  if (!uid || !read) throw new DomainError("INVALID_INPUT");
  const [card] = await db
    .select({ id: cards.id, token: cards.publicToken, status: cards.status })
    .from(cards)
    .where(eq(cards.uid, uid));
  if (!card || !hasPublicLink(card.status)) return { status: "unknown" };
  const url = cardLinkUrl(card.token);
  if (decodeNdefUri(read) === url) {
    await markCardLinkWritten(card.id, card.token);
    return { status: "ok" };
  }
  return { status: "write", cc: NTAG213_CC, data: toHex(encodeNdefUri(url)) };
}

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/** Nouvel appareil : le jeton n'est renvoyé qu'une fois (seul son hash est conservé). */
export async function createBridgeDevice(name: string): Promise<{ id: string; token: string }> {
  const clean = name.trim().slice(0, 60);
  if (!clean) throw new DomainError("INVALID_INPUT");
  const token = randomBytes(32).toString("base64url");
  const [row] = await db
    .insert(bridgeDevices)
    .values({ name: clean, tokenHash: hashToken(token) })
    .returning({ id: bridgeDevices.id });
  return { id: row.id, token };
}

export async function revokeBridgeDevice(id: string, now = new Date()) {
  await db
    .update(bridgeDevices)
    .set({ revokedAt: now })
    .where(and(eq(bridgeDevices.id, id), isNull(bridgeDevices.revokedAt)));
}

export async function listBridgeDevices() {
  return db
    .select({
      id: bridgeDevices.id,
      name: bridgeDevices.name,
      createdAt: bridgeDevices.createdAt,
      lastUsedAt: bridgeDevices.lastUsedAt,
    })
    .from(bridgeDevices)
    .where(isNull(bridgeDevices.revokedAt))
    .orderBy(desc(bridgeDevices.createdAt));
}

/** Jeton d'appareil valide (non révoqué) → appareil ; sinon null. Met à jour la dernière utilisation. */
export async function authenticateBridgeDevice(token: string | null | undefined, now = new Date()) {
  if (!token || token.length < 20 || token.length > 200) return null;
  const [row] = await db
    .update(bridgeDevices)
    .set({ lastUsedAt: now })
    .where(and(eq(bridgeDevices.tokenHash, hashToken(token)), isNull(bridgeDevices.revokedAt)))
    .returning({ id: bridgeDevices.id, name: bridgeDevices.name });
  return row ?? null;
}
