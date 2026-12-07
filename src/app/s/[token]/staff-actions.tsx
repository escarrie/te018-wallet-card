import { ShoppingBasket } from "lucide-react";
import Link from "next/link";
import { cardHref, scanHref } from "@/lib/card-routes";
import type { CardStatus } from "@/lib/domain";

/**
 * Actions réservées à un animateur connecté sur la page publique (plan 24) : vendre avec l'activité
 * de l'appareil, ou ouvrir la fiche. Jamais rendu pour un visiteur anonyme.
 */
export function StaffActions({
  card,
  activity,
}: {
  card: { id: string; status: CardStatus };
  activity: { name: string } | null;
}) {
  const canSell = card.status === "active";
  return (
    <section
      aria-label="Actions animateur"
      data-testid="staff-actions"
      className="flex flex-col gap-3 rounded-3xl border-[1.5px] border-primary bg-primary-soft p-4"
    >
      {canSell && (
        <>
          <Link
            href={scanHref(card)}
            className="flex h-[52px] items-center justify-center gap-2 rounded-md bg-primary text-base font-bold text-white hover:bg-primary-strong"
          >
            <ShoppingBasket className="size-5" aria-hidden />
            Vendre
          </Link>
          <p className="flex items-center justify-between gap-2 text-sm text-primary-strong">
            <span className="min-w-0 truncate" data-testid="staff-activity">
              {activity ? (
                <>
                  Activité : <span className="font-bold">{activity.name}</span>
                </>
              ) : (
                <>Sans activité · tout le catalogue</>
              )}
            </span>
            <Link href="/activities" className="shrink-0 font-semibold underline underline-offset-2">
              Changer
            </Link>
          </p>
        </>
      )}
      <Link
        href={cardHref(card)}
        className="flex h-11 items-center justify-center rounded-md border border-border bg-surface text-[15px] font-semibold text-foreground hover:bg-muted"
      >
        Voir la fiche
      </Link>
    </section>
  );
}
