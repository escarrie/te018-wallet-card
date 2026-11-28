import { formatCents, type FormatCentsOptions } from "@/lib/money";
import { cn } from "@/lib/utils";

/** Montant formaté (`13,50 €`), chiffres tabulaires. */
export function Money({ cents, className, ...options }: { cents: number; className?: string } & FormatCentsOptions) {
  return <span className={cn("whitespace-nowrap tabular", className)}>{formatCents(cents, options)}</span>;
}
