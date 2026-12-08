import { BrandStripe, UnitLogo } from "@/components/brand";

/**
 * Gabarit des écrans d'authentification.
 * Mobile / tablette portrait (maquette Login) : en-tête bleu + formulaire clair arrondi.
 * ≥ 1024 px (maquette TabLogin) : panneau bleu de 600 px à gauche, formulaire centré (440 px) à droite.
 */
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
    <main data-status-bar="primary" className="flex flex-1 flex-col bg-primary-strong lg:flex-row lg:bg-background">
      <section className="relative mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-3.5 px-6 py-8 text-center text-white md:max-w-xl lg:mx-0 lg:w-[600px] lg:max-w-none lg:flex-none lg:gap-[18px] lg:bg-primary-strong lg:p-10">
        <UnitLogo className="lg:hidden" />
        <UnitLogo size={150} className="hidden lg:flex" />
        <h1 className="mt-1.5 text-[28px] leading-tight font-extrabold lg:mt-2 lg:text-4xl">
          {title ?? "Les Scouts de Châtelineau"}
        </h1>
        <p className="text-[15px] text-on-primary-muted lg:text-[17px]">
          {subtitle ?? "Caisse & cartes NFC · espace animateurs"}
        </p>
        <div aria-hidden className="absolute inset-x-0 bottom-0 hidden h-[18px] items-center bg-primary lg:flex">
          <div className="h-2 w-full bg-brand-red" />
        </div>
      </section>
      <div className="mx-auto w-full max-w-md md:max-w-xl lg:mx-0 lg:flex lg:max-w-none lg:flex-1 lg:items-center lg:justify-center lg:p-10">
        <BrandStripe overlap className="lg:hidden" />
        <div className="relative rounded-t-[28px] bg-background px-6 pt-7 pb-8 md:px-10 lg:w-full lg:max-w-[440px] lg:rounded-none lg:p-0">
          {children}
        </div>
      </div>
    </main>
  );
}
