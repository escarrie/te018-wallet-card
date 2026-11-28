import { cn } from "@/lib/utils";

/** Logo rond de l'unité (placeholder « TE018 » en attendant le vrai logo). */
export function UnitLogo({ size = 112, className }: { size?: number; className?: string }) {
  const border = Math.round(size * 0.0625);
  return (
    <div
      role="img"
      aria-label="Logo de l'unité TE018"
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full border-primary bg-white font-extrabold text-primary-strong",
        className,
      )}
      style={{
        width: size,
        height: size,
        borderWidth: border,
        boxShadow: `inset 0 0 0 ${Math.round(size * 0.054)}px var(--brand-red)`,
        fontSize: Math.round(size * 0.214),
      }}
    >
      TE018
    </div>
  );
}

/** Bande bleu/rouge (liseré TE018) en haut des blocs bleus. */
export function BrandStripe({ className, overlap = false }: { className?: string; overlap?: boolean }) {
  return (
    <div aria-hidden="true" className={cn("flex h-3.5 items-center bg-primary", overlap && "-mb-3.5", className)}>
      <div className="h-1.5 w-full bg-brand-red" />
    </div>
  );
}
