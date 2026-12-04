"use client";

import { Info } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { AppHeader } from "@/components/app-header";
import { formatCardNumber } from "@/components/wood-card";
import { closeTotals } from "@/lib/card-lifecycle";
import { formatCents } from "@/lib/money";
import { cn } from "@/lib/utils";
import { uuidv4 } from "@/lib/uuid";
import { closeCardAction } from "../actions";

interface CloseCard {
  id: string;
  number: number;
  fullName: string;
  shortName: string | null;
  parentName: string | null;
  engraved: boolean;
  balanceCents: number;
}

const MOTIVES = [
  {
    id: "returned",
    label: "Carte rendue",
    help: (r: string, engraved: boolean) =>
      engraved
        ? "Carte gravée : la caution n'est pas rendue, seul le solde peut être remboursé"
        : `Le jeune rapporte sa carte : ${r} lui est rendu`,
  },
  { id: "left", label: "Départ de l'unité", help: () => "Le jeune quitte l'unité, la carte est clôturée" },
] as const;

/** Rendre / clôturer une carte (maquette Restitution) : motif, destination du solde, total à rendre. */
export function CloseForm({ card, returnRefundCents }: { card: CloseCard; returnRefundCents: number }) {
  const router = useRouter();
  const [motive, setMotive] = useState<"returned" | "left">("returned");
  const [destination, setDestination] = useState<"refund" | "unit">("refund");
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const [opId] = useState(() => uuidv4());
  const t = closeTotals({
    motive,
    destination,
    balanceCents: card.balanceCents,
    returnRefundCents,
    engraved: card.engraved,
  });
  const recipient = card.parentName
    ? `à ${card.shortName ?? card.fullName} ou à ${card.parentName} (parent)`
    : `à ${card.fullName}`;
  const fate = card.engraved
    ? "Carte gravée : elle sera archivée (statut « rendue ») et ne pourra pas être revendue. La caution n'est pas rendue."
    : "Carte non gravée : elle retourne en stock et pourra être revendue à un autre jeune.";

  function confirm() {
    setError(undefined);
    start(async () => {
      const res = await closeCardAction({ cardId: card.id, motive, balanceDestination: destination, opId });
      if (!res.ok) return setError(res.error);
      toast.success(
        res.data.cashToReturnCents > 0
          ? `Carte clôturée · ${formatCents(res.data.cashToReturnCents)} à rendre`
          : "Carte clôturée",
      );
      router.replace(`/cards/${card.id}`);
      router.refresh();
    });
  }

  return (
    <div className="flex flex-1 flex-col gap-4">
      <AppHeader
        title={`Clôturer la carte ${formatCardNumber(card.number)}`}
        subtitle={`${card.fullName} · ${card.engraved ? "gravée" : "non gravée"} · solde ${formatCents(card.balanceCents)}`}
        backHref={`/cards/${card.id}`}
        backLabel="Retour à la fiche"
      />
      <fieldset className="flex flex-col gap-2.5">
        <legend className="mb-2.5 text-[15px] font-bold">Motif</legend>
        <div role="radiogroup" aria-label="Motif" className="flex flex-col gap-2.5">
          {MOTIVES.map((m) => (
            <button
              key={m.id}
              type="button"
              role="radio"
              aria-checked={motive === m.id}
              onClick={() => setMotive(m.id)}
              className={cn(
                "flex items-center gap-3 rounded-2xl bg-surface p-4 text-left",
                motive === m.id
                  ? "border-2 border-primary shadow-[0_0_0_3px_#E8EDFB]"
                  : "border-[1.5px] border-[#CDD2DB]",
              )}
            >
              <span
                className={cn(
                  "size-[22px] shrink-0 rounded-full",
                  motive === m.id ? "border-[7px] border-primary" : "border-2 border-[#9AA1AE]",
                )}
                aria-hidden
              />
              <span className="flex flex-col">
                <span className="text-base font-bold">{m.label}</span>
                <span className="text-[13px] text-muted-foreground">
                  {m.help(formatCents(returnRefundCents), card.engraved)}
                </span>
              </span>
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-2.5 text-[15px] font-bold">Solde de {formatCents(card.balanceCents)}</legend>
        <div role="radiogroup" aria-label="Destination du solde" className="grid grid-cols-2 gap-2">
          {(
            [
              ["refund", "Rembourser au détenteur"],
              ["unit", "Reverser à l'unité"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={destination === id}
              onClick={() => setDestination(id)}
              className={cn(
                "min-h-[52px] rounded-[14px] px-3 text-[15px] font-bold",
                destination === id
                  ? "border-2 border-primary bg-primary text-white"
                  : "border-[1.5px] border-[#CDD2DB] bg-surface",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </fieldset>
      <section
        className="flex flex-col gap-2.5 rounded-[20px] border border-border bg-surface p-4 text-[15px]"
        data-testid="close-summary"
      >
        {motive === "returned" && !card.engraved && (
          <div className="flex justify-between">
            <span>Reprise de la carte</span>
            <span className="font-semibold tabular-nums">{formatCents(t.reprise)}</span>
          </div>
        )}
        <div className="flex justify-between">
          <span>Solde remboursé</span>
          <span className="font-semibold tabular-nums">{formatCents(t.refund)}</span>
        </div>
        <div className="flex justify-between">
          <span>Reversé à l&apos;unité</span>
          <span className="font-semibold tabular-nums">{formatCents(t.toUnit)}</span>
        </div>
        <div className="h-px bg-border" />
        <div className="flex flex-col items-center gap-0.5 pt-1">
          <span className="text-[13px] font-semibold text-muted-foreground">À rendre en espèces</span>
          <span className="text-[40px] leading-tight font-extrabold tabular-nums" data-testid="close-total">
            {formatCents(t.total)}
          </span>
          {t.total > 0 && <span className="text-[13px] text-muted-foreground">{recipient}</span>}
        </div>
      </section>
      <div className="flex items-start gap-2.5 rounded-lg bg-primary-soft p-3.5 text-sm text-primary-strong">
        <Info className="mt-0.5 size-[18px] shrink-0" aria-hidden />
        <span>{fate}</span>
      </div>
      {error && (
        <p role="alert" className="text-sm font-semibold text-danger">
          {error}
        </p>
      )}
      <button
        type="button"
        onClick={confirm}
        disabled={pending}
        aria-busy={pending}
        className="mt-auto h-[58px] rounded-xl bg-primary text-[17px] font-bold text-white disabled:opacity-60"
      >
        {t.total > 0 ? `Confirmer · ${formatCents(t.total)} rendus` : "Confirmer la clôture"}
      </button>
    </div>
  );
}
