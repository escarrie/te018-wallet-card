"use client";

import { LayoutGrid, List, Plus, Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useOptimistic, useState, useTransition } from "react";
import { toast } from "sonner";
import { AppHeader } from "@/components/app-header";
import { ProductThumb } from "@/components/product-thumb";
import { StockPill } from "@/components/stock-pill";
import { SectionBadges, sectionStyle } from "@/components/section-badge";
import { EmptyState } from "@/components/states";
import { ToggleSwitch } from "@/components/toggle-switch";
import { DESKTOP_QUERY, useMediaQuery } from "@/hooks/use-media-query";
import { useStoredChoice } from "@/hooks/use-stored-choice";
import { SECTION_LABELS } from "@/lib/domain";
import { formatCents } from "@/lib/money";
import {
  matchesSectionFilter,
  PRODUCT_SECTION_FILTERS,
  type ProductSectionFilter,
  productSectionFilterLabel,
} from "@/lib/sections";
import { marginLabel } from "@/lib/product-display";
import { stockLevel } from "@/lib/stock";
import { cn } from "@/lib/utils";
import { toggleProductAction } from "./actions";
import { ProductForm, type ProductFormData } from "./product-form";

export interface ProductItem extends ProductFormData {
  id: string;
  priceCents: number;
  categoryName: string;
  activityNames: string[];
}

const VIEWS = ["cards", "list"] as const;
type View = (typeof VIEWS)[number];

type Filter = { kind: "all" } | { kind: "inactive" } | { kind: "lowStock" } | { kind: "category"; id: string };

