import { LiveRefresh } from "@/components/live-refresh";
import { Download, Phone } from "lucide-react";
import Link from "next/link";
import { AppHeader } from "@/components/app-header";
import { HourColumns, RankedBars, SegmentedBar } from "@/components/dashboard/charts";
import { SectionEarnings } from "@/components/dashboard/section-earnings";
import { VerifyBalances } from "@/components/dashboard/verify-balances";
import { Page } from "@/components/page";
import { UrlSelect } from "@/components/url-select";
import { formatCardNumber } from "@/components/wood-card";
import type { CategoryColor } from "@/lib/catalog";
import { CATEGORY_MARK, hourRange, STATUS_MARK, STATUS_ORDER, STATUS_PLURAL } from "@/lib/dashboard";
import { formatDate } from "@/lib/dates";
import { historyQuery, PERIOD_LABELS, PERIODS, parseHistoryFilters } from "@/lib/history";
import { formatBelgianPhone } from "@/lib/member";
import { formatCents } from "@/lib/money";
import { cn } from "@/lib/utils";
import { requireAdminPage } from "@/server/auth";
import { listActivitiesBrief } from "@/server/queries/catalog";
import { getDashboard } from "@/server/queries/dashboard";
import { lowStockProducts } from "@/server/queries/stock";
import { getSettings } from "@/server/services/settings";
import { memberFullName, memberShortName } from "@/lib/member";

export const metadata = { title: "Tableau de bord" };

const tile = "flex min-w-0 flex-col gap-1 rounded-[18px] border border-border bg-surface p-4";
const kicker = "text-[13px] font-semibold text-muted-foreground";
const big = "text-[26px] leading-tight font-extrabold tabular-nums";
const sub = "text-[13px] text-muted-foreground";

