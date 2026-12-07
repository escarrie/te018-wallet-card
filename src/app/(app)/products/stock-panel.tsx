"use client";

import { History, PackagePlus, ClipboardList } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { StockPill } from "@/components/stock-pill";
import { ToggleSwitch } from "@/components/toggle-switch";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { formatStockDelta, STOCK_REASON_LABELS } from "@/lib/stock";
import { cn } from "@/lib/utils";
import { countStockAction, restockAction, setStockTrackingAction, stockMovementsAction } from "./actions";

type Mode = "restock" | "count" | "enable" | "history" | null;
type Movement = {
  id: string;
  delta: number;
  reason: keyof typeof STOCK_REASON_LABELS;
  quantityAfter: number;
  note: string | null;
  createdAt: string;
  user: string | null;
};

const dateTime = new Intl.DateTimeFormat("fr-BE", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Brussels",
});

function parseQty(v: string): number | null {
  const n = Number(v.trim());
  return v.trim() !== "" && Number.isInteger(n) && n >= 0 && n <= 100_000 ? n : null;
}

/**
 * Bloc « Stock » d'un produit existant (plan 25) : quantité, réassort, inventaire, historique, activer /
 * désactiver le suivi. Chaque action s'applique tout de suite (indépendamment du bouton « Enregistrer »).
 */
