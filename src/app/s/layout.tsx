import type { Metadata } from "next";

/**
 * Pages publiques des familles (`/s/<jeton>`, plan 20) : hors de l'application des animateurs.
 * Pas de manifeste PWA (aucune invite d'installation), pas d'indexation, pas de référent transmis.
 */
export const metadata: Metadata = {
  title: { default: "Solde de la carte", template: "%s · TE018" },
  applicationName: "Les Scouts de Châtelineau",
  manifest: null,
  appleWebApp: null,
  robots: { index: false, follow: false, nocache: true },
  referrer: "no-referrer",
};

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return <div className="flex min-h-dvh flex-col bg-background">{children}</div>;
}
