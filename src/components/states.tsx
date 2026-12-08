import { Check, Loader2, WifiOff } from "lucide-react";
import Link from "next/link";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/** État de chargement (maquette Chargement) : squelette de fiche + message. */
export function LoadingState({
  message = "Chargement…",
  variant = "card",
}: {
  message?: string;
  variant?: "card" | "list";
}) {
  return (
    <div aria-busy="true" className="flex flex-col gap-4">
      {variant === "card" ? (
        <>
          <section className="flex flex-col gap-[18px] rounded-3xl border border-border bg-surface p-5">
            <div className="flex items-center gap-4">
              <Skeleton className="h-[60px] w-[92px] rounded-sm" />
              <div className="flex flex-1 flex-col gap-2">
                <Skeleton className="h-8 w-[110px] rounded-lg" />
                <Skeleton className="h-3 w-[170px] rounded-md" />
              </div>
            </div>
            <Skeleton className="h-16 rounded-lg" />
            <div className="flex flex-col items-center gap-2.5">
              <Skeleton className="h-3.5 w-[120px]" />
              <Skeleton className="h-14 w-[200px] rounded-sm" />
            </div>
          </section>
          <Skeleton className="h-16 rounded-2xl" />
          <div className="grid grid-cols-2 gap-2.5">
            <Skeleton className="h-14 rounded-xl" />
            <Skeleton className="h-14 rounded-xl" />
          </div>
        </>
      ) : (
        <div className="flex flex-col gap-2">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-16 rounded-xl" />
          ))}
        </div>
      )}
      <div
        role="status"
        className="mt-2 flex items-center justify-center gap-2.5 text-[15px] font-semibold text-muted-foreground"
      >
        <Loader2 className="size-5 animate-spin" aria-hidden />
        {message}
      </div>
    </div>
  );
}

/** Liste vide (maquette ListeVide). */
export function EmptyState({
  icon,
  title,
  description,
  actions,
  className,
}: {
  icon?: React.ReactNode;
  title: string;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-1 flex-col items-center justify-center gap-3.5 px-4 py-8 text-center", className)}>
      {icon && (
        <div className="flex size-28 items-center justify-center rounded-[32px] border-2 border-dashed border-input bg-surface text-[#9AA1AE]">
          {icon}
        </div>
      )}
      <h2 className="text-2xl font-extrabold">{title}</h2>
      {description && <p className="text-base leading-normal text-muted-foreground">{description}</p>}
      {actions && <div className="mt-2 flex w-full flex-col gap-2.5">{actions}</div>}
    </div>
  );
}

/** Écran de succès plein écran vert (maquette VenteOK) : retour visuel fort. */
export function SuccessScreen({
  title,
  amount,
  detail,
  children,
  actions,
}: {
  title: string;
  amount?: string;
  detail?: React.ReactNode;
  /** Bloc blanc (récap carte / nouveau solde). */
  children?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-success px-5 pt-[calc(24px+var(--safe-top))] pb-[calc(24px+var(--safe-bottom))] text-white"
    >
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col">
        <div className="flex flex-1 flex-col items-center justify-center gap-3.5 text-center">
          <div className="flex size-[140px] animate-in items-center justify-center rounded-full bg-white text-success duration-300 zoom-in-50">
            <Check className="size-[72px]" strokeWidth={3} aria-hidden />
          </div>
          <h1 className="mt-1.5 text-[30px] font-extrabold">{title}</h1>
          {amount && <span className="text-[56px] leading-none font-extrabold tabular">{amount}</span>}
          {detail && <span className="text-base text-[#D3F0DF]">{detail}</span>}
        </div>
        {children && <section className="mb-4 rounded-3xl bg-white p-[18px] text-foreground">{children}</section>}
        {actions && <div className="flex flex-col gap-2.5">{actions}</div>}
      </div>
    </div>
  );
}

/** Bouton principal blanc d'un écran de succès, avec barre de compte à rebours optionnelle. */
export function SuccessAction({
  href,
  children,
  countdownMs,
}: {
  href: string;
  children: React.ReactNode;
  countdownMs?: number;
}) {
  return (
    <Link
      href={href}
      className="relative flex h-[60px] items-center justify-center overflow-hidden rounded-xl bg-white text-lg font-bold text-[#14593A]"
    >
      {children}
      {countdownMs ? (
        <span
          aria-hidden
          className="absolute bottom-0 left-0 h-1 bg-success"
          style={{ animation: `success-countdown ${countdownMs}ms linear forwards` }}
        />
      ) : null}
    </Link>
  );
}

export function SuccessSecondaryAction({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="flex h-[52px] items-center justify-center rounded-lg border-[1.5px] border-[#8FD0AC] text-[15px] font-semibold text-white"
    >
      {children}
    </Link>
  );
}

/** Bandeau hors connexion (maquette HorsConnexion). */
export function OfflineBanner({ lastLoadedAt }: { lastLoadedAt?: string }) {
  return (
    <div
      role="alert"
      data-testid="offline-banner"
      className="flex items-center gap-3 rounded-lg bg-foreground p-3.5 text-white"
    >
      <span className="flex size-10 shrink-0 items-center justify-center rounded-sm bg-danger">
        <WifiOff className="size-5" aria-hidden />
      </span>
      <div className="flex flex-1 flex-col gap-0.5">
        <b className="text-base">Hors connexion</b>
        <span className="text-[13px] text-on-primary-muted">
          Ventes et recharges désactivées jusqu&apos;au retour du réseau.
          {lastLoadedAt ? ` Solde affiché au dernier chargement (${lastLoadedAt}).` : ""}
        </span>
      </div>
    </div>
  );
}
