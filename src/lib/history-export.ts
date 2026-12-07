/**
 * Export CSV de l'historique (plan 29) : une ligne par produit vendu, une ligne pour les autres opérations.
 * Fonctions pures, testées ; la route `/api/history/export` se contente de les écrire en flux.
 */
import { formatDate, formatTime } from "./dates";
import type { TransactionType } from "./domain";
import { csvAmount } from "./history";
import { memberFullName } from "./member";
import { formatCents } from "./money";
import { transactionLabel, type LabelSource } from "./transaction-label";
import { TRANSACTION_STYLES } from "./transaction-display";

export const EXPORT_HEADER = [
  "Date",
  "Heure",
  "Activité",
  "Type",
  "Carte",
  "Détenteur",
  "Produit",
  "Quantité",
  "Détail",
  "Montant produit (EUR)",
  "Montant total (EUR)",
  "Solde carte après (EUR)",
  "Stock après",
] as const;

/** Ligne vendue : snapshot du nom et du prix, stock restant si le produit était suivi. */
export interface ExportItem {
  productName: string;
  quantity: number;
  unitPriceCents: number;
  /** `stock_movements.quantity_after` de la vente ; null si le stock n'était pas suivi. */
  stockAfter: number | null;
}

export interface ExportTransaction extends LabelSource {
  type: TransactionType;
  amountCents: number;
  balanceAfterCents: number | null;
  createdAt: Date;
  cardNumber: number | null;
  firstName: string | null;
  lastName: string | null;
  totem: string | null;
  activityName: string | null;
  items: ExportItem[];
}

export type ExportCell = string | number | null;

/**
 * Lignes CSV d'une transaction. Vente : une ligne par produit ; « Montant total » et « Solde carte après »
 * ne figurent que sur la première ligne, pour qu'une somme de colonne ne compte pas deux fois la vente.
 * Les montants gardent le signe de l'effet sur le solde (vente négative, recharge positive) :
 * la somme des « Montant produit » d'une vente vaut son « Montant total ».
 */
export function exportRows(t: ExportTransaction): ExportCell[][] {
  const common: ExportCell[] = [
    formatDate(t.createdAt),
    formatTime(t.createdAt, true),
    t.activityName ?? "",
    TRANSACTION_STYLES[t.type].category,
    t.cardNumber ? `#${String(t.cardNumber).padStart(3, "0")}` : "",
    memberFullName(t) ?? "",
  ];
  const total = csvAmount(t.amountCents);
  const balance = t.balanceAfterCents === null ? "" : csvAmount(t.balanceAfterCents);
  if (t.type !== "sale" || t.items.length === 0) {
    return [[...common, "", "", transactionLabel({ ...t, itemNames: [] }), "", total, balance, ""]];
  }
  const sign = t.amountCents < 0 ? -1 : 1;
  return t.items.map((i, n) => [
    ...common,
    i.productName,
    i.quantity,
    `${i.quantity} × ${formatCents(i.unitPriceCents).replace(/\s/g, " ")}`,
    csvAmount(sign * i.quantity * i.unitPriceCents),
    n === 0 ? total : "",
    n === 0 ? balance : "",
    i.stockAfter ?? "",
  ]);
}
