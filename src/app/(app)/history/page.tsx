import { LiveRefresh } from "@/components/live-refresh";
import { Check, Download, TriangleAlert, X } from "lucide-react";
import Link from "next/link";
import { AppHeader } from "@/components/app-header";
import { Page } from "@/components/page";
import { TransactionRow } from "@/components/transaction-row";
import { UrlSearch } from "@/components/url-search";
import { UrlSelect } from "@/components/url-select";
import { formatCardNumber } from "@/components/wood-card";
import { dayKey, formatDate, formatRelativeDay, formatTime } from "@/lib/dates";
import { affectsBalance } from "@/lib/domain";
import {
  type HistoryFilters,
  historyQuery,
  PERIOD_LABELS,
  PERIODS,
  parseHistoryFilters,
  withCardNumber,
} from "@/lib/history";
import { formatCents } from "@/lib/money";
import { TONE_CLASSES, TRANSACTION_CATEGORIES, TRANSACTION_STYLES } from "@/lib/transaction-display";
import { transactionLabel } from "@/lib/transaction-label";
import { cn } from "@/lib/utils";
import { requireAdminPage } from "@/server/auth";
import { getCardHeader } from "@/server/queries/card-header";
import { listActivitiesBrief } from "@/server/queries/catalog";
import { type HistoryRow, listHistory, suspiciousSummary } from "@/server/queries/history";
import { memberShortName } from "@/lib/member";

export const metadata = { title: "Historique" };

function rowLabel(r: HistoryRow) {
  return withCardNumber(transactionLabel(r), r.cardNumber);
}
function rowMeta(r: HistoryRow) {
  return [formatTime(r.createdAt, true), r.activityName, r.username ? null : "automatique"].filter(Boolean).join(" · ");
}

