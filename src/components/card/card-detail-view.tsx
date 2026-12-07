import { AlertTriangle, Clock, Info, Phone } from "lucide-react";
import Link from "next/link";
import { AppHeader } from "@/components/app-header";
import { CardLinkPanel } from "@/components/card/card-link-panel";
import { SectionBadges } from "@/components/section-badge";
import { EngravedBadge, StatusBadge } from "@/components/status-badge";
import { TransactionRow } from "@/components/transaction-row";
import { formatCardNumber, WoodCard } from "@/components/wood-card";
import { formatDate, formatRelativeDay } from "@/lib/dates";
import { formatBelgianPhone } from "@/lib/member";
import { formatCents } from "@/lib/money";
import { transactionLabel, transactionMeta } from "@/lib/transaction-label";
import { formatUidForDisplay } from "@/lib/uid";
import { cn } from "@/lib/utils";
import type { CardDetail } from "@/server/queries/card-detail";
import { CardActions } from "./card-actions";
import { memberFullName, memberInitials } from "@/lib/member";

/** Fiche carte (maquettes Carte / CarteBientot / CarteExpiree / HorsConnexion ; TabletCaisse dès 1024 px). */
export function CardDetailView({
  card,
  previous,
  prices,
}: {
  card: CardDetail;
  /** Dernière attribution terminée (carte en stock / rendue). */
  previous?: {
    firstName: string | null;
    lastName: string | null;
    totem: string | null;
    endedAt: Date | null;
    endReason: string | null;
  } | null;
  prices?: { card: number; engraving: number };
}) {
  const soon = card.expiry?.soon ?? false;
  const badge = soon ? "expiring" : card.status;
  const member = card.member;
  const years = Math.round(card.expiryMonths / 12);
  const lastUse = formatRelativeDay(card.lastActivity);
  const inactiveLong = soon ? ` (il y a ${card.expiry!.monthsInactive} mois)` : "";

  return (
    <div
      className="mx-auto flex w-full max-w-[480px] flex-1 flex-col gap-3.5 px-5 pt-4 pb-7 md:max-w-[680px] md:px-8 lg:max-w-none lg:gap-4 lg:px-7 lg:pt-6"
      data-testid="card-detail"
      data-status={card.status}
    >
      <div className="lg:hidden">
        <AppHeader
          title="Fiche carte"
          backHref="/"
          right={
            <Link
              href="/scan"
              className="flex h-11 items-center rounded-[14px] bg-primary-soft px-3.5 text-sm font-semibold text-primary-strong"
            >
              Autre carte
            </Link>
          }
        />
      </div>
      {soon && card.expiry && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-2xl border-[1.5px] border-[#F0C878] bg-warning-soft p-3.5 text-[#6B4100]"
        >
          <Clock className="mt-0.5 size-[22px] shrink-0" aria-hidden />
          <div className="flex flex-col gap-1 text-sm">
            <b className="text-[15px]">
              Expire dans {card.expiry.monthsLeftRounded} mois ({formatDate(card.expiry.expiresAt)})
            </b>
            <span>
              Aucune transaction depuis {card.expiry.monthsInactive} mois. Sans activité, les{" "}
              {formatCents(card.balanceCents)} seront reversés à l&apos;unité.
            </span>
          </div>
        </div>
      )}
      {card.status === "blocked" && (
        <div
          role="alert"
          className="flex flex-col gap-2 rounded-2xl border border-[#F3B8B0] bg-danger-soft p-3.5 text-sm text-[#7A1A12]"
        >
          <b className="flex items-center gap-2 text-[15px]">
            <AlertTriangle className="size-[20px]" aria-hidden />
            Carte bloquée : aucune vente possible
          </b>
          {card.balanceCents > 0 && (
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              {card.member && (
                <Link href={`/cards/${card.id}/replace`} className="font-bold text-primary">
                  Nouvelle carte + transfert
                </Link>
              )}
              <Link href={`/transfer?from=${card.id}`} className="font-bold text-primary">
                Transférer le solde
              </Link>
            </div>
          )}
        </div>
      )}
      {card.status === "expired" && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-2xl border-[1.5px] border-[#CDD2DB] bg-muted p-3.5 text-[#3B4456]"
        >
          <AlertTriangle className="mt-0.5 size-[22px] shrink-0" aria-hidden />
          <div className="flex flex-col gap-1 text-sm">
            <b className="text-[15px]">Carte expirée{card.expiredAt ? ` le ${formatDate(card.expiredAt)}` : ""}</b>
            <span>
              {years} ans sans transaction.
              {card.expiredAmountCents > 0
                ? ` Le solde de ${formatCents(card.expiredAmountCents)} a été reversé à l'unité.`
                : ""}{" "}
              Aucune vente possible.
            </span>
          </div>
        </div>
      )}
      {(card.status === "returned" || card.status === "in_stock") && (
        <div
          role="note"
          className="flex items-start gap-3 rounded-2xl bg-primary-soft p-3.5 text-sm text-primary-strong"
        >
          <Info className="mt-0.5 size-[18px] shrink-0" aria-hidden />
          <span>
            {card.status === "in_stock"
              ? `Carte non gravée rendue : elle est retournée en stock et peut être revendue ${formatCents(prices?.card ?? 0)} (${formatCents((prices?.card ?? 0) + (prices?.engraving ?? 0))} avec gravure).`
              : "Carte gravée rendue : elle est archivée et ne peut plus être utilisée ni revendue."}
          </span>
        </div>
      )}

      {card.status !== "in_stock" && <CardLinkPanel cardId={card.id} written={Boolean(card.linkWrittenAt)} />}

      {/* Carte + solde */}
      <section className="flex flex-col gap-4 rounded-3xl border border-border bg-surface p-[18px] lg:flex-row lg:items-center lg:gap-[18px] lg:p-5">
        <div className="flex items-center gap-3.5 lg:flex-1 lg:gap-[18px]">
          <WoodCard
            number={card.number}
            text={card.engraved ? card.engravingText : null}
            size="sm"
            className="lg:h-[72px] lg:w-[110px]"
          />
          <div className="flex flex-1 flex-col gap-1 lg:gap-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-[38px] leading-none font-extrabold lg:text-4xl">
                {formatCardNumber(card.number)}
              </span>
              <span className="hidden lg:inline-flex">
                <StatusBadge status={badge} />
              </span>
            </div>
            {member && (
              <span className="hidden flex-wrap items-center gap-x-2 gap-y-1 text-[15px] font-semibold lg:flex">
                {memberFullName(member)}
                <SectionBadges sections={member.sections} variant="label" />
                {member.parentName ? <span>· parent : {member.parentName}</span> : null}
              </span>
            )}
            <span className="font-mono text-[11px] font-medium text-muted-foreground lg:text-xs">
              UID {formatUidForDisplay(card.uid)}
            </span>
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5 lg:hidden">
          <StatusBadge status={badge} />
          {card.engraved && <EngravedBadge text={card.engravingText} />}
        </div>
        <div className="flex flex-col items-center gap-0.5 py-1 lg:items-end lg:py-0">
          <span className="text-[13px] font-semibold tracking-[1px] text-muted-foreground uppercase">
            <span className="lg:hidden">Solde disponible</span>
            <span className="hidden lg:inline">Solde</span>
          </span>
          <span
            data-testid="card-balance"
            className={cn(
              "text-[60px] leading-[1.05] font-extrabold tabular-nums lg:text-[44px]",
              card.status === "active" ? "text-primary-strong" : "text-[#6B7280]",
            )}
          >
            {formatCents(card.balanceCents)}
          </span>
          <span className="text-[13px] text-muted-foreground">
            Dernière utilisation :{" "}
            <b className={soon ? "text-warning" : "text-foreground"}>
              {lastUse}
              {inactiveLong}
            </b>
          </span>
        </div>
      </section>

      {card.status === "active" && <CardActions cardId={card.id} />}
      {(card.status === "in_stock" || card.status === "returned") && (
        <section
          className="flex flex-col rounded-[20px] border border-border bg-surface px-4 py-1"
          data-testid="previous-holder"
        >
          <div className="flex justify-between gap-3 border-b border-[#EEF0F4] py-3 text-[15px]">
            <span className="text-muted-foreground">Détenteur</span>
            <span className="font-semibold">Aucun</span>
          </div>
          {previous && (
            <>
              <div className="flex justify-between gap-3 border-b border-[#EEF0F4] py-3 text-[15px]">
                <span className="text-muted-foreground">Rendue le</span>
                <span className="font-semibold">{previous.endedAt ? formatDate(previous.endedAt) : "—"}</span>
              </div>
              <div className="flex justify-between gap-3 py-3 text-[15px]">
                <span className="text-muted-foreground">Ancien détenteur</span>
                <span className="text-right font-semibold">
                  {memberFullName(previous)}
                  {previous.endReason === "left"
                    ? " · départ"
                    : previous.endReason === "returned"
                      ? " · carte rendue"
                      : ""}
                </span>
              </div>
            </>
          )}
        </section>
      )}
      {card.status === "in_stock" && (
        <div className="flex flex-col gap-2.5 lg:flex-row">
          <Link
            href={`/cards/new?reassign=${card.id}`}
            className="flex h-[58px] flex-1 items-center justify-center rounded-xl bg-primary text-[17px] font-bold text-white"
          >
            Revendre cette carte
          </Link>
          <Link
            href={`/history?card=${card.id}`}
            className="flex h-[52px] flex-1 items-center justify-center rounded-2xl border border-border bg-surface text-[15px] font-semibold lg:h-[58px]"
          >
            Voir l&apos;historique de la carte
          </Link>
        </div>
      )}

      {/* Détenteur */}
      {member && (
        <section className="flex flex-col rounded-[20px] border border-border bg-surface px-4 py-1 lg:hidden">
          <div className="flex items-center gap-3 border-b border-[#EEF0F4] py-3">
            <span
              className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-[15px] font-bold text-white"
              aria-hidden
            >
              {memberInitials(member)}
            </span>
            <div className="flex flex-1 flex-col gap-0.5">
              <span className="truncate text-base font-bold">
                {[member.firstName, member.lastName].filter(Boolean).join(" ") || `« ${member.totem} »`}
              </span>
              {member.totem && member.firstName ? (
                <span className="text-[13px] text-muted-foreground">Totem « {member.totem} »</span>
              ) : !member.sections.length ? (
                <span className="text-[13px] text-muted-foreground">—</span>
              ) : null}
              <SectionBadges sections={member.sections} variant="label" size="xs" className="mt-0.5" />
            </div>
            <Link href={`/cards/${card.id}/member`} className="py-2.5 text-sm font-semibold text-primary">
              Modifier
            </Link>
          </div>
          {(member.parentName || member.parentPhone) && (
            <div className="flex items-center gap-3 py-3">
              <div className="flex flex-1 flex-col gap-0.5">
                <span className="text-xs font-semibold text-muted-foreground">Contact parent</span>
                {member.parentName && <span className="text-[15px] font-semibold">{member.parentName}</span>}
                {member.parentPhone && (
                  <span className="text-[13px] text-muted-foreground">{formatBelgianPhone(member.parentPhone)}</span>
                )}
              </div>
              {member.parentPhone && (
                <a
                  href={`tel:${member.parentPhone}`}
                  aria-label={`Appeler ${member.parentName ?? "le parent"}`}
                  className="flex size-11 items-center justify-center rounded-md bg-primary-soft text-primary-strong"
                >
                  <Phone className="size-5" aria-hidden />
                </a>
              )}
            </div>
          )}
        </section>
      )}

      {/* Dernières transactions */}
      <section className="flex flex-col gap-2 lg:gap-0 lg:overflow-hidden lg:rounded-[20px] lg:border lg:border-border lg:bg-surface">
        <div className="flex items-baseline justify-between lg:items-center lg:border-b lg:border-[#EEF0F4] lg:px-[18px] lg:py-3.5">
          <h2 className="text-lg font-bold lg:text-base">Dernières transactions</h2>
          <Link href={`/history?card=${card.id}`} className="py-2 text-sm font-semibold text-primary">
            Tout voir
          </Link>
        </div>
        {card.recent.length === 0 ? (
          <p className="rounded-[20px] border border-border bg-surface p-5 text-center text-sm text-muted-foreground lg:rounded-none lg:border-0">
            Aucune transaction.
          </p>
        ) : (
          <ul
            className="overflow-hidden rounded-[20px] border border-border bg-surface lg:rounded-none lg:border-0"
            data-testid="recent-transactions"
          >
            {card.recent.map((t) => (
              <TransactionRow
                key={t.id}
                type={t.type}
                label={transactionLabel(t)}
                meta={transactionMeta(t)}
                amountCents={t.amountCents}
                suspicious={t.suspicious}
              />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
