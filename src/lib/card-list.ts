import { formatDate, formatRelativeDay } from "./dates";
import { memberFullName } from "./member";
import { BLOCK_REASON_LABELS, type BlockReason, type CardStatus, formatSections, type Section } from "./domain";

/** Filtres de la liste des cartes (maquette Cartes). « Actives » inclut les cartes qui expirent bientôt. */
export const CARD_FILTERS = [
  "all",
  "active",
  "expiring",
  "blocked",
  "in_stock",
  "returned",
  "expired",
  "unlinked",
] as const;
export type CardFilter = (typeof CARD_FILTERS)[number];
export const CARD_FILTER_LABELS: Record<CardFilter, string> = {
  all: "Toutes",
  active: "Actives",
  expiring: "Expire bientôt",
  blocked: "Bloquées",
  in_stock: "En stock",
  returned: "Rendues",
  expired: "Expirées",
  unlinked: "Lien non programmé",
};

export interface CardListParams {
  q: string;
  filter: CardFilter;
}

export function parseCardListParams(sp: Record<string, string | string[] | undefined>): CardListParams {
  const raw = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");
  const status = raw(sp.status);
  return {
    q: raw(sp.q).trim().slice(0, 80),
    filter: (CARD_FILTERS as readonly string[]).includes(status) ? (status as CardFilter) : "all",
  };
}

export function cardListQuery(p: Partial<CardListParams>): string {
  const sp = new URLSearchParams();
  if (p.q) sp.set("q", p.q);
  if (p.filter && p.filter !== "all") sp.set("status", p.filter);
  return sp.size ? `?${sp}` : "";
}

/** `#042`, `042`, `42` → 42 (recherche par numéro gravé) ; sinon null. */
export function parseCardNumberQuery(q: string): number | null {
  const m = /^#?\s*(\d{1,6})$/.exec(q.trim());
  return m ? Number(m[1]) : null;
}

/** Statut affiché dans la liste : une carte active proche de la péremption devient « expire bientôt ». */
export type ListStatus = CardStatus | "expiring";

export interface CardListItem {
  id: string;
  number: number;
  status: CardStatus;
  expiring: boolean;
  expiresAt: Date | null;
  engraved: boolean;
  balanceCents: number;
  lastActivity: Date;
  blockedAt: Date | null;
  blockReason: BlockReason | null;
  closedAt: Date | null;
  createdAt: Date;
  firstName: string | null;
  lastName: string | null;
  totem: string | null;
  sections: Section[];
}

export function listStatus(c: Pick<CardListItem, "status" | "expiring">): ListStatus {
  return c.status === "active" && c.expiring ? "expiring" : c.status;
}

/** « Léo Dubois · « Renard » », « Léo Dubois », « « Renard » » ou « Aucun détenteur ». */
export function cardHolderLabel(c: Pick<CardListItem, "firstName" | "lastName" | "totem">): string {
  return memberFullName(c) ?? "Aucun détenteur";
}

/**
 * Ligne secondaire : section · gravure · repère de date selon le statut.
 * `withSections: false` quand l'écran affiche déjà les sections en pastilles (plan 22).
 */
export function cardMetaLabel(
  c: CardListItem,
  now: Date = new Date(),
  { withSections = true }: { withSections?: boolean } = {},
): string {
  const parts: string[] = [];
  const sections = withSections ? formatSections(c.sections) : "";
  if (sections) parts.push(sections);
  const status = listStatus(c);
  if (c.engraved) parts.push("gravée");
  else if (status === "in_stock") parts.push("Non gravée");
  switch (status) {
    case "active":
      parts.push(formatRelativeDay(c.lastActivity, now, false));
      break;
    case "expiring":
      if (c.expiresAt) parts.push(`expire le ${formatDate(c.expiresAt)}`);
      break;
    case "blocked": {
      const reason = c.blockReason ? BLOCK_REASON_LABELS[c.blockReason].toLowerCase() : "bloquée";
      parts.push(c.blockedAt ? `${reason} le ${formatDate(c.blockedAt)}` : reason);
      break;
    }
    case "in_stock":
      parts.push(c.closedAt ? `rendue le ${formatDate(c.closedAt)}` : `en stock depuis le ${formatDate(c.createdAt)}`);
      break;
    case "returned":
      if (c.closedAt) parts.push(`rendue le ${formatDate(c.closedAt)}`);
      break;
    case "expired":
      if (c.closedAt) parts.push(`expirée le ${formatDate(c.closedAt)}`);
      break;
  }
  return parts.join(" · ");
}

/** Le solde n'a de sens que pour une carte en circulation (active ou bloquée). */
export function showsBalance(status: CardStatus): boolean {
  return status === "active" || status === "blocked";
}