export function StockPanel({
  productId,
  productName,
  quantity,
  threshold,
  compact,
}: {
  productId: string;
  productName: string;
  quantity: number | null;
  threshold: number;
  compact?: boolean;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>(null);
  const [value, setValue] = useState("");
  const [error, setError] = useState<string>();
  const [movements, setMovements] = useState<Movement[] | null>(null);
  const [pending, start] = useTransition();
  const tracked = quantity !== null;
  const qty = parseQty(value);
  const delta = mode === "count" && qty !== null && quantity !== null ? qty - quantity : null;

  function open(m: Mode) {
    setError(undefined);
    setValue(m === "count" && quantity !== null ? String(quantity) : "");
    setMode(m);
    if (m === "history") {
      setMovements(null);
      start(async () => {
        const res = await stockMovementsAction(productId);
        if (res.ok) setMovements(res.data as Movement[]);
        else setError(res.error);
      });
    }
  }

  function run(fn: () => Promise<{ ok: true } | { ok: false; error: string }>, success: string) {
    setError(undefined);
    start(async () => {
      const res = await fn();
      if (!res.ok) {
        setError(res.error);
        return;
      }
      toast.success(success);
      setMode(null);
      router.refresh();
    });
  }

  function submit() {
    if (mode === "restock") {
      if (!qty) return setError("Indiquez une quantité supérieure à 0.");
      run(() => restockAction(productId, qty), `${productName} : +${qty} en stock`);
    } else if (mode === "count") {
      if (qty === null) return setError("Indiquez la quantité comptée.");
      run(() => countStockAction(productId, qty), `Inventaire enregistré (${formatStockDelta(delta ?? 0)})`);
    } else if (mode === "enable") {
      if (qty === null) return setError("Indiquez la quantité en stock.");
      run(() => setStockTrackingAction(productId, true, qty), "Suivi du stock activé");
    }
  }

  const btn =
    "flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-md border-[1.5px] border-[#CDD2DB] bg-surface px-2 text-sm font-semibold disabled:opacity-60";

  return (
    <section
      data-testid="stock-panel"
      aria-label="Stock"
      className={cn(
        "flex flex-col gap-3 border border-border bg-surface",
        compact ? "rounded-md p-3" : "rounded-2xl px-4 py-3.5",
      )}
    >
      <div className="flex items-center gap-3">
        <div className="flex flex-1 flex-col gap-0.5">
          <span className="text-[15px] font-bold">Suivre le stock</span>
          {tracked ? (
            <span className="flex items-center gap-2 text-[13px] text-muted-foreground">
              <span className="text-xl font-extrabold text-foreground tabular-nums" data-testid="stock-quantity">
                {quantity}
              </span>
              en stock
              <StockPill quantity={quantity} threshold={threshold} />
            </span>
          ) : (
            <span className="text-[13px] text-muted-foreground">Non suivi : vente illimitée.</span>
          )}
        </div>
        <ToggleSwitch
          checked={tracked}
          label="Suivre le stock"
          onChange={(on) => {
            if (on) open("enable");
            else if (window.confirm(`Ne plus suivre le stock de « ${productName} » ? L'historique est conservé.`))
              run(() => setStockTrackingAction(productId, false), "Suivi du stock désactivé");
          }}
        />
      </div>
      {tracked && (
        <div className="flex gap-2">
          <button type="button" className={btn} disabled={pending} onClick={() => open("restock")}>
            <PackagePlus className="size-4" aria-hidden />
            Réassort
          </button>
          <button type="button" className={btn} disabled={pending} onClick={() => open("count")}>
            <ClipboardList className="size-4" aria-hidden />
            Inventaire
          </button>
          <button
            type="button"
            className={cn(btn, "flex-none px-3")}
            disabled={pending}
            onClick={() => open("history")}
            aria-label="Historique du stock"
            title="Historique du stock"
          >
            <History className="size-4" aria-hidden />
          </button>
        </div>
      )}
      {error && mode === null && (
        <p role="alert" className="text-sm font-medium text-danger">
          {error}
        </p>
      )}

      <Dialog open={mode !== null} onOpenChange={(o) => !o && setMode(null)}>
        <DialogContent className="max-w-[420px]">
          <DialogTitle>
            {mode === "restock" && "Réassort"}
            {mode === "count" && "Inventaire"}
            {mode === "enable" && "Suivre le stock"}
            {mode === "history" && "Historique du stock"}
          </DialogTitle>
          <DialogDescription>
            {mode === "restock" && `Quantité ajoutée au stock de « ${productName} ».`}
            {mode === "count" && `Quantité comptée de « ${productName} » : l'écart est enregistré.`}
            {mode === "enable" && `Quantité actuellement en stock de « ${productName} ».`}
            {mode === "history" && productName}
          </DialogDescription>
          {mode === "history" ? (
            <ul className="flex max-h-[50dvh] flex-col overflow-y-auto" data-testid="stock-history">
              {movements === null && <li className="py-3 text-sm text-muted-foreground">Chargement…</li>}
              {movements?.length === 0 && <li className="py-3 text-sm text-muted-foreground">Aucun mouvement.</li>}
              {movements?.map((m) => (
                <li key={m.id} className="flex items-center gap-3 border-b border-[#EEF0F4] py-2.5 last:border-b-0">
                  <div className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-[15px] font-semibold">
                      {STOCK_REASON_LABELS[m.reason]}
                      {m.note ? ` · ${m.note}` : ""}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {dateTime.format(new Date(m.createdAt))}
                      {m.user ? ` · ${m.user}` : ""}
                    </span>
                  </div>
                  <span className={cn("font-bold tabular-nums", m.delta > 0 ? "text-success" : "text-foreground")}>
                    {formatStockDelta(m.delta)}
                  </span>
                  <span className="w-10 text-right text-sm text-muted-foreground tabular-nums">{m.quantityAfter}</span>
                </li>
              ))}
            </ul>
          ) : (
            <form
              className="flex flex-col gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                // Portail : le DOM est hors du formulaire produit, mais l'évènement React remonte jusqu'à lui.
                e.stopPropagation();
                submit();
              }}
            >
              <label className="flex flex-col gap-1.5 text-sm font-bold">
                {mode === "restock" ? "Quantité ajoutée" : "Quantité"}
                <input
                  autoFocus
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={value}
                  onChange={(e) => setValue(e.target.value.replace(/\D/g, ""))}
                  data-scanner-ignore
                  className="h-[54px] rounded-lg border-[1.5px] border-[#CDD2DB] bg-surface px-3.5 text-xl font-bold tabular-nums outline-none focus:border-2 focus:border-primary"
                />
              </label>
              {mode === "count" && delta !== null && (
                <p className="text-sm" data-testid="stock-delta">
                  Écart : <span className="font-bold">{formatStockDelta(delta)}</span>
                </p>
              )}
              {error && (
                <p role="alert" className="text-sm font-medium text-danger">
                  {error}
                </p>
              )}
              <button
                type="submit"
                disabled={pending}
                className="h-[52px] rounded-md bg-primary text-base font-bold text-white disabled:opacity-60"
              >
                Valider
              </button>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