/** Historique global (maquettes Historique / HistoriqueDesk) : filtres dans l'URL, pagination par curseur, export CSV. */
export default async function HistoryPage({ searchParams }: PageProps<"/history">) {
  await requireAdminPage();
  const sp = await searchParams;
  const f = parseHistoryFilters(sp, { period: typeof sp.card === "string" ? "all" : "today" });
  const [{ rows, nextCursor }, suspicious, activities, card] = await Promise.all([
    listHistory(f),
    suspiciousSummary(f),
    listActivitiesBrief(),
    f.card ? getCardHeader(f.card) : Promise.resolve(null),
  ]);
  const base: Partial<HistoryFilters> = { ...f, cursor: undefined };
  const groups = new Map<string, HistoryRow[]>();
  for (const r of rows) groups.set(dayKey(r.createdAt), [...(groups.get(dayKey(r.createdAt)) ?? []), r]);
  const suspiciousText = suspicious
    ? `Carte ${formatCardNumber(suspicious.cardNumber)} débitée deux fois${suspicious.sameAmount ? " du même montant" : ""}${suspicious.seconds ? ` en ${suspicious.seconds} seconde${suspicious.seconds > 1 ? "s" : ""}` : ""}.`
    : "";

  return (
    <Page size="wide" gap="gap-3 lg:gap-4">
      <LiveRefresh topics={["transactions"]} />
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <AppHeader
            title={
              <span className="lg:text-[26px] lg:font-extrabold">
                Historique<span className="hidden lg:inline"> des transactions</span>
              </span>
            }
            backHref="/"
            backLabel="Retour à la caisse"
          />
        </div>
        <a
          href={`/api/history/export${historyQuery(base)}`}
          className="hidden h-11 items-center gap-2 rounded-xl border-[1.5px] border-[#CDD2DB] bg-surface px-4 text-sm font-semibold md:flex"
        >
          <Download className="size-4" aria-hidden />
          Exporter CSV
        </a>
      </div>

      <section
        className="flex flex-col gap-3 lg:rounded-[18px] lg:border lg:border-border lg:bg-surface lg:p-4"
        aria-label="Filtres"
      >
        <div className="flex flex-col gap-2 lg:flex-row lg:flex-wrap lg:items-end">
          <UrlSearch
            key={f.q ?? ""}
            initial={f.q ?? ""}
            placeholder="Carte (#042), détenteur, produit…"
            className="lg:h-11 lg:flex-[2_1_240px] lg:rounded-xl"
          />
          <div className="grid grid-cols-2 gap-2 lg:flex lg:flex-[2_1_320px]">
            <UrlSelect
              name="period"
              label="Période"
              value={f.period}
              options={PERIODS.map((p) => ({ value: p, label: PERIOD_LABELS[p] }))}
              className="lg:flex-1"
            />
            <UrlSelect
              name="activity"
              label="Activité"
              value={f.activity ?? ""}
              options={[
                { value: "", label: "Toutes les activités" },
                ...activities.map((a) => ({ value: a.id, label: a.name })),
              ]}
              className="lg:flex-1"
            />
          </div>
        </div>
        <div className="flex items-center gap-2 overflow-x-auto pb-0.5 lg:flex-wrap lg:overflow-visible">
          <span className="hidden text-[13px] font-semibold text-muted-foreground lg:inline">Type</span>
          {[undefined, ...TRANSACTION_CATEGORIES].map((c) => {
            const on = f.type === c;
            return (
              <Link
                key={c ?? "all"}
                href={`/history${historyQuery(base, { type: c })}`}
                aria-current={on ? "true" : undefined}
                className={cn(
                  "flex h-10 shrink-0 items-center rounded-full border-[1.5px] px-3.5 text-sm font-semibold lg:h-9 lg:text-[13px]",
                  on ? "border-foreground bg-foreground text-white" : "border-[#CDD2DB] bg-surface",
                )}
              >
                {c ?? "Tout"}
              </Link>
            );
          })}
          <div className="ml-auto hidden lg:block">
            <SuspectToggle filters={base} checked={f.suspect} />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 lg:hidden">
          <SuspectToggle filters={base} checked={f.suspect} />
        </div>
        {card && (
          <div className="flex">
            <Link
              href={`/history${historyQuery(base, { card: undefined })}`}
              className="flex h-9 items-center gap-1.5 rounded-full bg-primary-soft px-3 text-sm font-semibold text-primary-strong"
              aria-label={`Retirer le filtre carte ${formatCardNumber(card.number)}`}
            >
              Carte {formatCardNumber(card.number)} · {card.holder}
              <X className="size-4" aria-hidden />
            </Link>
          </div>
        )}
      </section>

      {suspicious && (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-3 rounded-2xl border-[1.5px] border-[#F2A49C] bg-danger-soft p-3.5 text-sm text-[#7A1A12]"
          data-testid="suspicious-banner"
        >
          <TriangleAlert className="size-[22px] shrink-0 text-danger" aria-hidden />
          <span className="min-w-0 flex-1">
            <b>
              {suspicious.count} transaction{suspicious.count > 1 ? "s" : ""} suspecte{suspicious.count > 1 ? "s" : ""}
            </b>{" "}
            · {suspiciousText}
          </span>
          <Link href={`/cards/${suspicious.cardId}`} className="font-bold text-primary">
            Ouvrir la carte {formatCardNumber(suspicious.cardNumber)}
          </Link>
        </div>
      )}

      {rows.length === 0 ? (
        <p className="rounded-[18px] border border-border bg-surface p-6 text-center text-sm text-muted-foreground">
          Aucune transaction ne correspond à ces filtres.
        </p>
      ) : (
        <>
          {/* Mobile / tablette portrait : liste groupée par jour */}
          <div className="flex flex-col gap-3 lg:hidden" data-testid="history-list">
            {[...groups.entries()].map(([key, list]) => (
              <section key={key} className="flex flex-col gap-2">
                <h2 className="mt-1.5 text-[13px] font-bold tracking-[1px] text-muted-foreground uppercase">
                  {formatRelativeDay(list[0].createdAt, new Date(), false).replace(/^./, (c) => c.toUpperCase())} ·{" "}
                  {formatDate(list[0].createdAt).slice(0, 5)}
                </h2>
                <ul className="overflow-hidden rounded-[18px] border border-border bg-surface">
                  {list.map((r) => (
                    <TransactionRow
                      key={r.id}
                      type={r.type}
                      label={rowLabel(r)}
                      meta={rowMeta(r)}
                      amountCents={r.amountCents}
                      signed={affectsBalance(r.type) || r.amountCents >= 0}
                      suspicious={r.suspicious}
                    />
                  ))}
                </ul>
              </section>
            ))}
          </div>

          {/* PC : tableau */}
          <section className="hidden overflow-hidden rounded-[18px] border border-border bg-surface lg:block">
            <table className="w-full text-sm" data-testid="history-table">
              <thead>
                <tr className="border-b border-border bg-background text-left text-xs font-bold tracking-[.5px] text-muted-foreground uppercase">
                  <th className="px-4 py-3">Date</th>
                  <th className="px-3 py-3">Type</th>
                  <th className="px-3 py-3">Carte</th>
                  <th className="px-3 py-3">Détail</th>
                  <th className="px-3 py-3">Activité</th>
                  <th className="px-4 py-3 text-right">Montant</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const style = TRANSACTION_STYLES[r.type];
                  const tone = TONE_CLASSES[r.suspicious ? "danger" : style.tone];
                  return (
                    <tr
                      key={r.id}
                      data-suspicious={r.suspicious || undefined}
                      className={cn(
                        "border-b border-[#EEF0F4] last:border-b-0",
                        r.suspicious && "bg-[#FFF6F5] shadow-[inset_4px_0_0_var(--danger)]",
                      )}
                    >
                      <td className="px-4 py-3 whitespace-nowrap text-muted-foreground tabular-nums">
                        {formatDate(r.createdAt).slice(0, 5)} {formatTime(r.createdAt, true)}
                      </td>
                      <td className="px-3 py-3">
                        <span
                          className={cn("rounded-full px-2.5 py-1 text-xs font-bold whitespace-nowrap", tone.badge)}
                        >
                          {r.suspicious ? "Suspecte" : style.category}
                        </span>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <Link href={`/cards/${r.cardId}`} className="font-bold text-primary tabular-nums">
                          {formatCardNumber(r.cardNumber)}
                        </Link>{" "}
                        <span className="text-muted-foreground">{memberShortName(r) ?? ""}</span>
                      </td>
                      <td className="max-w-[340px] truncate px-3 py-3">
                        {transactionLabel(r)}
                        {r.username ? "" : <span className="text-muted-foreground"> · automatique</span>}
                      </td>
                      <td className="px-3 py-3 text-muted-foreground">{r.activityName ?? "—"}</td>
                      <td className={cn("px-4 py-3 text-right font-bold whitespace-nowrap tabular-nums", tone.text)}>
                        {affectsBalance(r.type) || r.amountCents >= 0
                          ? formatCents(r.amountCents, { signed: true })
                          : formatCents(Math.abs(r.amountCents))}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>
        </>
      )}

      <nav className="flex items-center justify-between gap-3 text-sm" aria-label="Pagination">
        <span className="text-muted-foreground">
          {rows.length} transaction{rows.length > 1 ? "s" : ""}
          {f.cursor ? " (page suivante)" : ""}
        </span>
        <div className="flex gap-2">
          {f.cursor && (
            <Link
              href={`/history${historyQuery(base)}`}
              className="flex h-11 items-center rounded-xl border-[1.5px] border-[#CDD2DB] bg-surface px-4 font-semibold"
            >
              Plus récentes
            </Link>
          )}
          {nextCursor && (
            <Link
              href={`/history${historyQuery(base, { cursor: nextCursor })}`}
              className="flex h-11 items-center rounded-xl border-[1.5px] border-[#CDD2DB] bg-surface px-4 font-semibold"
            >
              Suivant
            </Link>
          )}
        </div>
      </nav>
      <a
        href={`/api/history/export${historyQuery(base)}`}
        className="flex h-12 items-center justify-center gap-2 rounded-xl border-[1.5px] border-[#CDD2DB] bg-surface text-sm font-semibold md:hidden"
      >
        <Download className="size-4" aria-hidden />
        Exporter CSV
      </a>
    </Page>
  );
}

/** « Suspectes uniquement » : lien de filtre présenté comme une case (fonctionne sans JS, comme les chips de type). */
function SuspectToggle({ filters, checked }: { filters: Partial<HistoryFilters>; checked: boolean }) {
  return (
    <Link
      href={`/history${historyQuery(filters, { suspect: !checked })}`}
      role="checkbox"
      aria-checked={checked}
      className="flex min-h-11 items-center gap-2 text-sm font-semibold"
    >
      <span
        aria-hidden
        className={cn(
          "flex size-[18px] items-center justify-center rounded-[4px] border-2",
          checked ? "border-danger bg-danger text-white" : "border-[#9AA1AE] bg-surface",
        )}
      >
        {checked && <Check className="size-3" strokeWidth={4} />}
      </span>
      Suspectes uniquement
    </Link>
  );
}