/** Tableau de bord (maquettes Dashboard / DashboardDesk). */
export default async function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  await requireAdminPage();
  const f = parseHistoryFilters(await searchParams, { period: "season" });
  const [d, activities, settings] = await Promise.all([
    getDashboard({ period: f.period, activityId: f.activity }),
    listActivitiesBrief(),
    getSettings(),
  ]);
  // Plan 25 : produits suivis au seuil d'alerte ou en dessous.
  const lowStock = await lowStockProducts(settings.low_stock_threshold);
  const pct = d.products.itemsRevenueCents
    ? Math.round((d.products.marginCents / d.products.itemsRevenueCents) * 100)
    : 0;
  const hours = hourRange(d.hours);
  const salesToday = d.hours.reduce((s, h) => s + h.sales, 0);
  const salesTodayCents = d.hours.reduce((s, h) => s + h.totalCents, 0);
  const exportHref = `/api/history/export${historyQuery({ period: f.period, activity: f.activity })}`;

  return (
    <Page size="wide" gap="gap-4">
      <LiveRefresh />
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
        <div className="lg:flex-1">
          <AppHeader
            title="Tableau de bord"
            subtitle={`${PERIOD_LABELS[f.period]} · ${f.activity ? (activities.find((a) => a.id === f.activity)?.name ?? "Activité") : "toutes les activités"}`}
            backHref="/"
            backLabel="Retour à la caisse"
          />
        </div>
        <div className="grid grid-cols-2 gap-2 lg:flex lg:items-end">
          <UrlSelect
            name="activity"
            label="Activité"
            value={f.activity ?? ""}
            options={[
              { value: "", label: "Toutes les activités" },
              ...activities.map((a) => ({ value: a.id, label: a.name })),
            ]}
            className="lg:w-52"
          />
          <UrlSelect
            name="period"
            label="Période"
            value={f.period}
            options={PERIODS.map((p) => ({ value: p, label: PERIOD_LABELS[p] }))}
            className="lg:w-44"
          />
          <a
            href={exportHref}
            className="col-span-2 flex h-11 items-center justify-center gap-2 rounded-xl border-[1.5px] border-[#CDD2DB] bg-surface px-4 text-sm font-semibold"
          >
            <Download className="size-4" aria-hidden />
            Exporter CSV
          </a>
        </div>
      </div>

      {d.suspicious > 0 && (
        <Link
          href={`/history${historyQuery({ period: f.period, activity: f.activity, suspect: true })}`}
          role="alert"
          className="flex items-center justify-between gap-3 rounded-2xl border-[1.5px] border-[#F2A49C] bg-danger-soft p-3.5 text-sm text-[#7A1A12]"
        >
          <b>
            {d.suspicious} transaction{d.suspicious > 1 ? "s" : ""} suspecte{d.suspicious > 1 ? "s" : ""}
          </b>
          <span className="font-bold text-primary">Voir dans l&apos;historique</span>
        </Link>
      )}

      {lowStock.length > 0 && (
        <Link
          href="/products?stock=low"
          data-testid="low-stock"
          className="flex items-center justify-between gap-3 rounded-2xl border-[1.5px] border-[#F5C27A] bg-[#FFF6E8] p-3.5 text-sm text-[#6B3A00]"
        >
          <span className="min-w-0">
            <b>
              {lowStock.length} produit{lowStock.length > 1 ? "s" : ""} en stock bas
            </b>
            <span className="block truncate">
              {lowStock.map((p) => `${p.name} (${p.stockQuantity === 0 ? "épuisé" : p.stockQuantity})`).join(" · ")}
            </span>
          </span>
          <span className="shrink-0 font-bold text-primary">Voir les produits</span>
        </Link>
      )}

      {/* Indicateurs principaux */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5" data-testid="kpis">
        <section className="col-span-2 flex flex-col gap-1 overflow-hidden rounded-[22px] bg-primary-strong p-5 text-white lg:col-span-1">
          <span className="text-[13px] font-semibold text-on-primary-muted">Argent en circulation sur les cartes</span>
          <span className="text-[34px] leading-tight font-extrabold tabular-nums" data-testid="kpi-circulation">
            {formatCents(d.circulation.totalCents)}
          </span>
          <span className="text-[13px] text-on-primary-muted">
            Soldes des {d.circulation.cards} carte{d.circulation.cards > 1 ? "s" : ""} active
            {d.circulation.cards > 1 ? "s" : ""}
          </span>
        </section>
        <section className={tile}>
          <span className={kicker}>Cartes vendues</span>
          <span className={big} data-testid="kpi-cards-sold">
            {d.cardsSold.count}
          </span>
          <span className={sub}>{d.cardsSold.engraved} gravée(s)</span>
        </section>
        <section className={tile}>
          <span className={kicker}>Revenus cartes</span>
          <span className={big}>{formatCents(d.cardRevenue.totalCents)}</span>
          <span className={sub}>
            {formatCents(d.cardRevenue.cardsCents)} cartes + {formatCents(d.cardRevenue.engravingCents)} gravures
          </span>
          <span className={sub} data-testid="kpi-card-margin">
            Marge {formatCents(d.cardRevenue.marginCents)} · coût {formatCents(d.cardRevenue.costCents)}
          </span>
        </section>
        <section className={tile}>
          <span className={kicker}>CA produits</span>
          <span className={big} data-testid="kpi-revenue">
            {formatCents(d.products.revenueCents)}
          </span>
          <span className={sub}>{d.products.sales} vente(s)</span>
        </section>
        <section className={tile}>
          <span className={kicker}>Marge produits</span>
          <span className={big} data-testid="kpi-margin">
            {formatCents(d.products.marginCents)}
          </span>
          <span className={sub}>{pct} % du CA</span>
        </section>
      </div>

      <div className="grid gap-3 lg:grid-cols-[1fr_1fr_2fr]">
        <section className={tile}>
          <span className={kicker}>Reversé à l&apos;unité</span>
          <span className={cn(big, "text-unit")}>{formatCents(d.toUnit.totalCents)}</span>
          <span className={sub}>
            {formatCents(d.toUnit.departuresCents)} départs · {formatCents(d.toUnit.expiryCents)} péremptions
            {d.toUnit.expiredCards ? ` (${d.toUnit.expiredCards} cartes)` : ""}
          </span>
        </section>
        <section className={tile}>
          <span className={kicker}>Argent dormant</span>
          <span className={big} data-testid="kpi-dormant">
            {formatCents(d.dormant.totalCents)}
          </span>
          <span className={sub}>
            {d.dormant.cards} carte(s) sans transaction depuis plus de {d.dormant.months} mois
          </span>
        </section>
        <section className={cn(tile, "gap-2")} data-testid="expiring">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-base font-bold">Expirent dans les {d.expiring.months} mois</h2>
            <span className={sub}>
              {d.expiring.count} carte(s) · {formatCents(d.expiring.totalCents)}
            </span>
          </div>
          {d.expiring.cards.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucune carte n&apos;arrive à échéance.</p>
          ) : (
            <ul className="flex flex-col">
              {d.expiring.cards.map((c) => {
                const contact = c.parentPhone ? formatBelgianPhone(c.parentPhone) : c.parentEmail;
                return (
                  <li key={c.id} className="flex items-center gap-3 border-b border-[#EEF0F4] py-2.5 last:border-b-0">
                    <Link href={`/cards/${c.id}`} className="w-12 shrink-0 font-extrabold text-primary tabular-nums">
                      {formatCardNumber(c.number)}
                    </Link>
                    <div className="flex min-w-0 flex-1 flex-col lg:flex-row lg:items-center lg:gap-3">
                      <span className="truncate text-sm font-semibold lg:w-36">{memberFullName(c) ?? "—"}</span>
                      <span className="hidden truncate text-[13px] text-muted-foreground lg:block lg:flex-1">
                        {[c.parentName, contact].filter(Boolean).join(" · ")}
                      </span>
                      <span className="text-[13px] text-muted-foreground tabular-nums">
                        Échéance {formatDate(c.expiresAt)}
                      </span>
                    </div>
                    <span className="text-sm font-bold tabular-nums">{formatCents(c.balanceCents)}</span>
                    {c.parentPhone && (
                      <a
                        href={`tel:${c.parentPhone}`}
                        aria-label={`Appeler le parent de ${memberShortName(c) ?? "ce jeune"}`}
                        className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary-strong"
                      >
                        <Phone className="size-[18px]" aria-hidden />
                      </a>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <SectionEarnings products={d.sections.products} unitExtras={d.sections.unitExtras} />

      <div className="grid gap-3 lg:grid-cols-2">
        <section className={cn(tile, "gap-3 lg:order-2")}>
          <h2 className="text-base font-bold">État des cartes</h2>
          <SegmentedBar
            label="État des cartes"
            testId="card-statuses"
            items={STATUS_ORDER.map((st) => ({
              name: STATUS_PLURAL[st],
              value: d.statuses[st],
              color: STATUS_MARK[st],
              display: String(d.statuses[st]),
            }))}
          />
        </section>
        <section className={cn(tile, "hidden gap-3 lg:order-1 lg:flex")}>
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-base font-bold">Ventes d&apos;aujourd&apos;hui par heure</h2>
            <span className={sub}>
              {salesToday} vente(s) · {formatCents(salesTodayCents)}
            </span>
          </div>
          <HourColumns hours={hours} data={d.hours} />
        </section>
        <section className={cn(tile, "gap-3 lg:order-3")}>
          <h2 className="text-base font-bold">Top des produits vendus</h2>
          <RankedBars
            items={d.top.map((t) => ({
              name: t.name,
              value: t.qty,
              detail: `${t.qty} · ${formatCents(t.revenueCents)}`,
            }))}
          />
        </section>
        <section className={cn(tile, "gap-3 lg:order-4")}>
          <h2 className="text-base font-bold">Ventes par catégorie</h2>
          {d.byCategory.length ? (
            <SegmentedBar
              label="Ventes par catégorie"
              testId="by-category"
              items={d.byCategory.map((c) => ({
                name: c.name,
                value: c.revenueCents,
                color: CATEGORY_MARK[(c.color ?? "slate") as CategoryColor] ?? CATEGORY_MARK.slate,
                display: formatCents(c.revenueCents),
              }))}
            />
          ) : (
            <p className="text-sm text-muted-foreground">Aucune vente sur la période.</p>
          )}
        </section>
      </div>

      <VerifyBalances />
    </Page>
  );
}
