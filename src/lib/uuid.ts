/**
 * UUID v4 côté client. `crypto.randomUUID()` n'existe qu'en contexte sécurisé (HTTPS / localhost) :
 * sur une adresse HTTP du réseau local, on le construit à partir de `crypto.getRandomValues` (disponible partout).
 */
export function uuidv4(): string {
  const c = globalThis.crypto;
  if (typeof c?.randomUUID === "function") return c.randomUUID();
  const b = c.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
