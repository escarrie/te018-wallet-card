import { CATEGORY_COLORS } from "./catalog";
import { SECTION_LABELS, SECTION_SHORT, type Section } from "./domain";

/** Couleur de la pastille d'une section (maquette Activités : ÉCL bleu, PIO rouge). */
export const SECTION_COLORS: Record<Section, { bg: string; fg: string }> = {
  eclaireurs: CATEGORY_COLORS.blue,
  pionniers: CATEGORY_COLORS.red,
  louveteaux: CATEGORY_COLORS.green,
  baladins: CATEGORY_COLORS.amber,
  staff: CATEGORY_COLORS.violet,
};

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

export function sectionBadge(section: Section | null) {
  if (!section) return { short: "—", label: "Unité", bg: CATEGORY_COLORS.slate.bg, fg: CATEGORY_COLORS.slate.fg };
  return { short: SECTION_SHORT[section], label: SECTION_LABELS[section], ...SECTION_COLORS[section] };
}

export function productsLabel(n: number) {
  return n === 0 ? "aucun produit" : n === 1 ? "1 produit" : `${n} produits`;
}

/** Aperçu : 4 produits puis « +N ». */
export function chipPreview(names: string[], max = 4): string[] {
  return names.length <= max ? names : [...names.slice(0, max), `+${names.length - max}`];
}
