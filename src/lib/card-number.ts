/** Parse `42`, `#042`, ` 042 ` → 42 (null si invalide). Fonction pure, utilisable client et serveur. */
export function parseCardNumber(input: string): number | null {
  const m = input
    .trim()
    .replace(/^#/, "")
    .match(/^\d{1,6}$/);
  if (!m) return null;
  const n = Number(m[0]);
  return n > 0 ? n : null;
}
