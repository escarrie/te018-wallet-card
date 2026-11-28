"use client";

import { useState } from "react";
import { BalancePreview } from "@/components/amount-display";
import { CardNumberSearch } from "@/components/card-number-search";
import { ChoiceCard } from "@/components/choice-card";
import { keypadDisplay, NumericKeypad, QuickAmounts } from "@/components/numeric-keypad";
import { keypadEntryToCents } from "@/lib/money";

export function InteractiveShowcase() {
  const [entry, setEntry] = useState("10");
  const [choice, setChoice] = useState<"std" | "eng">("eng");
  const [reason, setReason] = useState("lost");
  const [searched, setSearched] = useState<number | null>(null);
  const cents = keypadEntryToCents(entry);
  return (
    <div className="flex flex-col gap-4 md:grid">
      <div className="flex flex-col gap-4">
        <div className="flex flex-col items-center">
          <span className="text-[13px] font-semibold text-muted-foreground">Montant à recharger</span>
          <span className="text-[56px] leading-[1.05] font-extrabold text-primary-strong tabular">
            +{keypadDisplay(entry)} €
          </span>
        </div>
        <QuickAmounts onPick={(c) => setEntry(String(c / 100))} />
        <BalancePreview beforeCents={1350} afterCents={1350 + cents} tone="credit" />
        <BalancePreview beforeCents={1350} afterCents={1350 - cents - 1000} />
        <NumericKeypad value={entry} onChange={setEntry} />
      </div>
      <div className="flex flex-col gap-4">
        <div role="radiogroup" aria-label="Type de carte" className="flex flex-col gap-2.5">
          <ChoiceCard
            checked={choice === "std"}
            onSelect={() => setChoice("std")}
            title="Carte standard"
            description="Numéro gravé #057 uniquement"
            aside="3,00 €"
          />
          <ChoiceCard
            checked={choice === "eng"}
            onSelect={() => setChoice("eng")}
            title="Carte gravée"
            description="+ nom et/ou totem · 3 € + 2 €"
            aside="5,00 €"
          />
        </div>
        <div role="radiogroup" aria-label="Motif" className="flex flex-col gap-2">
          {[
            ["lost", "Perdue"],
            ["stolen", "Volée"],
            ["other", "Autre"],
          ].map(([v, l]) => (
            <ChoiceCard key={v} compact tone="danger" checked={reason === v} onSelect={() => setReason(v)} title={l} />
          ))}
        </div>
        <CardNumberSearch onSearch={setSearched} />
        {searched !== null && <p>Recherche : #{searched}</p>}
      </div>
    </div>
  );
}
