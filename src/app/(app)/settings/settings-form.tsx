"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { formatCents, parseEuroToCents } from "@/lib/money";
import { centsToInput } from "@/lib/product-display";
import type { Settings } from "@/lib/settings";
import { saveSettingsAction } from "./actions";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-[13px] font-bold tracking-[1px] text-muted-foreground uppercase">{title}</h2>
      <div className="overflow-hidden rounded-[18px] border border-border bg-surface">{children}</div>
    </section>
  );
}

function EuroRow({
  id,
  label,
  hint,
  value,
  onChange,
  prefix,
  last,
  error,
}: {
  id: string;
  label: string;
  hint: string;
  value: string;
  onChange: (v: string) => void;
  prefix?: string;
  last?: boolean;
  error?: boolean;
}) {
  return (
    <label htmlFor={id} className={`flex items-center gap-3 px-4 py-3.5 ${last ? "" : "border-b border-[#EEF0F4]"}`}>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-[15px] font-bold">{label}</span>
        <span className="text-[13px] text-muted-foreground">{hint}</span>
      </span>
      <span
        className={`flex h-12 w-[104px] max-w-[104px] shrink-0 items-center rounded-md border-[1.5px] px-3 ${error ? "border-danger" : "border-[#CDD2DB]"}`}
      >
        {prefix && <span className="mr-0.5 font-bold text-muted-foreground">{prefix}</span>}
        <input
          id={id}
          inputMode="decimal"
          size={6}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={error}
          className="w-full min-w-0 bg-transparent text-right text-[17px] font-bold tabular-nums outline-none"
        />
        <span className="ml-1 font-bold text-muted-foreground">€</span>
      </span>
    </label>
  );
}

function StepperRow({
  label,
  hint,
  value,
  unit,
  onChange,
  min,
  max,
  last,
}: {
  label: string;
  hint: string;
  value: number;
  unit: (n: number) => string;
  onChange: (n: number) => void;
  min: number;
  max: number;
  last?: boolean;
}) {
  return (
    <div
      className={`flex items-center gap-3 px-4 py-3.5 ${last ? "" : "border-b border-[#EEF0F4]"}`}
      role="group"
      aria-label={label}
    >
      <span className="flex flex-1 flex-col gap-0.5">
        <span className="text-[15px] font-bold">{label}</span>
        <span className="text-[13px] text-muted-foreground">{hint}</span>
      </span>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          aria-label={`Diminuer : ${label}`}
          disabled={value <= min}
          onClick={() => onChange(value - 1)}
          className="size-11 rounded-md border-[1.5px] border-[#CDD2DB] bg-surface text-xl font-bold disabled:opacity-40"
        >
          −
        </button>
        <span
          className="w-[72px] text-center text-base font-extrabold whitespace-nowrap tabular-nums"
          aria-live="polite"
        >
          {unit(value)}
        </span>
        <button
          type="button"
          aria-label={`Augmenter : ${label}`}
          disabled={value >= max}
          onClick={() => onChange(value + 1)}
          className="size-11 rounded-md bg-primary-soft text-xl font-bold text-primary-strong disabled:opacity-40"
        >
          +
        </button>
      </div>
    </div>
  );
}

const years = (n: number) => (n > 1 ? `${n} ans` : `${n} an`);
const months = (n: number) => `${n} mois`;

