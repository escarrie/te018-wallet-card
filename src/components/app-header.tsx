import { ArrowLeft, Settings } from "lucide-react";
import { UnitLogo } from "@/components/brand";
import { IconButton, IconLink } from "@/components/icon-button";

/** En-tête d'écran : bouton retour, titre (+ sous-titre), action à droite. */
export function AppHeader({
  title,
  subtitle,
  backHref,
  backLabel = "Retour",
  onBack,
  right,
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  backHref?: string;
  backLabel?: string;
  /** Retour géré côté client (étape précédente d'un parcours) ; prioritaire sur `backHref`. */
  onBack?: () => void;
  right?: React.ReactNode;
}) {
  return (
    <header className="flex items-center gap-3">
      {onBack && (
        <IconButton label="Étape précédente" onClick={onBack}>
          <ArrowLeft className="size-[22px]" aria-hidden />
        </IconButton>
      )}
      {!onBack && backHref && (
        <IconLink href={backHref} label={backLabel}>
          <ArrowLeft className="size-[22px]" aria-hidden />
        </IconLink>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <h1 className="truncate text-xl font-bold">{title}</h1>
        {subtitle && <span className="truncate text-[13px] text-muted-foreground">{subtitle}</span>}
      </div>
      {right}
    </header>
  );
}

/** En-tête de l'accueil caisse (maquette Main) : logo, « Caisse de l'unité », compte connecté, paramètres (tablette / PC). */
export function HomeHeader({ username }: { username: string }) {
  return (
    <header className="flex items-center gap-3">
      <UnitLogo size={44} />
      <div className="flex flex-1 flex-col gap-0.5">
        <span className="text-[17px] font-bold">Caisse de l&apos;unité</span>
        <span className="text-[13px] text-muted-foreground">Connecté : {username}</span>
      </div>
      {/* Mobile : Paramètres est dans « Plus » de la barre du bas (plan 23). */}
      <IconLink href="/settings" label="Paramètres" className="hidden md:flex">
        <Settings className="size-[22px]" aria-hidden />
      </IconLink>
    </header>
  );
}
