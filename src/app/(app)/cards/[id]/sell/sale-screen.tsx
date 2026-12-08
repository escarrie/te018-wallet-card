"use client";

import { AlertTriangle, ArrowLeft, Minus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { ProductThumb } from "@/components/product-thumb";
import { SuccessAction, SuccessScreen, SuccessSecondaryAction } from "@/components/states";
import { formatCardNumber } from "@/components/wood-card";
import { useIsOnline } from "@/hooks/use-online-status";
import { formatCents } from "@/lib/money";
import { canAddToCart } from "@/lib/stock";
import { cn } from "@/lib/utils";
import { uuidv4 } from "@/lib/uuid";
import { sellAction } from "../actions";

export interface SaleProduct {
  id: string;
  name: string;
  priceCents: number;
  imageUrl: string | null;
  categoryId: string;
  categoryColor: string | null;
  /** Stock restant (plan 25) ; null = non suivi. */
  stockQuantity: number | null;
}

const AUTO_RETURN_MS = 6000;

/** Vente de produits (maquettes Vente / SoldeInsuffisant / VenteOK ; TabletVente dès 1024 px). */
export function SaleScreen({
  card,
  activity,
  categories,
  products,
}: {
  card: { id: string; number: number; shortName: string | null; holder: string; balanceCents: number };
  activity: { name: string } | null;
  categories: { id: string; name: string }[];
  products: SaleProduct[];
}) {
  const router = useRouter();
  const online = useIsOnline();
  const [cat, setCat] = useState<string>("all");
  const [qty, setQty] = useState<Record<string, number>>({});
  const [error, setError] = useState<string>();
  const [done, setDone] = useState<{
    totalCents: number;
    balanceCents: number;
    items: { name: string; quantity: number }[];
  } | null>(null);
  const [pending, start] = useTransition();
  // Une opération = un UUID généré à l'ouverture de l'écran (un double « Encaisser » ne crée qu'une transaction).
  const [opId] = useState(() => uuidv4());

  const lines = useMemo(
    () => products.filter((p) => qty[p.id]).map((p) => ({ ...p, quantity: qty[p.id] })),
    [products, qty],
  );
  const total = lines.reduce((s, l) => s + l.priceCents * l.quantity, 0);
  const count = lines.reduce((s, l) => s + l.quantity, 0);
  const insufficient = total > card.balanceCents;
  const canPay = count > 0 && !insufficient && online && !pending;
  const visible = cat === "all" ? products : products.filter((p) => p.categoryId === cat);
  const name = card.shortName ?? formatCardNumber(card.number);

  const stockOf = (id: string) => products.find((p) => p.id === id)?.stockQuantity ?? null;
  const add = (id: string, d: number) =>
    setQty((q) => {
      // Plan 25 : on ne dépasse pas le stock restant d'un produit suivi.
      if (d > 0 && !canAddToCart(stockOf(id), q[id] ?? 0)) return q;
      const next = { ...q, [id]: Math.max(0, (q[id] ?? 0) + d) };
      if (!next[id]) delete next[id];
      return next;
    });

  function pay() {
    if (!canPay) return;
    setError(undefined);
    start(async () => {
      const res = await sellAction({
        cardId: card.id,
        items: lines.map((l) => ({ productId: l.id, quantity: l.quantity })),
        opId,
      });
      if (!res.ok) {
        setError(res.error);
        router.refresh();
        return;
      }
      setDone(res.data);
    });
  }

  useEffect(() => {
    if (!done) return;
    const t = window.setTimeout(() => router.push("/scan"), AUTO_RETURN_MS);
    return () => window.clearTimeout(t);
  }, [done, router]);

  if (done) {
    return (
      <SuccessScreen
        title="Paiement validé"
        amount={formatCents(-done.totalCents, { signed: true })}
        detail={done.items.map((i) => (i.quantity > 1 ? `${i.quantity}× ${i.name}` : i.name)).join(", ")}
        actions={
          <>
            <SuccessAction href="/scan" countdownMs={AUTO_RETURN_MS}>
              Scanner la carte suivante
            </SuccessAction>
            <SuccessSecondaryAction href={`/cards/${card.id}/sell?again=${opId.slice(0, 8)}`}>
              Nouvelle vente sur {formatCardNumber(card.number)}
            </SuccessSecondaryAction>
          </>
        }
      >
        <div className="flex items-center gap-3.5">
          <span className="flex h-[42px] w-16 shrink-0 items-center justify-center rounded-[9px] border-2 border-wood-border bg-wood text-[15px] font-extrabold text-wood-ink">
            {formatCardNumber(card.number)}
          </span>
          <div className="flex flex-1 flex-col">
            <span className="font-bold">
              {name}
              {activity ? ` · ${activity.name}` : ""}
            </span>
            <span className="text-[13px] text-muted-foreground">Nouveau solde</span>
          </div>
          <span className="text-[28px] font-extrabold text-success tabular-nums" data-testid="new-balance">
            {formatCents(done.balanceCents)}
          </span>
        </div>
      </SuccessScreen>
    );
  }

  const tabs = (
    <div role="tablist" aria-label="Catégories" className="flex gap-2 overflow-x-auto lg:ml-auto">
      {[{ id: "all", name: "Tout" }, ...categories].map((c) => (
        <button
          key={c.id}
          type="button"
          role="tab"
          aria-selected={cat === c.id}
          onClick={() => setCat(c.id)}
          className={cn(
            "h-11 flex-none rounded-full border-[1.5px] px-4 text-[15px] font-semibold lg:h-12 lg:px-[18px]",
            cat === c.id ? "border-primary-strong bg-primary-strong text-white" : "border-[#CDD2DB] bg-surface",
          )}
        >
          {c.name}
        </button>
      ))}
    </div>
  );

  const missing = formatCents(total - card.balanceCents);
  const payLabel = insufficient ? "Paiement impossible" : `Encaisser ${formatCents(total)}`;

  return (
    <div className="flex flex-1 flex-col lg:flex-row">
      <section className="flex min-w-0 flex-1 flex-col lg:gap-4 lg:px-6 lg:py-5">
        <header className="flex items-center gap-3 px-5 pt-4 pb-2.5 lg:flex-wrap lg:gap-3.5 lg:p-0">
          <Link
            href={`/cards/${card.id}`}
            aria-label="Retour à la fiche"
            className="flex size-11 shrink-0 items-center justify-center rounded-[14px] border border-border bg-surface lg:size-12"
          >
            <ArrowLeft className="size-[22px]" aria-hidden />
          </Link>
          <div className="flex flex-1 flex-col lg:flex-none">
            <h1 className="text-xl font-bold lg:text-2xl lg:font-extrabold">
              Vente<span className="lg:hidden"> · {formatCardNumber(card.number)}</span>
            </h1>
            <span className="text-[13px] text-muted-foreground lg:hidden">
              {name} · solde {formatCents(card.balanceCents)}
            </span>
          </div>
          <Link
            href="/activities"
            title={activity ? "Changer d'activité" : "Aucune activité choisie : tout le catalogue actif"}
            className="flex h-9 items-center rounded-[10px] bg-primary-soft px-2.5 text-[13px] font-bold text-primary-strong lg:px-3 lg:text-sm"
          >
            {activity ? activity.name : "Tous les produits"}
          </Link>
          <div className="hidden lg:contents">{tabs}</div>
        </header>
        <div className="px-5 pb-3 lg:hidden">{tabs}</div>
        <div className="flex-1 overflow-y-auto px-5 pt-1.5 pb-3 lg:p-0 lg:pt-2">
          {visible.length === 0 ? (
            <p className="rounded-lg bg-surface p-6 text-center text-sm text-muted-foreground">
              Aucun produit dans cette catégorie pour cette activité.
            </p>
          ) : (
            <div className="grid grid-cols-3 gap-2 md:grid-cols-4 lg:gap-3 xl:grid-cols-5">
              {visible.map((p) => {
                const n = qty[p.id] ?? 0;
                const soldOut = p.stockQuantity !== null && p.stockQuantity <= 0;
                const maxed = !canAddToCart(p.stockQuantity, n);
                return (
                  <div key={p.id} className="relative" data-testid="sale-product" data-name={p.name}>
                    <button
                      type="button"
                      onClick={() => add(p.id, 1)}
                      disabled={maxed}
                      aria-label={soldOut ? `${p.name} (épuisé)` : `Ajouter ${p.name}`}
                      className={cn(
                        "flex w-full flex-col gap-1.5 rounded-[18px] bg-surface p-1.5 pb-2.5 text-left lg:gap-2 lg:rounded-[20px] lg:p-2 lg:pb-3.5",
                        n > 0 ? "border-2 border-primary" : "border border-border",
                        soldOut && "opacity-50",
                      )}
                    >
                      <ProductThumb
                        name={p.name}
                        imageUrl={p.imageUrl}
                        color={p.categoryColor}
                        className="h-[70px] w-full rounded-[13px] lg:h-[120px]"
                        textClassName="text-[22px] lg:text-4xl"
                      />
                      <span className="min-h-[31px] px-0.5 text-[13px] leading-tight font-semibold lg:text-base">
                        {p.name}
                      </span>
                      <span className="px-0.5 text-base font-bold text-primary-strong tabular-nums lg:text-xl lg:font-extrabold">
                        {formatCents(p.priceCents)}
                      </span>
                      {p.stockQuantity !== null && (
                        <span
                          data-testid="sale-stock"
                          className={cn(
                            "px-0.5 text-[11px] font-semibold tabular-nums lg:text-xs",
                            soldOut ? "text-danger" : "text-muted-foreground",
                          )}
                        >
                          {soldOut ? "Épuisé" : `Reste ${p.stockQuantity - n}`}
                        </span>
                      )}
                    </button>
                    {n > 0 && (
                      <>
                        <span
                          className="absolute -top-1.5 -right-1.5 flex h-[30px] min-w-[30px] items-center justify-center rounded-full border-2 border-background bg-primary px-1 text-sm font-extrabold text-white"
                          aria-label={`${n} dans le panier`}
                        >
                          {n}
                        </span>
                        <button
                          type="button"
                          onClick={() => add(p.id, -1)}
                          aria-label={`Retirer un ${p.name}`}
                          className="absolute right-1.5 bottom-1.5 flex size-8 items-center justify-center rounded-[10px] border-[1.5px] border-[#CDD2DB] bg-surface lg:hidden"
                        >
                          <Minus className="size-4" aria-hidden />
                        </button>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Panier : feuille du bas (mobile) / colonne de 400 px (maquette TabletVente) */}
      <aside
        aria-label="Panier"
        className="sticky bottom-0 flex flex-col gap-2.5 rounded-t-3xl border-t border-border bg-surface px-5 pt-3.5 pb-[calc(20px+var(--safe-bottom))] shadow-[0_-6px_20px_rgba(16,24,40,.08)] lg:static lg:w-[400px] lg:flex-none lg:gap-3.5 lg:rounded-none lg:border-t-0 lg:border-l lg:p-5 lg:shadow-none"
      >
        <div className="hidden items-center gap-3 rounded-2xl bg-background p-3 lg:flex">
          <span className="flex h-[42px] w-16 items-center justify-center rounded-[9px] border-2 border-wood-border bg-wood text-[15px] font-extrabold text-wood-ink">
            {formatCardNumber(card.number)}
          </span>
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="truncate font-bold">{card.holder}</span>
            <span className="text-[13px] text-muted-foreground">Solde {formatCents(card.balanceCents)}</span>
          </div>
          <Link href="/scan" className="text-sm font-semibold text-primary">
            Changer
          </Link>
        </div>
        <h2 className="hidden text-[17px] font-bold lg:block">Panier</h2>
        <ul className="hidden flex-1 flex-col gap-2 overflow-y-auto lg:flex">
          {lines.length === 0 && (
            <li className="text-sm text-muted-foreground">Panier vide : touchez un produit pour l&apos;ajouter.</li>
          )}
          {lines.map((l) => (
            <li key={l.id} className="flex items-center gap-2.5 border-b border-[#EEF0F4] py-2">
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-[15px] font-semibold">{l.name}</span>
                <span className="text-[13px] text-muted-foreground">{formatCents(l.priceCents)} / pièce</span>
              </div>
              <button
                type="button"
                onClick={() => add(l.id, -1)}
                aria-label={`Retirer un ${l.name}`}
                className="size-11 rounded-md border-[1.5px] border-[#CDD2DB] bg-surface text-[22px] font-bold"
              >
                −
              </button>
              <span className="w-7 text-center text-lg font-extrabold">{l.quantity}</span>
              <button
                type="button"
                onClick={() => add(l.id, 1)}
                disabled={!canAddToCart(l.stockQuantity, l.quantity)}
                aria-label={`Ajouter un ${l.name}`}
                className="size-11 rounded-md bg-primary-soft text-[22px] font-bold text-primary-strong disabled:opacity-40"
              >
                +
              </button>
              <span className="w-[72px] text-right font-bold tabular-nums">
                {formatCents(l.priceCents * l.quantity)}
              </span>
            </li>
          ))}
        </ul>
        <div className="truncate text-[13px] text-muted-foreground lg:hidden" data-testid="cart-summary">
          {lines.length
            ? lines.map((l) => `${l.quantity}× ${l.name}`).join(" · ")
            : "Panier vide : touchez un produit pour l'ajouter"}
        </div>
        <div className="flex items-end justify-between lg:border-t lg:border-border lg:pt-2">
          <div className="flex flex-col">
            <span className="text-[13px] text-muted-foreground">
              Total · {count} article{count > 1 ? "s" : ""}
            </span>
            <span
              className="text-[32px] leading-[1.1] font-extrabold tabular-nums lg:text-4xl"
              data-testid="cart-total"
            >
              {formatCents(total)}
            </span>
          </div>
          <div className="flex flex-col items-end">
            <span className="text-[13px] text-muted-foreground">Solde restant</span>
            <span
              className={cn(
                "text-[22px] font-bold tabular-nums lg:font-extrabold",
                insufficient ? "text-danger" : "text-success",
              )}
            >
              {insufficient ? "—" : formatCents(card.balanceCents - total)}
            </span>
          </div>
        </div>
        {insufficient && (
          <div
            role="alert"
            className="flex items-center gap-2.5 rounded-[14px] bg-danger-soft px-3 py-2.5 text-sm font-semibold text-danger"
          >
            <AlertTriangle className="size-5 shrink-0" aria-hidden />
            <span>Solde insuffisant : il manque {missing}. Retirez un article ou rechargez la carte.</span>
          </div>
        )}
        {error && (
          <p role="alert" className="text-sm font-semibold text-danger">
            {error}
          </p>
        )}
        <div className="flex gap-2">
          {insufficient && (
            <Link
              href={`/cards/${card.id}/topup`}
              className="flex h-[58px] flex-none items-center rounded-xl bg-primary-soft px-4 text-[15px] font-bold text-primary-strong lg:h-16"
            >
              Recharger
            </Link>
          )}
          <button
            type="button"
            onClick={pay}
            disabled={!canPay}
            aria-busy={pending}
            className="h-[58px] flex-1 rounded-xl bg-primary text-lg font-bold text-white disabled:bg-border disabled:text-[#6B7280] lg:h-16 lg:text-[19px]"
          >
            {payLabel}
          </button>
        </div>
      </aside>
    </div>
  );
}
