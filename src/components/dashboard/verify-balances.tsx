"use client";

import { CircleCheck, TriangleAlert } from "lucide-react";
import { useState, useTransition } from "react";
import { verifyBalancesAction } from "@/app/(app)/dashboard/actions";
import { formatCardNumber } from "@/components/wood-card";
import { formatCents } from "@/lib/money";

/** Bouton « Vérifier les soldes » + rapport des écarts (cache `cards.balance_cents` vs journal). */
export function VerifyBalances() {
  const [pending, start] = useTransition();
  const [report, setReport] = useState<Awaited<ReturnType<typeof verifyBalancesAction>> | null>(null);
  return (
    <section className="flex flex-col gap-3 rounded-[18px] border border-border bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col">
          <h2 className="text-base font-bold">Cohérence des soldes</h2>
          <span className="text-[13px] text-muted-foreground">
            Recalcule chaque solde depuis le journal des transactions.
          </span>
        </div>
        <button
          type="button"
          onClick={() => start(async () => setReport(await verifyBalancesAction()))}
          disabled={pending}
          aria-busy={pending}
          className="h-11 rounded-xl border-[1.5px] border-[#CDD2DB] bg-surface px-4 text-sm font-semibold disabled:opacity-60"
        >
          {pending ? "Vérification…" : "Vérifier les soldes"}
        </button>
      </div>
      {report && !report.ok && (
        <p role="alert" className="text-sm font-semibold text-danger">
          {report.error}
        </p>
      )}
      {report?.ok && report.data.discrepancies.length === 0 && (
        <p role="status" className="flex items-center gap-2 text-sm font-semibold text-success">
          <CircleCheck className="size-[18px]" aria-hidden />
          {report.data.checked} cartes vérifiées : aucun écart.
        </p>
      )}
      {report?.ok && report.data.discrepancies.length > 0 && (
        <div role="alert" className="flex flex-col gap-2 rounded-lg bg-danger-soft p-3 text-sm text-[#7A1A12]">
          <b className="flex items-center gap-2">
            <TriangleAlert className="size-[18px]" aria-hidden />
            {report.data.discrepancies.length} écart(s) sur {report.data.checked} cartes
          </b>
          <ul className="flex flex-col gap-1 tabular-nums">
            {report.data.discrepancies.map((d) => (
              <li key={d.cardId}>
                {formatCardNumber(d.number)} : cache {formatCents(d.cachedCents)}, journal {formatCents(d.journalCents)}
              </li>
            ))}
          </ul>
          <span>Corrigez par un ajustement sur la fiche de la carte.</span>
        </div>
      )}
    </section>
  );
}
