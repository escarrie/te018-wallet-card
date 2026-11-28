/** Présentation des transactions (maquettes Historique / Carte) : libellé de filtre, pastille, couleurs. */
import type { TransactionType } from "./domain";

export type TransactionTone = "neutral" | "credit" | "transfer" | "card" | "return" | "unit" | "danger";

export interface TransactionStyle {
  /** Libellé de catégorie (chips de filtre de l'historique). */
  category: string;
  /** Libellé court par défaut. */
  label: string;
  /** Caractère affiché dans la pastille. */
  tag: string;
  tone: TransactionTone;
}

export const TRANSACTION_STYLES: Record<TransactionType, TransactionStyle> = {
  sale: { category: "Vente", label: "Vente", tag: "V", tone: "neutral" },
  topup: { category: "Recharge", label: "Recharge", tag: "R", tone: "credit" },
  manual_debit: { category: "Débit", label: "Débit manuel", tag: "D", tone: "neutral" },
  transfer_out: { category: "Transfert", label: "Transfert sortant", tag: "T", tone: "transfer" },
  transfer_in: { category: "Transfert", label: "Transfert entrant", tag: "T", tone: "transfer" },
  card_sale: { category: "Vente de carte", label: "Vente de carte", tag: "#", tone: "card" },
  engraving: { category: "Gravure", label: "Gravure", tag: "G", tone: "card" },
  card_return_refund: { category: "Retour de carte", label: "Reprise de la carte", tag: "↩", tone: "return" },
  balance_refund: { category: "Retour de carte", label: "Solde remboursé", tag: "↩", tone: "return" },
  balance_to_unit: { category: "Reversement unité", label: "Solde reversé à l'unité", tag: "U", tone: "unit" },
  expiry_to_unit: { category: "Péremption", label: "Péremption · reversement à l'unité", tag: "P", tone: "unit" },
  adjustment: { category: "Ajustement", label: "Ajustement", tag: "±", tone: "neutral" },
};

/** Classes Tailwind (fond de pastille + couleur du texte / montant) par tonalité. */
export const TONE_CLASSES: Record<TransactionTone, { badge: string; text: string }> = {
  neutral: { badge: "bg-muted text-foreground", text: "text-foreground" },
  credit: { badge: "bg-success-soft text-success", text: "text-success" },
  transfer: { badge: "bg-primary-soft text-primary-strong", text: "text-primary-strong" },
  card: { badge: "bg-engraved text-engraved-ink", text: "text-engraved-ink" },
  return: { badge: "bg-warning-soft text-warning", text: "text-warning" },
  unit: { badge: "bg-unit-soft text-unit", text: "text-unit" },
  danger: { badge: "bg-danger-soft text-danger", text: "text-danger" },
};

/** Catégories de filtre, dans l'ordre de la maquette Historique. */
export const TRANSACTION_CATEGORIES = [
  "Vente",
  "Recharge",
  "Débit",
  "Transfert",
  "Vente de carte",
  "Gravure",
  "Retour de carte",
  "Reversement unité",
  "Péremption",
  "Ajustement",
] as const;

export function typesForCategory(category: string): TransactionType[] {
  return (Object.keys(TRANSACTION_STYLES) as TransactionType[]).filter(
    (t) => TRANSACTION_STYLES[t].category === category,
  );
}
