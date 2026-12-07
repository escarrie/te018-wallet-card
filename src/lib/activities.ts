import type { Section } from "./domain";
import { sectionBadgeInfo } from "./sections";

export type ActivityStatus = "open" | "planned" | "ended";

export const ACTIVITY_STATUS_LABELS: Record<ActivityStatus, string> = {
  open: "Ouverte",
  planned: "Planifiée",
  ended: "Terminée",
};

/** Ouverte si `is_open`, Planifiée si la date est future, Terminée sinon. */
export function activityStatus(a: { isOpen: boolean; startsOn: string | null }, today: string): ActivityStatus {
  if (a.isOpen) return "open";
  if (a.startsOn && a.startsOn > today) return "planned";
  return "ended";
}

/** Date du jour (Europe/Brussels) au format AAAA-MM-JJ. */
export function todayIso(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Brussels",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** « Juillet 2027 » à partir de « 2027-07-14 ». */
export function monthYearLabel(isoDate: string): string {
  const [y, m] = isoDate.split("-").map(Number);
  const label = new Intl.DateTimeFormat("fr-BE", { month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(Date.UTC(y, m - 1, 1)),
  );
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/** Pastille d'une activité : couleur pleine de sa section (plan 22), ardoise pastel pour « Unité ». */
export function sectionBadge(section: Section | null) {
  return sectionBadgeInfo(section);
}

export function productsLabel(n: number) {
  return n === 0 ? "aucun produit" : n === 1 ? "1 produit" : `${n} produits`;
}

/** Aperçu : 4 produits puis « +N ». */
export function chipPreview(names: string[], max = 4): string[] {
  return names.length <= max ? names : [...names.slice(0, max), `+${names.length - max}`];
}
