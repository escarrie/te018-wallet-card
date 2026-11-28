import { BrandStripe, UnitLogo } from "@/components/brand";

/** Gabarit des écrans d'authentification (maquette Login) : en-tête bleu + formulaire clair arrondi. */
export function AuthShell({
  title,
  subtitle,
  children,
}: {
  title?: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <main className="flex min-h-dvh flex-col bg-primary-strong">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col">
        <div className="flex flex-1 flex-col items-center justify-center gap-3.5 px-6 py-8 text-white">
          <UnitLogo />
          <h1 className="mt-1.5 text-center text-[28px] leading-tight font-extrabold">
            {title ?? "Les Scouts de Châtelineau"}
          </h1>
          <p className="text-center text-[15px] text-on-primary-muted">
            {subtitle ?? "Caisse & cartes NFC · espace animateurs"}
          </p>
        </div>
        <BrandStripe overlap className="rounded-none" />
        <div className="relative rounded-t-[28px] bg-background px-6 pt-7 pb-8">{children}</div>
      </div>
    </main>
  );
}