/** Paramètres de l'application (maquette Parametres) — tous lus dans `settings`, jamais codés en dur. */
export function SettingsForm({ initial }: { initial: Settings }) {
  const router = useRouter();
  const [card, setCard] = useState(centsToInput(initial.card_price_cents));
  const [engraving, setEngraving] = useState(centsToInput(initial.engraving_price_cents));
  const [cost, setCost] = useState(centsToInput(initial.card_cost_cents));
  const [refund, setRefund] = useState(centsToInput(initial.return_refund_cents));
  const [expiryYears, setExpiryYears] = useState(Math.max(1, Math.round(initial.expiry_months / 12)));
  const [alertMonths, setAlertMonths] = useState(initial.expiry_alert_months);
  const [dormant, setDormant] = useState(initial.dormant_months);
  const [lowStock, setLowStock] = useState(initial.low_stock_threshold);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();

  const cardCents = parseEuroToCents(card);
  const engravingCents = parseEuroToCents(engraving);
  const costCents = parseEuroToCents(cost);
  const refundCents = parseEuroToCents(refund);

  function save() {
    setError(undefined);
    if (cardCents === null || engravingCents === null || costCents === null || refundCents === null) {
      setError("Montant invalide : utilisez par exemple 3,00.");
      return;
    }
    start(async () => {
      const res = await saveSettingsAction({
        card_price_cents: cardCents,
        engraving_price_cents: engravingCents,
        card_cost_cents: costCents,
        return_refund_cents: refundCents,
        expiry_months: expiryYears * 12,
        expiry_alert_months: alertMonths,
        dormant_months: dormant,
        low_stock_threshold: lowStock,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      toast.success("Paramètres enregistrés");
      router.refresh();
    });
  }

  return (
    <form
      className="flex flex-col gap-4"
      data-testid="settings-form"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <Section title="Vente des cartes">
        <EuroRow
          id="card_price"
          label="Prix de la carte"
          hint="Carte en bois avec numéro gravé"
          value={card}
          onChange={setCard}
          error={cardCents === null}
        />
        <EuroRow
          id="engraving_price"
          label="Option gravure"
          hint="Nom et/ou totem du jeune"
          value={engraving}
          onChange={setEngraving}
          prefix="+"
          error={engravingCents === null}
        />
        <div
          className="flex justify-between bg-primary-soft px-4 py-3 text-sm font-semibold text-primary-strong"
          data-testid="engraved-total"
        >
          <span>Carte gravée</span>
          <span className="tabular-nums">
            {cardCents !== null && engravingCents !== null
              ? `${formatCents(cardCents + engravingCents)} au total`
              : "—"}
          </span>
        </div>
        <EuroRow
          id="card_cost"
          label="Coût d'achat d'une carte"
          hint="Carte en bois vierge + puce NFC, payée par l'unité"
          value={cost}
          onChange={setCost}
          error={costCents === null}
        />
        <div
          className="flex items-center justify-between gap-3 bg-success-soft px-4 py-3 text-sm font-semibold text-[#14593A]"
          data-testid="card-margin"
        >
          <span className="min-w-0">Marge par carte vendue</span>
          <span className="shrink-0 text-right whitespace-nowrap tabular-nums">
            {cardCents !== null && costCents !== null
              ? `${formatCents(cardCents - costCents)}${engravingCents !== null ? ` · gravée ${formatCents(cardCents + engravingCents - costCents)}` : ""}`
              : "—"}
          </span>
        </div>
      </Section>

      <Section title="Retour d'une carte">
        <EuroRow
          id="return_refund"
          label="Montant rendu"
          hint="Rendu au détenteur quand il rapporte sa carte"
          value={refund}
          onChange={setRefund}
          last
          error={refundCents === null}
        />
      </Section>

      <Section title="Péremption">
        <StepperRow
          label="Expiration après"
          hint="sans aucune transaction"
          value={expiryYears}
          unit={years}
          onChange={setExpiryYears}
          min={1}
          max={10}
        />
        <StepperRow
          label="Alerte admins"
          hint="avant l'expiration"
          value={alertMonths}
          unit={months}
          onChange={setAlertMonths}
          min={0}
          max={12}
        />
        <p className="px-4 py-3 text-[13px] leading-normal text-muted-foreground">
          Une carte expirée passe en statut « expirée » et son solde est reversé à l&apos;unité. L&apos;alerte laisse le
          temps de contacter la famille.
        </p>
      </Section>

      <Section title="Tableau de bord">
        <StepperRow
          label="Argent dormant"
          hint="Soldes sans activité depuis plus de"
          value={dormant}
          unit={months}
          onChange={setDormant}
          min={1}
          max={60}
          last
        />
      </Section>

      <Section title="Stock des produits">
        <StepperRow
          label="Alerte stock bas"
          hint="Produit suivi signalé à partir de cette quantité (0 = jamais)"
          value={lowStock}
          unit={(n) => (n === 0 ? "—" : `≤ ${n}`)}
          onChange={setLowStock}
          min={0}
          max={100}
          last
        />
      </Section>

      {error && (
        <p role="alert" className="text-sm font-medium text-danger">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="h-[58px] rounded-xl bg-primary text-[17px] font-bold text-white disabled:opacity-60"
      >
        Enregistrer les paramètres
      </button>
    </form>
  );
}
