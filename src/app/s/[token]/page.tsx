import type { Metadata } from "next";
import { BrandStripe, UnitLogo } from "@/components/brand";
import { StatusBadge } from "@/components/status-badge";
import { formatCardNumber } from "@/components/wood-card";
import { formatDate } from "@/lib/dates";
import { formatCents } from "@/lib/money";
import { PUBLIC_STATUS_NOTES, publicOperationLabel } from "@/lib/public-card";
import { cn } from "@/lib/utils";
import { getAdminSessionOrNull } from "@/server/auth";
import { getCurrentActivity } from "@/server/current-activity";
import { getCardRefByPublicToken, getPublicCardView } from "@/server/queries/public-card";
import { StaffActions } from "./staff-actions";

export const metadata: Metadata = { title: "Solde de la carte" };

const dateTime = new Intl.DateTimeFormat("fr-BE", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Brussels",
});

/** Page publique du solde (lien inscrit sur la carte NFC) : sans compte, sans nom ni contact. Animateur connecté : « Vendre » (plan 24). */
export default async function PublicCardPage({ params }: PageProps<"/s/[token]">) {
  const { token } = await params;
  const [card, session] = await Promise.all([getPublicCardView(token), getAdminSessionOrNull()]);
  // Animateur connecté (plan 24) : l'id interne n'est résolu — et envoyé — que dans ce cas.
  const staff =
    card && session
      ? await Promise.all([getCardRefByPublicToken(token), getCurrentActivity()]).then(([ref, activity]) =>
          ref ? { ref, activity: activity ? { name: activity.name } : null } : null,
        )
      : null;
  return (
    <main className="mx-auto flex w-full max-w-[480px] flex-1 flex-col md:max-w-[640px]" data-testid="public-card">
      <BrandStripe />
      <header className="flex items-center gap-3 px-5 pt-5">
        <UnitLogo size={48} />
        <div className="flex flex-col">
          <span className="text-[17px] font-bold">Les Scouts de Châtelineau</span>
          <span className="text-[13px] text-muted-foreground">Carte de l&apos;unité TE018</span>
        </div>
      </header>
      {card ? (
        <div className="flex flex-col gap-4 px-5 pt-5 pb-10">
          <section className="flex flex-col gap-3 rounded-3xl border border-border bg-surface p-5">
            <div className="flex items-center justify-between gap-3">
              <span className="text-[28px] leading-none font-extrabold tabular-nums">
                {formatCardNumber(card.number)}
              </span>
              <StatusBadge status={card.status} />
            </div>
            <div className="flex flex-col">
              <span className="text-sm text-muted-foreground">Solde</span>
              <span className="text-5xl font-extrabold tabular-nums" data-testid="public-balance">
                {formatCents(card.balanceCents)}
              </span>
            </div>
            {card.expiresAt && (
              <p className="text-sm text-muted-foreground">
                Valable jusqu&apos;au {formatDate(card.expiresAt)} (prolongée à chaque utilisation).
              </p>
            )}
            {PUBLIC_STATUS_NOTES[card.status] && (
              <p className="rounded-xl bg-muted p-3 text-sm">{PUBLIC_STATUS_NOTES[card.status]}</p>
            )}
          </section>
          {staff && <StaffActions card={staff.ref} activity={staff.activity} />}
          <section className="flex flex-col gap-2" aria-labelledby="ops-title">
            <h2 id="ops-title" className="text-[13px] font-bold tracking-[1px] text-muted-foreground uppercase">
              Dernières opérations
            </h2>
            {card.operations.length === 0 ? (
              <p className="text-sm text-muted-foreground">Aucune opération pour l&apos;instant.</p>
            ) : (
              <ul className="flex flex-col rounded-[20px] border border-border bg-surface px-4">
                {card.operations.map((op) => (
                  <li
                    key={op.id}
                    className="flex items-center justify-between gap-3 border-b border-[#EEF0F4] py-3 last:border-b-0"
                  >
                    <div className="flex min-w-0 flex-col">
                      <span className="truncate text-[15px] font-semibold">{publicOperationLabel(op)}</span>
                      <span className="text-[13px] text-muted-foreground">{dateTime.format(op.createdAt)}</span>
                    </div>
                    <span
                      className={cn(
                        "shrink-0 text-[15px] font-bold tabular-nums",
                        op.amountCents > 0 ? "text-success" : "text-foreground",
                      )}
                    >
                      {op.amountCents > 0 ? "+" : "−"}
                      {formatCents(Math.abs(op.amountCents))}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <p className="text-[13px] leading-normal text-muted-foreground">
            Pour recharger la carte, adressez-vous à un animateur lors d&apos;une activité.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-2 px-5 pt-8" data-testid="public-card-not-found">
          <h1 className="text-xl font-bold">Carte introuvable</h1>
          <p className="text-sm text-muted-foreground">
            Ce lien ne correspond à aucune carte en circulation. Si la carte vous appartient, adressez-vous à un
            animateur de l&apos;unité.
          </p>
        </div>
      )}
    </main>
  );
}
