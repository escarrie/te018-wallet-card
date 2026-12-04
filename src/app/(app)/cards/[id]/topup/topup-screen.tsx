"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { AppHeader } from "@/components/app-header";
import { BalancePreview } from "@/components/amount-display";
import { keypadDisplay, NumericKeypad, QuickAmounts } from "@/components/numeric-keypad";
import { SuccessAction, SuccessScreen, SuccessSecondaryAction } from "@/components/states";
import { formatCardNumber } from "@/components/wood-card";
import { useIsOnline } from "@/hooks/use-online-status";
import { formatCents, keypadEntryToCents } from "@/lib/money";
import { cn } from "@/lib/utils";
import { uuidv4 } from "@/lib/uuid";
import { balanceAction } from "../actions";

const NOTE_CHIPS = ["Cotisation activité", "Remboursement", "Correction"];

/** Recharge / débit manuel (maquette Recharge) : pavé numérique, montants rapides, aperçu Avant → Après. */
export function TopupScreen({
  card,
  initialMode,
}: {
  card: { id: string; number: number; holder: string; balanceCents: number };
  initialMode: "credit" | "debit";
}) {
  const router = useRouter();
  const online = useIsOnline();
  const [mode, setMode] = useState(initialMode);
  const [entry, setEntry] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string>();
  const [done, setDone] = useState<{ amountCents: number; balanceCents: number } | null>(null);
  const [pending, start] = useTransition();
  // Une opération = un UUID généré à l'ouverture de l'écran (idempotence en cas de double envoi).
  const [opId] = useState(() => uuidv4());

  const credit = mode === "credit";
  const amount = keypadEntryToCents(entry);
  const after = credit ? card.balanceCents + amount : card.balanceCents - amount;
  const insufficient = !credit && amount > card.balanceCents;
  const disabled = amount <= 0 || insufficient || pending || !online;

  function confirm() {
    if (disabled) return;
    setError(undefined);
    start(async () => {
      const res = await balanceAction({ cardId: card.id, mode, amountCents: amount, note: note || undefined, opId });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setDone(res.data);
      router.refresh();
    });
  }

  if (done) {
    return (
      <SuccessScreen
        title={credit ? "Recharge effectuée" : "Débit effectué"}
        amount={formatCents(credit ? done.amountCents : -done.amountCents, { signed: true })}
        detail={note || undefined}
        actions={
          <>
            <SuccessAction href={`/cards/${card.id}`}>Retour à la fiche</SuccessAction>
            <SuccessSecondaryAction href={`/cards/${card.id}/sell`}>Vendre des produits</SuccessSecondaryAction>
          </>
        }
      >
        <div className="flex items-center gap-3.5">
          <span className="flex h-[42px] w-16 shrink-0 items-center justify-center rounded-[9px] border-2 border-wood-border bg-wood text-[15px] font-extrabold text-wood-ink">
            {formatCardNumber(card.number)}
          </span>
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="truncate font-bold">{card.holder}</span>
            <span className="text-[13px] text-muted-foreground">Nouveau solde</span>
          </div>
          <span className="text-[28px] font-extrabold text-success tabular-nums" data-testid="new-balance">
            {formatCents(done.balanceCents)}
          </span>
        </div>
      </SuccessScreen>
    );
  }

  return (
    <div className="flex flex-1 flex-col gap-3">
      <AppHeader
        title={`Carte ${formatCardNumber(card.number)}`}
        subtitle={card.holder}
        backHref={`/cards/${card.id}`}
        backLabel="Retour à la fiche"
      />
      <div role="tablist" aria-label="Type d'opération" className="grid grid-cols-2 gap-1 rounded-2xl bg-[#E6E9EF] p-1">
        {(["credit", "debit"] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={mode === m}
            onClick={() => setMode(m)}
            className={cn(
              "h-11 rounded-md text-base font-bold",
              mode === m ? "bg-surface text-foreground shadow-[0_1px_3px_rgba(0,0,0,.12)]" : "text-muted-foreground",
            )}
          >
            {m === "credit" ? "Recharger" : "Débiter"}
          </button>
        ))}
      </div>
      <div className="flex flex-col items-center gap-0.5 py-1.5">
        <span className="text-[13px] font-semibold text-muted-foreground">
          {credit ? "Montant à recharger" : "Montant à débiter"}
        </span>
        <span
          data-testid="amount-display"
          className={cn(
            "text-[56px] leading-[1.05] font-extrabold tabular-nums",
            credit ? "text-primary-strong" : "text-foreground",
          )}
        >
          {credit ? "+" : "−"}
          {keypadDisplay(entry)}
        </span>
      </div>
      <QuickAmounts onPick={(c) => setEntry(String(c / 100))} selected={amount} className="grid-cols-3" />
      <BalancePreview
        beforeCents={card.balanceCents}
        afterCents={insufficient ? null : after}
        tone={credit ? "credit" : "neutral"}
      />
      {insufficient && (
        <p role="alert" className="-mt-1 text-sm font-semibold text-danger">
          Solde insuffisant : le solde ne peut pas devenir négatif.
        </p>
      )}
      <div className="flex flex-col gap-1">
        <label htmlFor="topup-note" className="text-[13px] font-semibold text-[#3B4456]">
          Motif (optionnel)
        </label>
        <input
          id="topup-note"
          value={note}
          maxLength={200}
          onChange={(e) => setNote(e.target.value)}
          placeholder="ex. Cotisation activité, remboursement…"
          data-scanner-ignore
          className="h-12 rounded-[14px] border-[1.5px] border-[#CDD2DB] bg-surface px-3.5 text-[15px] font-medium outline-none focus:border-2 focus:border-primary"
        />
        <div className="flex flex-wrap gap-1.5 pt-1">
          {NOTE_CHIPS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setNote(c)}
              aria-pressed={note === c}
              className={cn(
                "h-9 rounded-full border px-3 text-[13px] font-semibold",
                note === c ? "border-primary bg-primary-soft text-primary-strong" : "border-border bg-surface",
              )}
            >
              {c}
            </button>
          ))}
        </div>
      </div>
      <NumericKeypad value={entry} onChange={setEntry} />
      {error && (
        <p role="alert" className="text-sm font-semibold text-danger">
          {error}
        </p>
      )}
      <button
        type="button"
        onClick={confirm}
        disabled={disabled}
        aria-busy={pending}
        className={cn(
          "mt-auto h-[60px] rounded-xl text-lg font-bold disabled:bg-border disabled:text-[#6B7280]",
          credit ? "bg-primary text-white" : "bg-foreground text-white",
        )}
      >
        {credit ? `Confirmer la recharge de ${formatCents(amount)}` : `Confirmer le débit de ${formatCents(amount)}`}
      </button>
    </div>
  );
}
