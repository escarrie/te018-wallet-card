/** UID de tag NFC normalisé : hex minuscules sans séparateur, 4, 7 ou 10 octets (complété au plan 03). */
export function isNormalizedUid(uid: string): boolean {
  return /^(?:[0-9a-f]{8}|[0-9a-f]{14}|[0-9a-f]{20})$/.test(uid);
}
