import { formatTime, formatRelativeDay } from "./dates";
import type { PaymentMethod, TransactionType } from "./domain";
import { TRANSACTION_STYLES } from "./transaction-display";

export interface LabelSource {
  type: TransactionType;
  amountCents: number;
  createdAt: Date;
  paymentMethod?: PaymentMethod | null;
  note?: string | null;
  itemNames?: string[];
  activityName?: string | null;
  username?: string | null;
  relatedCardNumber?: number | null;
}

const PAYMENT_LABELS: Record<string, string> = { cash: "espèces", transfer: "virement", other: "autre" };

/** Libellé d'une transaction (maquette Carte : « Vente · Ice Tea, Gaufre », « Recharge (espèces) »). */
export function transactionLabel(t: LabelSource): string {
  const base = TRANSACTION_STYLES[t.type].label;
  switch (t.type) {
    case "sale":
      return t.itemNames?.length ? `Vente · ${t.itemNames.join(", ")}` : base;
    case "topup":
      return t.paymentMethod ? `Recharge (${PAYMENT_LABELS[t.paymentMethod] ?? t.paymentMethod})` : base;
    case "manual_debit":
    case "adjustment":
      return t.note ? `${base} · ${t.note}` : base;
    case "transfer_out":
      return t.relatedCardNumber ? `Transfert vers #${String(t.relatedCardNumber).padStart(3, "0")}` : base;
    case "transfer_in":
      return t.relatedCardNumber ? `Transfert depuis #${String(t.relatedCardNumber).padStart(3, "0")}` : base;
    default:
      return base;
  }
}

/** « Aujourd'hui 15:42 · Bar Éclaireurs · Castor » ; « automatique » pour les opérations sans utilisateur. */
export function transactionMeta(t: LabelSource, now: Date = new Date()): string {
  const day = formatRelativeDay(t.createdAt, now, false);
  const when =
    day === "aujourd'hui" || day === "hier"
      ? `${day.charAt(0).toUpperCase()}${day.slice(1)} ${formatTime(t.createdAt)}`
      : day;
  const parts = [when];
  if (t.activityName) parts.push(t.activityName);
  parts.push(t.username ?? "automatique");
  return parts.join(" · ");
}
