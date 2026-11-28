/** Formatage des dates en Europe/Brussels (fr-BE), déterministe côté serveur. */
const TZ = "Europe/Brussels";

const dateFmt = new Intl.DateTimeFormat("fr-BE", { timeZone: TZ, day: "2-digit", month: "2-digit", year: "numeric" });
const timeFmt = new Intl.DateTimeFormat("fr-BE", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });
const timeSecFmt = new Intl.DateTimeFormat("fr-BE", {
  timeZone: TZ,
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});
const dayKeyFmt = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });

export function formatDate(d: Date): string {
  return dateFmt.format(d);
}
export function formatTime(d: Date, withSeconds = false): string {
  return (withSeconds ? timeSecFmt : timeFmt).format(d).replace(/\s/g, "");
}
/** Clé de jour `YYYY-MM-DD` dans le fuseau de Bruxelles. */
export function dayKey(d: Date): string {
  return dayKeyFmt.format(d);
}

/** « aujourd'hui, 15:42 » / « hier, 14:00 » / « 14/09/2025 ». */
export function formatRelativeDay(d: Date, now: Date = new Date(), withTime = true): string {
  const today = dayKey(now);
  const yesterday = dayKey(new Date(now.getTime() - 86_400_000));
  const key = dayKey(d);
  if (key === today) return withTime ? `aujourd'hui, ${formatTime(d)}` : "aujourd'hui";
  if (key === yesterday) return withTime ? `hier, ${formatTime(d)}` : "hier";
  return formatDate(d);
}

/** Nombre de mois entiers écoulés entre deux dates. */
export function monthsBetween(from: Date, to: Date): number {
  let months = (to.getFullYear() - from.getFullYear()) * 12 + (to.getMonth() - from.getMonth());
  if (to.getDate() < from.getDate()) months -= 1;
  return Math.max(0, months);
}

/** Ajoute des mois (calendaires) à une date. */
export function addMonths(d: Date, months: number): Date {
  const r = new Date(d);
  const day = r.getDate();
  r.setDate(1);
  r.setMonth(r.getMonth() + months);
  const lastDay = new Date(r.getFullYear(), r.getMonth() + 1, 0).getDate();
  r.setDate(Math.min(day, lastDay));
  return r;
}
