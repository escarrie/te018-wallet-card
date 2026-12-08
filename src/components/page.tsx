import { cn } from "@/lib/utils";

const SIZES = {
  /** Formulaires et parcours en étapes : colonne lisible même sur tablette. */
  narrow: "max-w-[480px] md:max-w-xl",
  /** Écrans opérationnels (fiche carte, recharge…) : colonne de 680 px sur tablette / PC (maquettes Tab*). */
  default: "max-w-[480px] md:max-w-[680px]",
  /** Écrans de gestion (dashboard, historique, produits) : pleine largeur sur tablette paysage. */
  wide: "max-w-[480px] md:max-w-none xl:max-w-[1440px]",
} as const;

/**
 * Conteneur d'écran responsive (décision 9) : mobile = maquettes 390 px (padding 16/20) ;
 * tablette / PC = colonne de 680 px (à côté du panneau de contexte, cf. `ScreenLayout`) ou pleine largeur (`wide`).
 */
export function Page({
  children,
  className,
  size = "default",
  gap = "gap-4",
}: {
  children: React.ReactNode;
  className?: string;
  size?: keyof typeof SIZES;
  gap?: string;
}) {
  return (
    <main
      className={cn(
        "mx-auto flex w-full flex-1 flex-col px-5 pt-4 pb-[max(24px,var(--safe-bottom))] md:px-8 md:pt-6 md:pb-8",
        SIZES[size],
        gap,
        className,
      )}
    >
      {children}
    </main>
  );
}
