"use client";

import { AlertTriangle } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { AppHeader } from "@/components/app-header";
import { formatCardNumber } from "@/components/wood-card";
import { BLOCK_REASON_LABELS, BLOCK_REASONS, type BlockReason } from "@/lib/domain";
import { formatCents } from "@/lib/money";
import { cn } from "@/lib/utils";
import { uuidv4 } from "@/lib/uuid";
import { blockCardAction } from "../actions";

/** Blocage d'une carte (maquette Blocage) : motif + précision, puis écran « Carte bloquée ». */
export function BlockForm({ card }: { card: { id: string; number: number; holder: string; balanceCents: number } }) {
  const router = useRouter();
  const [reason, setReason] = useState<BlockReason>("lost");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const [opId] = useState(() => uuidv4());

  function confirm() {
    setError(undefined);
    start(async () => {
      const res = await blockCardAction({ cardId: card.id, reason, note: note.trim() || undefined, opId });
      if (!res.ok) return setError(res.error);
      router.replace(`/cards/${card.id}/blocked`);
      router.refresh();
    });
  }

  return (
    <div className="flex flex-1 flex-col gap-4">
      <AppHeader title="Bloquer la carte" backHref={`/cards/${card.id}`} backLabel="Retour à la fiche" />
      <section className="flex items-center gap-3.5 rounded-[20px] border border-border bg-surface p-4">
        <span className="flex size-11 items-center justify-center rounded-full bg-danger-soft text-danger">
          <AlertTriangle className="size-[22px]" aria-hidden />
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="text-lg font-extrabold">{formatCardNumber(card.number)}</span>
          <span className="truncate text-sm text-muted-foreground">{card.holder}</span>
        </div>
        <div className="flex flex-col items-end">
          <span className="text-xs font-semibold text-muted-foreground">Solde conservé</span>
          <span className="text-xl font-extrabold tabular-nums">{formatCents(card.balanceCents)}</span>
        </div>
      </section>
      <fieldset className="flex flex-col gap-2.5">
        <legend className="mb-2.5 text-[15px] font-bold">Motif du blocage</legend>
        <div role="radiogroup" aria-label="Motif du blocage" className="grid grid-cols-3 gap-2">
          {BLOCK_REASONS.map((r) => (
            <button
              key={r}
              type="button"
              role="radio"
              aria-checked={reason === r}
              onClick={() => setReason(r)}
              className={cn(
                "flex h-[52px] items-center justify-center gap-2 rounded-[14px] bg-surface text-[15px] font-semibold",
                reason === r ? "border-2 border-danger" : "border-[1.5px] border-[#CDD2DB]",
              )}
            >
              <span
                className={cn(
                  "size-[18px] rounded-full",
                  reason === r ? "border-[6px] border-danger" : "border-2 border-[#9AA1AE]",
                )}
                aria-hidden
              />
              {BLOCK_REASON_LABELS[r]}
            </button>
          ))}
        </div>
        <label htmlFor="block-note" className="mt-2 text-sm font-semibold text-[#3B4456]">
          Précision (optionnel)
        </label>
        <input
          id="block-note"
          value={note}
          maxLength={200}
          onChange={(e) => setNote(e.target.value)}
          placeholder="ex. perdue pendant le grand jeu"
          data-scanner-ignore
          className="h-12 rounded-[14px] border-[1.5px] border-[#CDD2DB] bg-surface px-3.5 text-base outline-none focus:border-2 focus:border-primary"
        />
      </fieldset>
      <div className="flex items-start gap-2.5 rounded-lg bg-danger-soft p-3.5 text-sm text-[#7A1A12]">
        <AlertTriangle className="mt-0.5 size-[18px] shrink-0" aria-hidden />
        <span>
          Plus aucun achat ne sera possible avec cette carte. Le solde sera transféré gratuitement sur une nouvelle
          carte, vendue au prix normal.
        </span>
      </div>
      {error && (
        <p role="alert" className="text-sm font-semibold text-danger">
          {error}
        </p>
      )}
      <div className="mt-auto flex flex-col gap-2">
        <button
          type="button"
          onClick={confirm}
          disabled={pending}
          aria-busy={pending}
          className="h-[58px] rounded-xl bg-danger text-[17px] font-bold text-white disabled:opacity-60"
        >
          Bloquer la carte {formatCardNumber(card.number)}
        </button>
        <Link
          href={`/cards/${card.id}`}
          className="flex h-12 items-center justify-center text-[15px] font-semibold text-primary"
        >
          Annuler
        </Link>
      </div>
    </div>
  );
}
