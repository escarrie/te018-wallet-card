import { ArrowRight } from "lucide-react";
import { formatCents } from "@/lib/money";
import { cn } from "@/lib/utils";

/** Montant XXL (solde fiche carte 60 px / 800, saisie 56 px). */
export function AmountDisplay({
  label,
  cents,
  text,
  size = "xl",
  className,
  valueClassName,
}: {
  label?: string;
  cents?: number;
  /** Texte affiché à la place du montant formaté (ex. saisie en cours). */
  text?: string;
  size?: "lg" | "xl";
  className?: string;
  valueClassName?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center gap-0.5 py-1", className)}>
      {label && (
        <span className="text-[13px] font-semibold tracking-[1px] text-muted-foreground uppercase">{label}</span>
      )}
      <span
        data-testid="amount-display"
        className={cn(
          "leading-[1.05] font-extrabold whitespace-nowrap text-primary-strong tabular",
          size === "xl" ? "text-[60px]" : "text-[56px]",
          valueClassName,
        )}
      >
        {text ?? formatCents(cents ?? 0)}
      </span>
    </div>
  );
}

/** Aperçu « Avant → Après » d'un solde. `afterCents = null` → « Impossible ». */
export function BalancePreview({
  beforeCents,
  afterCents,
  tone = "neutral",
  className,
}: {
  beforeCents: number;
  afterCents: number | null;
  tone?: "credit" | "neutral";
  className?: string;
}) {
  const impossible = afterCents === null || afterCents < 0;
  return (
    <div
      data-testid="balance-preview"
      className={cn(
        "flex items-center justify-between rounded-lg px-4 py-3",
        impossible ? "bg-danger-soft" : "bg-surface",
        className,
      )}
    >
      <div className="flex flex-col">
        <span className="text-xs text-muted-foreground">Avant</span>
        <span className="text-xl font-bold tabular">{formatCents(beforeCents)}</span>
      </div>
      <ArrowRight className="size-5 text-muted-foreground" aria-hidden />
      <div className="flex flex-col items-end">
        <span className="text-xs text-muted-foreground">Après</span>
        <span
          data-testid="balance-after"
          className={cn(
            "text-[22px] font-extrabold tabular",
            impossible ? "text-danger" : tone === "credit" ? "text-success" : "text-foreground",
          )}
        >
          {impossible ? "Impossible" : formatCents(afterCents)}
        </span>
      </div>
    </div>
  );
}