/** Écran Produits : liste filtrable (catégorie, inactifs, recherche) ; panneau d'édition sur PC (maquette ProduitsDesk). */
export function ProductsManager({
  products,
  categories,
  activities,
  lowStockThreshold,
  initialLowStock = false,
  developerMode = false,
}: {
  products: ProductItem[];
  categories: { id: string; name: string; color: string | null }[];
  activities: { id: string; name: string }[];
  lowStockThreshold: number;
  /** Ouvre la liste filtrée sur « Stock bas » (lien du tableau de bord, `?stock=low`). */
  initialLowStock?: boolean;
  developerMode?: boolean;
}) {
  const router = useRouter();
  const isDesktop = useMediaQuery(DESKTOP_QUERY);
  const [filter, setFilter] = useState<Filter>(initialLowStock ? { kind: "lowStock" } : { kind: "all" });
  const [sectionFilter, setSectionFilter] = useState<ProductSectionFilter>("all");
  const [query, setQuery] = useState("");
  const [view, setView] = useStoredChoice<View>("products-view", VIEWS, "cards");
  const [selectedId, setSelectedId] = useState<string | "new" | null>(null);
  const [, start] = useTransition();
  const [optimistic, setOptimistic] = useOptimistic(products, (list, { id, active }: { id: string; active: boolean }) =>
    list.map((p) => (p.id === id ? { ...p, active } : p)),
  );

  const q = query.trim().toLocaleLowerCase("fr-BE");
  const visible = optimistic.filter((p) => {
    if (filter.kind === "inactive" && p.active) return false;
    if (filter.kind === "lowStock" && !["low", "out"].includes(stockLevel(p.stockQuantity, lowStockThreshold)))
      return false;
    if (filter.kind === "category" && p.categoryId !== filter.id) return false;
    if (!matchesSectionFilter(p.sections, sectionFilter)) return false;
    return !q || p.name.toLocaleLowerCase("fr-BE").includes(q);
  });
  const activeCount = optimistic.filter((p) => p.active).length;

  function toggle(p: ProductItem, active: boolean) {
    start(async () => {
      setOptimistic({ id: p.id, active });
      const res = await toggleProductAction(p.id, active);
      if (!res.ok) toast.error(res.error);
      else toast.success(active ? `${p.name} : disponible à la vente` : `${p.name} : masqué de la vente`);
      router.refresh();
    });
  }

  const chips: { key: string; label: string; on: boolean; pick: () => void }[] = [
    { key: "all", label: "Tous", on: filter.kind === "all", pick: () => setFilter({ kind: "all" }) },
    ...categories.map((c) => ({
      key: c.id,
      label: c.name,
      on: filter.kind === "category" && filter.id === c.id,
      pick: () => setFilter({ kind: "category", id: c.id }),
    })),
    { key: "inactive", label: "Inactifs", on: filter.kind === "inactive", pick: () => setFilter({ kind: "inactive" }) },
    {
      key: "lowStock",
      label: "Stock bas",
      on: filter.kind === "lowStock",
      pick: () => setFilter({ kind: "lowStock" }),
    },
  ];

  const selected: ProductFormData | null =
    selectedId === "new"
      ? {
          id: null,
          name: "",
          categoryId: filter.kind === "category" ? filter.id : (categories[0]?.id ?? ""),
          costCents: 0,
          priceCents: null,
          active: true,
          imageUrl: null,
          activityIds: [],
          sections: sectionFilter === "all" || sectionFilter === "unit" ? [] : [sectionFilter],
          sold: false,
          stockQuantity: null,
        }
      : (optimistic.find((p) => p.id === selectedId) ?? optimistic[0] ?? null);

  const chipBar = (
    <div className="flex gap-2 overflow-x-auto lg:flex-wrap" role="group" aria-label="Filtrer les produits">
      {chips.map((c) => (
        <button
          key={c.key}
          type="button"
          onClick={c.pick}
          aria-pressed={c.on}
          className={cn(
            "h-[42px] flex-none rounded-full px-3.5 text-sm font-semibold lg:h-9 lg:text-[13px]",
            c.on ? "bg-primary-strong text-white" : "border border-border bg-surface text-foreground",
          )}
        >
          {c.label}
        </button>
      ))}
    </div>
  );

  const sectionBar = (
    <div className="flex gap-2 overflow-x-auto lg:flex-wrap" role="group" aria-label="Filtrer par section">
      {PRODUCT_SECTION_FILTERS.map((f) => {
        const on = sectionFilter === f;
        const isSection = f !== "all" && f !== "unit";
        return (
          <button
            key={f}
            type="button"
            onClick={() => setSectionFilter(f)}
            aria-pressed={on}
            aria-label={f === "all" ? "Toutes les sections" : undefined}
            data-section-filter={f}
            style={on && isSection ? { ...sectionStyle(f), borderColor: `var(--section-${f})` } : undefined}
            className={cn(
              // `relative` : sinon le libellé `sr-only` sort de la barre défilante et élargit la page sur mobile.
              "relative h-[42px] flex-none rounded-full border-[1.5px] px-3.5 text-sm font-semibold lg:h-9 lg:text-[13px]",
              on ? (isSection ? "" : "border-primary-strong bg-primary-strong text-white") : "border-border bg-surface",
            )}
          >
            {isSection ? (
              <>
                <span aria-hidden>{productSectionFilterLabel(f)}</span>
                <span className="sr-only">{SECTION_LABELS[f]}</span>
              </>
            ) : (
              productSectionFilterLabel(f)
            )}
          </button>
        );
      })}
    </div>
  );

  const search = (
    <label className="flex h-11 items-center gap-2 rounded-md border border-border bg-surface px-3 lg:w-64">
      <Search className="size-[18px] text-muted-foreground" aria-hidden />
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Rechercher un produit"
        aria-label="Rechercher un produit"
        data-scanner-ignore
        className="min-w-0 flex-1 bg-transparent text-[15px] outline-none"
      />
    </label>
  );

  const viewToggle = (
    <div
      role="group"
      aria-label="Affichage des produits"
      className="flex h-11 flex-none rounded-md border border-border bg-surface p-[3px]"
    >
      {(
        [
          { v: "cards", label: "Cartes", Icon: LayoutGrid },
          { v: "list", label: "Liste", Icon: List },
        ] as const
      ).map(({ v, label, Icon }) => (
        <button
          key={v}
          type="button"
          onClick={() => setView(v)}
          aria-pressed={view === v}
          aria-label={`Affichage en ${label.toLowerCase()}`}
          title={label}
          className={cn(
            "flex w-11 items-center justify-center rounded-[7px]",
            view === v ? "bg-primary-strong text-white" : "text-muted-foreground",
          )}
        >
          <Icon className="size-[18px]" aria-hidden />
        </button>
      ))}
    </div>
  );

  /** Grille de cartes, comme la caisse (maquette Vente). Sur PC, un clic ouvre le panneau d'édition. */
  const cardGrid = (
    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-3 lg:gap-3 lg:p-4 xl:grid-cols-4 2xl:grid-cols-5">
      {visible.map((p) => {
        const isSelected = isDesktop && selected?.id === p.id;
        const body = (
          <>
            <ProductThumb
              name={p.name}
              imageUrl={p.imageUrl}
              color={p.categoryColor}
              className="h-[84px] w-full rounded-[13px] lg:h-[110px]"
              textClassName="text-[22px] lg:text-4xl"
            />
            <span className="line-clamp-2 min-h-[34px] px-0.5 text-sm leading-tight font-semibold lg:text-[15px]">
              {p.name}
            </span>
          </>
        );
        const bodyClass = "flex w-full flex-col gap-1.5 text-left";
        return (
          <li
            key={p.id}
            data-testid="product-card"
            data-name={p.name}
            className={cn(
              "flex flex-col gap-1.5 rounded-[18px] bg-surface p-1.5 pb-2 lg:rounded-[20px] lg:p-2",
              isSelected ? "border-2 border-primary" : "border border-border",
              !p.active && "opacity-60",
            )}
          >
            {isDesktop ? (
              <button type="button" onClick={() => setSelectedId(p.id)} className={bodyClass}>
                {body}
              </button>
            ) : (
              <Link href={`/products/${p.id}`} className={bodyClass}>
                {body}
              </Link>
            )}
            <SectionBadges sections={p.sections} size="xs" className="px-0.5" />
            <StockPill quantity={p.stockQuantity} threshold={lowStockThreshold} className="mx-0.5" />
            <div className="mt-auto flex items-center justify-between gap-1 px-0.5">
              <span className="text-base font-bold text-primary-strong tabular-nums lg:text-lg lg:font-extrabold">
                {formatCents(p.priceCents)}
              </span>
              <ToggleSwitch
                size="sm"
                checked={p.active}
                onChange={(v) => toggle(p, v)}
                label={isDesktop ? `Actif : ${p.name}` : `Produit actif : ${p.name}`}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );

  if (categories.length === 0) {
    return (
      <>
        <AppHeader title="Produits" backHref="/" />
        <EmptyState
          title="Aucune catégorie"
          description="Créez d'abord une catégorie (Boissons, Snacks…) pour y ranger vos produits."
          actions={
            <Link
              href="/categories"
              className="flex h-12 items-center justify-center rounded-lg bg-primary px-5 font-bold text-white"
            >
              Créer une catégorie
            </Link>
          }
        />
      </>
    );
  }

  return (
    <>
      {/* Mobile / tablette portrait (maquette Produits) */}
      <div className="flex flex-col gap-3.5 lg:hidden">
        <AppHeader
          title="Produits"
          backHref="/"
          right={
            <Link
              href="/products/new"
              className="flex h-11 items-center gap-1.5 rounded-[14px] bg-primary px-3.5 text-[15px] font-bold text-white"
            >
              <Plus className="size-[18px]" aria-hidden />
              Ajouter
            </Link>
          }
        />
        {chipBar}
        {sectionBar}
        <div className="flex items-center gap-2 [&>label]:min-w-0 [&>label]:flex-1">
          {search}
          {viewToggle}
        </div>
        {visible.length === 0 ? (
          <EmptyState title="Aucun produit" description="Aucun produit ne correspond à ce filtre." />
        ) : view === "cards" ? (
          cardGrid
        ) : (
          <ul className="flex flex-col gap-2">
            {visible.map((p) => (
              <li
                key={p.id}
                data-testid="product-row"
                data-name={p.name}
                className={cn(
                  "flex items-center gap-3 rounded-[18px] border border-border bg-surface p-2.5",
                  !p.active && "opacity-60",
                )}
              >
                <ProductThumb name={p.name} imageUrl={p.imageUrl} color={p.categoryColor} className="size-[52px]" />
                <Link href={`/products/${p.id}`} className="flex min-w-0 flex-1 flex-col gap-[3px]">
                  <span className="truncate text-[15px] font-bold">{p.name}</span>
                  <SectionBadges sections={p.sections} size="xs" />
                  <StockPill quantity={p.stockQuantity} threshold={lowStockThreshold} />
                  <span className="text-xs text-muted-foreground">
                    {p.categoryName} · achat {formatCents(p.costCents)}
                  </span>
                  <span className={cn("text-xs font-semibold", p.active ? "text-success" : "text-[#6B7280]")}>
                    Marge {marginLabel(p.priceCents, p.costCents)}
                  </span>
                </Link>
                <div className="flex flex-col items-end gap-1.5">
                  <span className="text-[17px] font-extrabold tabular-nums">{formatCents(p.priceCents)}</span>
                  <ToggleSwitch checked={p.active} onChange={(v) => toggle(p, v)} label={`Produit actif : ${p.name}`} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* PC / tablette paysage (maquette ProduitsDesk) */}
      <div className="hidden flex-col gap-4 lg:flex">
        <header className="flex flex-wrap items-center gap-3">
          <div className="flex flex-1 flex-col gap-0.5">
            <h1 className="text-[26px] font-extrabold">Produits</h1>
            <span className="text-sm text-muted-foreground">
              {optimistic.length} produit{optimistic.length > 1 ? "s" : ""} · {activeCount} actif
              {activeCount > 1 ? "s" : ""}
            </span>
          </div>
          {viewToggle}
          {search}
          <Link
            href="/categories"
            className="flex h-11 items-center rounded-md border-[1.5px] border-[#CDD2DB] bg-surface px-4 text-sm font-semibold"
          >
            Gérer les catégories
          </Link>
          <button
            type="button"
            onClick={() => setSelectedId("new")}
            className="h-11 rounded-md bg-primary px-4 text-sm font-bold text-white"
          >
            + Nouveau produit
          </button>
        </header>
        <div className="grid grid-cols-[minmax(0,1fr)_340px] items-start gap-4">
          <section className="min-w-0 overflow-hidden rounded-[18px] border border-border bg-surface">
            <div className="flex flex-col gap-2.5 border-b border-[#EEF0F4] px-4 py-3.5">
              {chipBar}
              {sectionBar}
            </div>
            {view === "cards" ? (
              visible.length > 0 && cardGrid
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] border-collapse text-sm">
                  <thead>
                    <tr className="text-left text-xs tracking-[.5px] text-muted-foreground uppercase">
                      <th className="px-4 py-2.5 font-semibold">Produit</th>
                      <th className="px-2 py-2.5 font-semibold">Activités</th>
                      <th className="px-2 py-2.5 text-right font-semibold">Achat</th>
                      <th className="px-2 py-2.5 text-right font-semibold">Prix</th>
                      <th className="px-2 py-2.5 text-right font-semibold">Marge</th>
                      <th className="px-4 py-2.5 text-center font-semibold">Actif</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((p) => (
                      <tr
                        key={p.id}
                        onClick={() => setSelectedId(p.id)}
                        className={cn(
                          "cursor-pointer border-t border-[#EEF0F4] hover:bg-background",
                          selected?.id === p.id && "bg-primary-soft hover:bg-primary-soft",
                          !p.active && "opacity-60",
                        )}
                      >
                        <td className="px-4 py-2.5">
                          <div className="flex items-center gap-3">
                            <ProductThumb
                              name={p.name}
                              imageUrl={p.imageUrl}
                              color={p.categoryColor}
                              className="size-10 rounded-[11px]"
                              textClassName="text-base"
                            />
                            <div className="flex min-w-0 flex-col">
                              <button
                                type="button"
                                className="truncate text-left font-bold"
                                onClick={() => setSelectedId(p.id)}
                              >
                                {p.name}
                              </button>
                              <span className="text-xs text-muted-foreground">{p.categoryName}</span>
                              <SectionBadges sections={p.sections} size="xs" showUnit className="mt-1" />
                              <StockPill quantity={p.stockQuantity} threshold={lowStockThreshold} className="mt-1" />
                            </div>
                          </div>
                        </td>
                        <td className="px-2 py-2.5 text-xs text-[#3B4456]">{p.activityNames.join(", ") || "—"}</td>
                        <td className="px-2 py-2.5 text-right text-muted-foreground tabular-nums">
                          {formatCents(p.costCents)}
                        </td>
                        <td className="px-2 py-2.5 text-right font-bold tabular-nums">{formatCents(p.priceCents)}</td>
                        <td className="px-2 py-2.5 text-right font-semibold whitespace-nowrap text-success tabular-nums">
                          {marginLabel(p.priceCents, p.costCents)}
                        </td>
                        <td className="px-4 py-2.5 text-center" onClick={(e) => e.stopPropagation()}>
                          <span className="inline-flex">
                            <ToggleSwitch
                              size="sm"
                              checked={p.active}
                              onChange={(v) => toggle(p, v)}
                              label={`Actif : ${p.name}`}
                            />
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {visible.length === 0 && (
              <p className="p-6 text-center text-sm text-muted-foreground">Aucun produit ne correspond à ce filtre.</p>
            )}
          </section>
          {isDesktop && selected && (
            <aside className="flex flex-col gap-3 rounded-[18px] border border-border bg-surface p-[18px]">
              <h2 className="text-[17px] font-bold">
                {selected.id ? `Modifier · ${selected.name}` : "Nouveau produit"}
              </h2>
              <ProductForm
                key={selected.id ?? "new"}
                product={selected}
                categories={categories}
                activities={activities}
                variant="panel"
                lowStockThreshold={lowStockThreshold}
                developerMode={developerMode}
                mergeCandidates={optimistic.map((x) => ({ id: x.id, name: x.name, categoryName: x.categoryName }))}
                onSaved={(id) => setSelectedId(id)}
              />
            </aside>
          )}
        </div>
      </div>
    </>
  );
}
