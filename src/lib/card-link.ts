/**
 * Lien public inscrit sur la carte (plan 20) : `${PUBLIC_CARD_BASE_URL}/s/<jeton>`, en NDEF (un enregistrement URI).
 * Fonctions pures, partagées par le serveur (passerelle ACR122U) et le client (Web NFC).
 */

/** Zone utilisateur d'une NTAG213 : pages 4 à 39 (36 pages de 4 octets). */
export const NTAG213_USER_BYTES = 144;
export const NTAG213_FIRST_USER_PAGE = 4;
/** Capability Container NTAG213 (page 3) : NDEF 1.0, 144 octets, lecture / écriture libres. */
export const NTAG213_CC = "e1101200";

/** Préfixes URI NDEF (NFC Forum RTD URI), du plus long au plus court. */
const URI_PREFIXES: [number, string][] = [
  [0x02, "https://www."],
  [0x01, "http://www."],
  [0x04, "https://"],
  [0x03, "http://"],
];

/** Jeton opaque (≥ 122 bits) : 32 caractères hexadécimaux, ou base64url de 22 caractères et plus. */
export function isCardToken(token: string): boolean {
  return /^[0-9a-f]{32}$/.test(token) || /^[A-Za-z0-9_-]{22,64}$/.test(token);
}

export function buildCardLinkUrl(baseUrl: string, token: string): string {
  return `${baseUrl.replace(/\/+$/, "")}/s/${token}`;
}

/** Enregistrement NDEF URI (court, TNF well-known « U »). */
function uriRecord(url: string): Uint8Array {
  const [code, prefix] = URI_PREFIXES.find(([, p]) => url.startsWith(p)) ?? [0x00, ""];
  const rest = new TextEncoder().encode(url.slice(prefix.length));
  const payloadLength = 1 + rest.length;
  if (payloadLength > 255) throw new Error("URL trop longue pour un enregistrement NDEF court");
  // MB | ME | SR | TNF=1 (well-known), type « U ».
  return Uint8Array.from([0xd1, 0x01, payloadLength, 0x55, code, ...rest]);
}

/**
 * Octets à écrire dans la zone utilisateur (à partir de la page 4) : TLV NDEF + TLV terminateur,
 * complétés par des zéros jusqu'à un multiple de 4 (une page). Lève une erreur si la NTAG213 est trop petite.
 */
export function encodeNdefUri(url: string): Uint8Array {
  const record = uriRecord(url);
  if (record.length >= 0xff) throw new Error("Message NDEF trop long");
  const tlv = [0x03, record.length, ...record, 0xfe];
  const padded = Math.ceil(tlv.length / 4) * 4;
  if (padded > NTAG213_USER_BYTES) throw new Error("Lien trop long pour une NTAG213");
  return Uint8Array.from([...tlv, ...new Array(padded - tlv.length).fill(0)]);
}

/** URL du premier enregistrement URI d'une zone NDEF brute (TLV), ou null (vide, illisible, autre contenu). */
export function decodeNdefUri(bytes: Uint8Array): string | null {
  let i = 0;
  while (i < bytes.length) {
    const t = bytes[i];
    if (t === 0x00) {
      i++; // TLV nul
      continue;
    }
    if (t === 0xfe) return null; // terminateur sans message NDEF
    let len = bytes[i + 1];
    let start = i + 2;
    if (len === 0xff) {
      len = (bytes[i + 2] << 8) | bytes[i + 3];
      start = i + 4;
    }
    if (len === undefined || start + len > bytes.length) return null;
    if (t !== 0x03) {
      i = start + len;
      continue;
    }
    const msg = bytes.subarray(start, start + len);
    const header = msg[0];
    if (header === undefined || (header & 0x07) !== 0x01 || !(header & 0x10)) return null; // TNF 1, record court
    const typeLength = msg[1];
    const payloadLength = msg[2];
    const idLength = header & 0x08 ? msg[3] : 0;
    const typeStart = header & 0x08 ? 4 : 3;
    const type = msg.subarray(typeStart, typeStart + typeLength);
    if (typeLength !== 1 || type[0] !== 0x55) return null;
    const payload = msg.subarray(typeStart + typeLength + idLength, typeStart + typeLength + idLength + payloadLength);
    if (payload.length !== payloadLength || payloadLength < 1) return null;
    const prefix = URI_PREFIXES.find(([c]) => c === payload[0])?.[1] ?? "";
    try {
      return prefix + new TextDecoder("utf-8", { fatal: true }).decode(payload.subarray(1));
    } catch {
      return null;
    }
  }
  return null;
}

/** La carte porte exactement le lien attendu (un seul enregistrement URL, identique). */
export function isExpectedCardLink(urls: readonly (string | null)[], expected: string): boolean {
  return urls.length === 1 && urls[0] === expected;
}

export function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function fromHex(hex: string): Uint8Array | null {
  if (!/^(?:[0-9a-fA-F]{2})*$/.test(hex)) return null;
  return Uint8Array.from(hex.match(/../g) ?? [], (h) => parseInt(h, 16));
}

/** Lien d'appairage de la passerelle (schéma d'URL enregistré par l'installateur macOS / Windows). */
export function bridgePairUrl(appUrl: string, token: string): string {
  const q = new URLSearchParams({ url: appUrl.replace(/\/+$/, ""), token });
  return `scoutwallet-bridge://pair?${q}`;
}
