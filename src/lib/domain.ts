/**
 * Référentiel métier partagé client/serveur : statuts de carte, types de transaction, sections.
 * Les valeurs correspondent aux enums Postgres (plan 02).
 */

export const CARD_STATUSES = ["in_stock", "active", "blocked", "returned", "expired"] as const;
export type CardStatus = (typeof CARD_STATUSES)[number];

export const BLOCK_REASONS = ["lost", "stolen", "other"] as const;
export type BlockReason = (typeof BLOCK_REASONS)[number];
export const BLOCK_REASON_LABELS: Record<BlockReason, string> = {
  lost: "Perdue",
  stolen: "Volée",
  other: "Autre",
};

/** Motifs d'un mouvement de stock (plan 25). */
export const STOCK_MOVEMENT_REASONS = ["sale", "restock", "correction", "merge"] as const;
export type StockMovementReason = (typeof STOCK_MOVEMENT_REASONS)[number];

export const SECTIONS = ["baladins", "louveteaux", "eclaireurs", "pionniers", "iama", "staff"] as const;
export type Section = (typeof SECTIONS)[number];
export const SECTION_LABELS: Record<Section, string> = {
  baladins: "Baladins",
  louveteaux: "Louveteaux",
  eclaireurs: "Éclaireurs",
  pionniers: "Pionniers",
  iama: "Iama",
  staff: "Staff d'Unité",
};
/** « Éclaireurs, Pionniers » (ordre des sections de l'unité) ; chaîne vide si aucune. */
export function formatSections(sections: readonly Section[] | null | undefined): string {
  if (!sections?.length) return "";
  return SECTIONS.filter((s) => sections.includes(s))
    .map((s) => SECTION_LABELS[s])
    .join(", ");
}
/** Ajoute ou retire une section d'une sélection (boutons bascule du formulaire). */
export function toggleSection(sections: readonly Section[], s: Section): Section[] {
  return sections.includes(s)
    ? sections.filter((x) => x !== s)
    : SECTIONS.filter((x) => x === s || sections.includes(x));
}
/** Abréviation affichée dans les pastilles (maquettes : « ÉCL »). */
export const SECTION_SHORT: Record<Section, string> = {
  baladins: "BAL",
  louveteaux: "LOU",
  eclaireurs: "ÉCL",
  pionniers: "PIO",
  iama: "IAM",
  staff: "STA",
};

export const TRANSACTION_TYPES = [
  "card_sale",
  "engraving",
  "topup",
  "sale",
  "manual_debit",
  "transfer_out",
  "transfer_in",
  "card_return_refund",
  "balance_refund",
  "balance_to_unit",
  "expiry_to_unit",
  "adjustment",
] as const;
export type TransactionType = (typeof TRANSACTION_TYPES)[number];

/**
 * Types qui modifient le solde de la carte (`amount_cents` = effet signé sur le solde).
 * Les autres (`card_sale`, `engraving`, `card_return_refund`) sont des mouvements de caisse hors solde.
 */
const BALANCE_TYPES = new Set<TransactionType>([
  "topup",
  "sale",
  "manual_debit",
  "transfer_out",
  "transfer_in",
  "balance_refund",
  "balance_to_unit",
  "expiry_to_unit",
  "adjustment",
]);

export function affectsBalance(type: TransactionType): boolean {
  return BALANCE_TYPES.has(type);
}

export const PAYMENT_METHODS = ["cash", "other"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const CLOSE_MOTIVES = ["returned", "left"] as const;
export type CloseMotive = (typeof CLOSE_MOTIVES)[number];
export const BALANCE_DESTINATIONS = ["refund", "unit"] as const;
export type BalanceDestination = (typeof BALANCE_DESTINATIONS)[number];
