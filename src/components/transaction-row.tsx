import type { TransactionType } from "@/lib/domain";
import { formatCents } from "@/lib/money";
import { TONE_CLASSES, TRANSACTION_STYLES } from "@/lib/transaction-display";
import { cn } from "@/lib/utils";

export interface TransactionRowProps {
  type: TransactionType;
  label?: string;
  meta?: string;
  amountCents: number;
  /** Affiche le signe (+/−). Les mouvements hors solde (vente de carte…) s'affichent sans signe. */
  signed?: boolean;
  suspicious?: boolean;
  as?: "li" | "div";
  className?: string;
}

/** Ligne de transaction : pastille typée + libellé + méta + montant coloré (maquettes Carte / Historique). */
export function TransactionRow({
  type,
  label,
  meta,
  amountCents,
  signed = true,
  suspicious = false,
  as: Tag = "li",
  className,
}: TransactionRowProps) {
  const style = TRANSACTION_STYLES[type];
  const tone = TONE_CLASSES[suspicious ? "danger" : style.tone];
  return (
    <Tag
      data-type={type}
      data-suspicious={suspicious || undefined}
      className={cn(
        "flex items-center gap-3 border-b border-muted px-3.5 py-3 last:border-b-0",
        suspicious && "bg-[#FFF6F5] shadow-[inset_4px_0_0_var(--danger)]",
        className,
      )}
    >
      <span
        aria-hidden
        className={cn(
          "flex size-9 shrink-0 items-center justify-center rounded-[11px] text-[13px] font-extrabold",
          tone.badge,
        )}
      >
        {suspicious ? "!" : style.tag}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-[15px] font-semibold">{label ?? style.label}</span>
        {(meta || suspicious) && (
          <span className="truncate text-xs text-muted-foreground">
            {meta}
            {suspicious ? `${meta ? " · " : ""}doublon possible` : ""}
          </span>
        )}
      </div>
      <span className={cn("text-base font-bold whitespace-nowrap tabular", tone.text)}>
        {signed ? formatCents(amountCents, { signed: true }) : formatCents(Math.abs(amountCents))}
      </span>
    </Tag>
  );
}
