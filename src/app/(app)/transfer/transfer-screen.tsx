"use client";

import { ArrowDown, Check, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { AppHeader } from "@/components/app-header";
import { CardNumberSearch } from "@/components/card-number-search";
import { ScreenLayout } from "@/components/context-panel";
import { keypadDisplay, NumericKeypad } from "@/components/numeric-keypad";
import { SuccessAction, SuccessScreen, SuccessSecondaryAction } from "@/components/states";
import { formatCardNumber } from "@/components/wood-card";
import { useCardScanner } from "@/hooks/use-card-scanner";
import { STATUS_LABELS_SHORT } from "@/lib/card-status";
import { formatCents, keypadEntryToCents } from "@/lib/money";
import { cn } from "@/lib/utils";
import { uuidv4 } from "@/lib/uuid";
import { lookupCardAction, type TransferCard, transferAction } from "./actions";

const STEPS = ["Carte source", "Carte destination", "Montant"];

/** Valide une carte pour un rôle : source active ou bloquée avec un solde, destination active et différente. */
export function transferCardError(
  role: "source" | "destination",
  card: TransferCard,
  other: TransferCard | null,
): string | null {
  if (role === "source") {
    if (card.status !== "active" && card.status !== "blocked") return "La carte source doit être active ou bloquée.";
    if (card.balanceCents <= 0) return "Cette carte n'a pas de solde à transférer.";
  } else if (card.status !== "active") return "La carte de destination doit être active.";
  if (other && other.id === card.id) return "La carte source et la carte de destination doivent être différentes.";
  return null;
}

/** Transfert gratuit entre deux cartes (maquettes Transfert1 / Transfert2). */
export function TransferScreen({
  initialFrom,
  initialTo,
}: {
  initialFrom: TransferCard | null;
  initialTo: TransferCard | null;
}) {
  const router = useRouter();
  const [from, setFrom] = useState<TransferCard | null>(initialFrom);
  const [to, setTo] = useState<TransferCard | null>(
    initialFrom && initialTo && !transferCardError("destination", initialTo, initialFrom) ? initialTo : null,
  );
  const [all, setAll] = useState(true);
  const [entry, setEntry] = useState("");
  const [error, setError] = useState<string>();
  const [done, setDone] = useState<{ amountCents: number; fromBalanceCents: number; toBalanceCents: number } | null>(
    null,
  );
  const [pending, start] = useTransition();
  const [opId] = useState(() => uuidv4());

  const step = !from ? 1 : !to ? 2 : 3;
  const amount = from ? (all ? from.balanceCents : keypadEntryToCents(entry)) : 0;
  const tooMuch = !!from && amount > from.balanceCents;
  const canConfirm = step === 3 && amount > 0 && !tooMuch && !pending;

  function confirm() {
    if (!from || !to || !canConfirm) return;
    setError(undefined);
    start(async () => {
      const res = await transferAction({ fromCardId: from.id, toCardId: to.id, amount: all ? "all" : amount, opId });
      if (!res.ok) return setError(res.error);
      setDone(res.data);
      router.refresh();
    });
  }

  const back = () => {
    setError(undefined);
    if (step === 3) setTo(null);
    else if (step === 2 && !initialFrom) setFrom(null);
  };

  const context = {
    kicker: "Transfert",
    title: "Transfert entre cartes",
    subtitle: "Gratuit. La source peut être active ou bloquée, la destination doit être active.",
    steps: STEPS,
    current: done ? 4 : step,
    card: from
      ? {
          number: from.number,
          name: from.fullName,
          balance: formatCents(done ? done.fromBalanceCents : from.balanceCents),
          status: STATUS_LABELS_SHORT[from.status],
        }
      : undefined,
    note: "Le montant transféré ne peut pas dépasser le solde de la carte source.",
    tone: done ? ("success" as const) : ("info" as const),
  };

  if (done && from && to) {
    return (
      <ScreenLayout context={context}>
        <SuccessScreen
          title="Transfert effectué"
          amount={formatCents(done.amountCents)}
          detail={`De la carte ${formatCardNumber(from.number)} vers la carte ${formatCardNumber(to.number)}.`}
          actions={
            <>
              <SuccessAction href={`/cards/${to.id}`}>Ouvrir la carte {formatCardNumber(to.number)}</SuccessAction>
              <SuccessSecondaryAction href="/">Accueil</SuccessSecondaryAction>
            </>
          }
        >
          <div className="flex flex-col gap-2 text-[15px]">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Solde {formatCardNumber(from.number)}</span>
              <b className="tabular-nums">{formatCents(done.fromBalanceCents)}</b>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Solde {formatCardNumber(to.number)}</span>
              <b className="text-success tabular-nums" data-testid="new-balance">
                {formatCents(done.toBalanceCents)}
              </b>
            </div>
          </div>
        </SuccessScreen>
      </ScreenLayout>
    );
  }

  return (
    <ScreenLayout context={context}>
      <main
        className="mx-auto flex w-full max-w-[480px] flex-1 flex-col gap-4 px-5 pt-4 pb-6 md:max-w-[680px] md:px-8 md:pt-6"
        data-testid="transfer-screen"
        data-step={step}
      >
        <AppHeader
          title="Transfert entre cartes"
          backHref={
            step === 1 || (step === 2 && initialFrom) ? (initialFrom ? `/cards/${initialFrom.id}` : "/") : undefined
          }
          onBack={step === 3 || (step === 2 && !initialFrom) ? back : undefined}
          backLabel="Annuler le transfert"
        />
        <ol className="grid grid-cols-3 gap-2" aria-label="Étapes du transfert">
          {STEPS.map((label, i) => {
            const n = i + 1;
            return (
              <li
                key={label}
                aria-current={n === step ? "step" : undefined}
                className={cn(
                  "flex flex-col gap-1.5 text-[13px] font-semibold",
                  n <= step ? "text-primary-strong" : "text-muted-foreground",
                )}
              >
                <span
                  className={cn(
                    "h-1.5 rounded-[3px]",
                    n < step ? "bg-success" : n === step ? "bg-primary" : "bg-[#DCE1EA]",
                  )}
                />
                {n}. {n === 1 ? "Source" : n === 2 ? "Destination" : "Montant"}
                {n < step ? " ✓" : ""}
              </li>
            );
          })}
        </ol>

        {from && step < 3 && <CardSummary role="Carte source" card={from} />}
        {step === 1 && (
          <CardPicker
            key="src"
            title="Scannez la carte source"
            hint="La carte dont le solde sera transféré"
            onPick={(c) => setFrom(c)}
            validate={(c) => transferCardError("source", c, to)}
          />
        )}
        {step === 2 && (
          <CardPicker
            key="dst"
            title="Scannez la carte destination"
            hint="La carte qui recevra le solde"
            onPick={(c) => setTo(c)}
            validate={(c) => transferCardError("destination", c, from)}
          />
        )}

        {step === 3 && from && to && (
          <>
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 text-[15px] font-bold">Montant à transférer</legend>
              <div role="radiogroup" aria-label="Montant à transférer" className="grid grid-cols-2 gap-2">
                <AmountChoice
                  checked={all}
                  onSelect={() => setAll(true)}
                  label="Tout le solde"
                  value={formatCents(from.balanceCents)}
                />
                <AmountChoice
                  checked={!all}
                  onSelect={() => setAll(false)}
                  label="Autre montant"
                  value={all ? "…" : keypadDisplay(entry)}
                />
              </div>
            </fieldset>
            {!all && <NumericKeypad value={entry} onChange={setEntry} />}
            {tooMuch && (
              <p role="alert" className="-mt-1 text-sm font-semibold text-danger">
                Montant supérieur au solde de la carte source.
              </p>
            )}
            <section
              aria-label="Récapitulatif"
              className="flex flex-col gap-2 rounded-[20px] border border-border bg-surface p-4"
            >
              <RecapRow
                label={`Source · ${from.firstName ?? "—"}`}
                card={from}
                before={from.balanceCents}
                after={from.balanceCents - (tooMuch ? 0 : amount)}
              />
              <div className="flex items-center gap-2 pl-5 text-sm font-bold text-primary">
                <ArrowDown className="size-[18px]" aria-hidden />
                <span data-testid="transfer-amount">{formatCents(tooMuch ? 0 : amount)}</span>
              </div>
              <RecapRow
                label={`Destination · ${to.firstName ?? "—"}`}
                card={to}
                before={to.balanceCents}
                after={to.balanceCents + (tooMuch ? 0 : amount)}
              />
            </section>
            <p className="text-sm text-muted-foreground">
              Transfert gratuit.
              {from.status === "blocked" ? ` La carte ${formatCardNumber(from.number)} reste bloquée.` : ""}
            </p>
          </>
        )}
        {error && (
          <p role="alert" className="text-sm font-semibold text-danger">
            {error}
          </p>
        )}
        {step === 3 && (
          <button
            type="button"
            disabled={!canConfirm}
            aria-busy={pending}
            onClick={confirm}
            className="mt-auto h-[58px] rounded-xl bg-primary text-[17px] font-bold text-white disabled:bg-border disabled:text-[#6B7280]"
          >
            Confirmer le transfert de {formatCents(tooMuch ? 0 : amount)}
          </button>
        )}
      </main>
    </ScreenLayout>
  );
}

function CardSummary({ role, card }: { role: string; card: TransferCard }) {
  return (
    <section
      className="flex items-center gap-3.5 rounded-[20px] border border-border bg-surface p-4"
      data-testid="transfer-source"
    >
      <span
        aria-hidden
        className="flex h-[42px] w-16 shrink-0 items-center justify-center rounded-[9px] border-2 border-wood-border bg-wood text-[15px] font-extrabold text-wood-ink"
      >
        {formatCardNumber(card.number)}
      </span>
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="text-xs font-semibold text-muted-foreground">{role}</span>
        <span className="truncate font-bold">
          {formatCardNumber(card.number)} · {card.firstName ?? "Aucun détenteur"}
        </span>
        <span
          className={cn(
            "text-[13px] font-semibold",
            card.status === "blocked" ? "text-danger" : "text-muted-foreground",
          )}
        >
          {STATUS_LABELS_SHORT[card.status]}
        </span>
      </div>
      <div className="flex flex-col items-end">
        <span className="text-xs text-muted-foreground">Solde</span>
        <span className="text-xl font-extrabold tabular-nums">{formatCents(card.balanceCents)}</span>
      </div>
    </section>
  );
}

function CardPicker({
  title,
  hint,
  onPick,
  validate,
}: {
  title: string;
  hint: string;
  onPick: (c: TransferCard) => void;
  validate: (c: TransferCard) => string | null;
}) {
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const handle = (q: Parameters<typeof lookupCardAction>[0]) =>
    start(async () => {
      const card = await lookupCardAction(q);
      if (!card) return setError("Carte inconnue.");
      const err = validate(card);
      if (err) return setError(err);
      setError(undefined);
      onPick(card);
    });
  useCardScanner({
    enabled: !pending,
    onScan: (rawUid, source) => handle({ rawUid, source: source === "webnfc" ? "webnfc" : "keyboard" }),
  });
  return (
    <>
      <div className="flex items-center gap-4 rounded-3xl bg-primary-strong p-5 text-white">
        <div className="relative flex size-[84px] shrink-0 items-center justify-center" aria-hidden>
          <span className="absolute inset-0 animate-scan-ring rounded-full border-2 border-[#9DB2EE]" />
          <span className="absolute inset-0 animate-scan-ring rounded-full border-2 border-[#9DB2EE] [animation-delay:1.2s]" />
          <span className="h-[34px] w-[54px] rounded-md border-2 border-wood-border bg-wood" />
        </div>
        <div className="flex flex-col gap-1">
          <span className="text-lg font-extrabold">{pending ? "Recherche…" : title}</span>
          <span className="text-sm text-on-primary-muted">{hint}</span>
        </div>
      </div>
      {error && (
        <p
          role="alert"
          className="flex items-center gap-2 rounded-lg bg-danger-soft p-3 text-sm font-semibold text-danger"
        >
          <X className="size-[18px]" aria-hidden />
          {error}
        </p>
      )}
      <CardNumberSearch
        label="Saisir le numéro à la main"
        buttonLabel="Choisir"
        onSearch={(number) => handle({ number })}
      />
    </>
  );
}

function AmountChoice({
  checked,
  onSelect,
  label,
  value,
}: {
  checked: boolean;
  onSelect: () => void;
  label: string;
  value: string;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={checked}
      onClick={onSelect}
      className={cn(
        "flex flex-col items-start gap-0.5 rounded-[14px] p-3.5 text-left",
        checked ? "border-2 border-primary bg-primary-soft" : "border-[1.5px] border-[#CDD2DB] bg-surface",
      )}
    >
      <span className="flex items-center gap-1.5 text-sm font-semibold">
        {checked && <Check className="size-4 text-primary" strokeWidth={3} aria-hidden />}
        {label}
      </span>
      <span className="text-xl font-extrabold tabular-nums">{value}</span>
    </button>
  );
}

function RecapRow({
  label,
  card,
  before,
  after,
}: {
  label: string;
  card: TransferCard;
  before: number;
  after: number;
}) {
  return (
    <div className="flex items-center gap-3">
      <span className="flex h-[34px] w-[52px] shrink-0 items-center justify-center rounded-[7px] border-2 border-wood-border bg-wood text-xs font-extrabold text-wood-ink">
        {formatCardNumber(card.number)}
      </span>
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-sm font-bold">{label}</span>
        <span className="text-xs text-muted-foreground">{STATUS_LABELS_SHORT[card.status]}</span>
      </div>
      <div className="flex items-center gap-1.5 text-sm tabular-nums">
        <span className="text-muted-foreground line-through decoration-1">{formatCents(before)}</span>
        <span>→</span>
        <b>{formatCents(after)}</b>
      </div>
    </div>
  );
}
