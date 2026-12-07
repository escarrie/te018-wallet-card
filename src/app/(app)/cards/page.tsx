import { LiveRefresh } from "@/components/live-refresh";
import { CreditCard, Plus } from "lucide-react";
import Link from "next/link";
import { AppHeader } from "@/components/app-header";
import { ScreenLayout } from "@/components/context-panel";
import { Page } from "@/components/page";
import { SectionBadges } from "@/components/section-badge";
import { EmptyState } from "@/components/states";
import { UrlSearch } from "@/components/url-search";
import { formatCardNumber } from "@/components/wood-card";
import {
  CARD_FILTER_LABELS,
  CARD_FILTERS,
  type CardListItem,
  cardHolderLabel,
  cardListQuery,
  cardMetaLabel,
  type ListStatus,
  listStatus,
  parseCardListParams,
  showsBalance,
} from "@/lib/card-list";
import { cardHref } from "@/lib/card-routes";
import { formatCents } from "@/lib/money";
import { cn } from "@/lib/utils";
import { requireAdminPage } from "@/server/auth";
import { CARD_LIST_LIMIT, listCards } from "@/server/queries/card-list";

export const metadata = { title: "Cartes" };

const BADGES: Record<ListStatus, { label: string; className: string }> = {
  active: { label: "Active", className: "bg-success-soft text-success" },
  expiring: { label: "Expire bientôt", className: "bg-warning-soft text-warning" },
  blocked: { label: "Bloquée", className: "bg-danger-soft text-danger" },
  in_stock: { label: "En stock", className: "bg-muted text-[#3B4456]" },
  returned: { label: "Rendue", className: "bg-muted text-[#3B4456]" },
  expired: { label: "Expirée", className: "bg-muted text-label" },
};

function plural(n: number, word: string) {
  return `${n} ${word}${n > 1 ? "s" : ""}`;
}

function CardRow({ card, now }: { card: CardListItem; now: Date }) {
  const status = listStatus(card);
  const badge = BADGES[status];
  const withBalance = showsBalance(card.status);
  const dimmed = !withBalance && status !== "blocked";
  return (
    <li>
      <Link
        href={cardHref(card)}
        data-testid="card-row"
        data-number={card.number}
        className="flex items-center gap-3 rounded-2xl border border-border bg-surface p-3 hover:border-primary"
      >
        <span
          aria-hidden
          className={cn(
            "flex h-10 w-[58px] shrink-0 items-center justify-center rounded-[9px] border-2 border-wood-border bg-wood text-sm font-extrabold text-wood-ink",
            dimmed && "opacity-60",
          )}
        >
          {formatCardNumber(card.number)}
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-[3px]">
          <span className="truncate text-[15px] font-bold">
            <span className="sr-only">Carte {formatCardNumber(card.number)} · </span>
            {cardHolderLabel(card)}
          </span>
          <span className="flex flex-wrap items-center gap-1.5">
            <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-bold", badge.className)}>{badge.label}</span>
            <SectionBadges sections={card.sections} size="xs" />
            <span className="text-xs text-muted-foreground">{cardMetaLabel(card, now, { withSections: false })}</span>
          </span>
        </div>
        <span
          className={cn(
            "text-[17px] font-extrabold tabular-nums",
            !withBalance || card.balanceCents === 0
              ? "text-label"
              : status === "expiring"
                ? "text-warning"
                : "text-primary-strong",
          )}
        >
          {withBalance ? formatCents(card.balanceCents) : "—"}
        </span>
      </Link>
    </li>
  );
}

/** Liste des cartes (maquettes Cartes / TabCartes) : recherche, filtres par statut (dans l'URL), accès aux fiches. */
export default async function CardsPage({ searchParams }: PageProps<"/cards">) {
  await requireAdminPage();
  const params = parseCardListParams(await searchParams);
  const now = new Date();
  const { items, truncated, counts, circulationCents } = await listCards(params, now);
  const summary = `${plural(counts.all, "carte")} · ${formatCents(circulationCents)} en circulation`;

  return (
    <ScreenLayout
      context={{
        kicker: "Cartes",
        title: "Toutes les cartes",
        subtitle: "Filtrez par statut et ouvrez une fiche pour agir.",
        note:
          counts.expiring > 0
            ? `${plural(counts.expiring, "carte")} proche${counts.expiring > 1 ? "s" : ""} de l'expiration.`
            : undefined,
        tone: "warn",
      }}
    >
      <Page size="wide" gap="gap-3 lg:gap-4">
        <LiveRefresh />
        <AppHeader
          title="Cartes"
          subtitle={summary}
          backHref="/"
          backLabel="Retour à la caisse"
          right={
            <Link
              href="/cards/new"
              className="flex h-11 items-center gap-1.5 rounded-[14px] bg-primary px-3.5 text-sm font-bold text-white"
            >
              <Plus className="size-4" strokeWidth={2.6} aria-hidden />
              Vendre
            </Link>
          }
        />

        <UrlSearch key={params.q} initial={params.q} placeholder="Numéro, prénom, totem, parent…" />

        <nav
          aria-label="Filtrer par statut"
          className="-mx-5 flex [scrollbar-width:none] gap-2 overflow-x-auto px-5 py-0.5 md:mx-0 md:flex-wrap md:overflow-visible md:px-0 [&::-webkit-scrollbar]:hidden"
        >
          {CARD_FILTERS.map((f) => {
            const active = params.filter === f;
            return (
              <Link
                key={f}
                href={`/cards${cardListQuery({ ...params, filter: f })}`}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-10 flex-none items-center gap-1.5 rounded-full border-[1.5px] px-3 text-sm font-semibold",
                  active ? "border-foreground bg-foreground text-white" : "border-[#CDD2DB] bg-surface",
                )}
              >
                {CARD_FILTER_LABELS[f]}
                <span className="text-xs tabular-nums opacity-75">{counts[f]}</span>
              </Link>
            );
          })}
        </nav>

        {items.length === 0 ? (
          <EmptyState
            icon={<CreditCard className="size-12" aria-hidden />}
            title="Aucune carte"
            description={
              params.q || params.filter !== "all"
                ? "Aucune carte ne correspond à cette recherche."
                : "Aucune carte n'a encore été vendue."
            }
          />
        ) : (
          <ul
            className="grid grid-cols-1 gap-2 md:grid-cols-[repeat(auto-fill,minmax(min(100%,400px),1fr))] lg:gap-3"
            aria-label="Cartes"
          >
            {items.map((c) => (
              <CardRow key={c.id} card={c} now={now} />
            ))}
          </ul>
        )}
        {truncated && (
          <p className="text-center text-sm text-muted-foreground">
            Seules les {CARD_LIST_LIMIT} premières cartes sont affichées : affinez la recherche.
          </p>
        )}
      </Page>
    </ScreenLayout>
  );
}
