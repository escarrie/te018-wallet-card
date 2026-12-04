/** Libellés de la page publique du solde (plan 20) : jamais de note ni de nom, seulement le type et l'activité. */
import type { CardStatus, TransactionType } from "./domain";

const LABELS: Partial<Record<TransactionType, string>> = {
  sale: "Achat",
  topup: "Recharge",
  manual_debit: "Débit",
  transfer_out: "Transfert vers une autre carte",
  transfer_in: "Transfert reçu",
  balance_refund: "Solde remboursé",
  balance_to_unit: "Solde reversé à l'unité",
  expiry_to_unit: "Carte expirée : solde reversé à l'unité",
  adjustment: "Correction",
};

export function publicOperationLabel(op: { type: TransactionType; activity: string | null }): string {
  const label = LABELS[op.type] ?? "Opération";
  return op.activity && (op.type === "sale" || op.type === "topup") ? `${label} · ${op.activity}` : label;
}

export const PUBLIC_STATUS_NOTES: Partial<Record<CardStatus, string>> = {
  blocked: "Carte bloquée : elle ne peut plus être utilisée. Adressez-vous à un animateur.",
  returned: "Carte rendue : elle n'est plus utilisable.",
  expired: "Carte expirée faute d'utilisation.",
};
