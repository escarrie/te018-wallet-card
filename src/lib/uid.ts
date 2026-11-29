/**
 * UID de tag NFC (NTAG213 : 7 octets).
 * Forme normalisée (stockée en base) : hex minuscules sans séparateur, 4, 7 ou 10 octets — ex. `04a35f2b7c6180`.
 */
export const READER_UID_FORMATS = ["hex", "hex-reversed", "decimal", "decimal-reversed"] as const;
export type ReaderUidFormat = (typeof READER_UID_FORMATS)[number];

const VALID_BYTE_LENGTHS = [4, 7, 10];

export class InvalidUidError extends Error {
  constructor(raw: string, reason: string) {
    super(`UID invalide « ${raw} » : ${reason}`);
    this.name = "InvalidUidError";
  }
}

export function isNormalizedUid(uid: string): boolean {
  return /^(?:[0-9a-f]{8}|[0-9a-f]{14}|[0-9a-f]{20})$/.test(uid);
}

function reverseBytes(hex: string): string {
  return (hex.match(/../g) ?? []).reverse().join("");
}

/** Décimal → hex, complété à 4, 7 ou 10 octets (zéros de tête perdus par la conversion décimale). */
function decimalToHex(digits: string, raw: string): string {
  if (!/^\d+$/.test(digits)) throw new InvalidUidError(raw, "caractères non décimaux");
  const hex = BigInt(digits).toString(16);
  // Un nombre de plus de 10 chiffres ne tient pas sur 4 octets (max 4 294 967 295) : UID 7 octets.
  const bytes = digits.length > 10 || hex.length > 8 ? (hex.length > 14 ? 10 : 7) : 4;
  if (hex.length > bytes * 2) throw new InvalidUidError(raw, "trop long");
  return hex.padStart(bytes * 2, "0");
}

/**
 * Normalise un UID lu par Web NFC (`aa:bb:…`) ou tapé par un lecteur USB en mode clavier.
 * - accepte `:`, `-`, espaces, majuscules ;
 * - `hex` : tel quel ; `hex-reversed` : inverse l'ordre des octets ;
 * - `decimal` / `decimal-reversed` : conversion BigInt → hex (padding 4/7/10 octets), inversion éventuelle ;
 * - rejette les longueurs ≠ 4/7/10 octets et les caractères invalides (InvalidUidError).
 */
export function normalizeUid(raw: string, format: ReaderUidFormat = "hex"): string {
  const compact = raw
    .trim()
    .replace(/[\s:-]/g, "")
    .toLowerCase();
  if (!compact) throw new InvalidUidError(raw, "vide");
  let hex: string;
  if (format === "decimal" || format === "decimal-reversed") {
    hex = decimalToHex(compact, raw);
    if (format === "decimal-reversed") hex = reverseBytes(hex);
  } else {
    if (!/^[0-9a-f]+$/.test(compact)) throw new InvalidUidError(raw, "caractères non hexadécimaux");
    if (compact.length % 2 !== 0) throw new InvalidUidError(raw, "nombre impair de chiffres");
    hex = format === "hex-reversed" ? reverseBytes(compact) : compact;
  }
  if (!VALID_BYTE_LENGTHS.includes(hex.length / 2)) {
    throw new InvalidUidError(raw, `${hex.length / 2} octets (attendu 4, 7 ou 10)`);
  }
  return hex;
}

/** Variante sans exception. */
export function tryNormalizeUid(raw: string, format: ReaderUidFormat = "hex"): string | null {
  try {
    return normalizeUid(raw, format);
  } catch {
    return null;
  }
}

/** `04a35f2b7c6180` → `04:A3:5F:2B:7C:61:80`. */
export function formatUidForDisplay(uid: string): string {
  return (uid.match(/../g) ?? []).join(":").toUpperCase();
}
