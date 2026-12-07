import type { Section } from "./domain";
import { formatShare, FULL_SHARE_BP, type SectionShare, sharesTotal } from "./section-split";
import { sectionBadgeInfo, UNIT_LABEL } from "./sections";
import { SECTION_LABELS } from "./domain";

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

/**
 * Libellé des sections d'une activité (plan 26) : « Unité », « Pionniers » (100 %),
 * « Louveteaux 50 % · Éclaireurs 50 % », avec « Unité 30 % » s'il reste une part.
 */
export function activitySectionsLabel(shares: readonly SectionShare[]): string {
  if (shares.length === 0) return UNIT_LABEL;
  if (shares.length === 1 && shares[0].shareBp === FULL_SHARE_BP) return SECTION_LABELS[shares[0].section];
  const parts = shares.map((s) => `${SECTION_LABELS[s.section]} ${formatShare(s.shareBp)}`);
  const rest = FULL_SHARE_BP - sharesTotal(shares);
  if (rest > 0) parts.push(`${UNIT_LABEL} ${formatShare(rest)}`);
  return parts.join(" · ");
}
