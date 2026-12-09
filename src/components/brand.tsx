import { cn } from "@/lib/utils";

/**
 * Logo de l'unité (celui de te018.be, plan 33), servi en local depuis `public/brand/`.
 * Pas `public/icons/` : le service worker sert ce dossier « cache d'abord », et les appareils qui avaient
 * l'app avant le plan 32 y gardent l'ancien rond « TE018 » sous le même nom (plan 34).
 * Fond blanc rond : l'intérieur du logo est transparent et il s'affiche aussi sur les blocs bleus.
 */
export function UnitLogo({ size = 112, className }: { size?: number; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- icône statique déjà aux bonnes tailles (192 / 512 px)
    <img
      src={size <= 96 ? "/brand/logo-te018-192.png" : "/brand/logo-te018-512.png"}
      alt="Logo de l'unité TE018"
      width={size}
      height={size}
      draggable={false}
      className={cn("shrink-0 rounded-full bg-white object-contain select-none", className)}
      style={{ width: size, height: size }}
    />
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
