import { stockLabel, stockLevel } from "@/lib/stock";
import { cn } from "@/lib/utils";

const TONES = {
  ok: "bg-muted text-[#3B4456]",
  low: "bg-[#FFF1DB] text-[#8A4B00]",
  out: "bg-danger-soft text-danger",
} as const;

/** Pastille de stock d'un produit suivi (plan 25) : rien si le stock n'est pas suivi. */
export function StockPill({
  quantity,
  threshold,
  className,
}: {
  quantity: number | null;
  threshold: number;
  className?: string;
}) {
  const level = stockLevel(quantity, threshold);
  if (level === "untracked") return null;
  return (
    <span
      data-testid="stock-pill"
      data-level={level}
      className={cn(
        "inline-flex w-fit items-center rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums",
        TONES[level],
        className,
      )}
    >
      {stockLabel(quantity, threshold)}
    </span>
  );
}
