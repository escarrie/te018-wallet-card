"use client";

import { Check, CircleCheck, ScanLine, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { AppHeader } from "@/components/app-header";
import { ScreenLayout } from "@/components/context-panel";
import { SuccessAction, SuccessScreen, SuccessSecondaryAction } from "@/components/states";
import { formatCardNumber, WoodCard } from "@/components/wood-card";
import { useCardScanner } from "@/hooks/use-card-scanner";
import { LOST_STEPS } from "@/lib/card-lifecycle";
import { formatCents } from "@/lib/money";
import { formatUidForDisplay } from "@/lib/uid";
import { cn } from "@/lib/utils";
import { uuidv4 } from "@/lib/uuid";
import { checkNumberAction, checkTagAction } from "../../new/actions";
import { replaceCardAction } from "../actions";

interface OldCard {
  id: string;
  number: number;
  fullName: string;
  shortName: string | null;
  engravingName: string;
  holder: string;
  balanceCents: number;
  reason: string;
}

const input =
  "h-12 w-full min-w-0 rounded-[14px] border-[1.5px] border-[#CDD2DB] bg-surface px-3.5 text-base outline-none focus:border-2 focus:border-primary";

/** Remplacement d'une carte perdue (maquette CartePerdue) : nouvelle carte au prix normal + transfert gratuit, une seule opération. */
export function ReplaceScreen({
  card,
  prices,
  suggestedNumber,
}: {
  card: OldCard;
  prices: { cardPriceCents: number; engravingPriceCents: number };
  suggestedNumber: number;
}) {
  const router = useRouter();
  const [phase, setPhase] = useState<"choose" | "scan" | "confirm">("choose");
  const [engraved, setEngraved] = useState(false);
  const [engravingText, setEngravingText] = useState(card.engravingName.slice(0, 20));
  const [uid, setUid] = useState<string | null>(null);
  const [number, setNumber] = useState(String(suggestedNumber).padStart(3, "0"));
  const [available, setAvailable] = useState<{ n: number; ok: boolean } | null>(null);
  const [scanError, setScanError] = useState<string>();
  const [cash, setCash] = useState(false);
  const [error, setError] = useState<string>();
  const [done, setDone] = useState<{
    newCardId: string;
    newNumber: number;
    balanceCents: number;
    totalCashCents: number;
  } | null>(null);
  const [pending, start] = useTransition();
  const [opId] = useState(() => uuidv4());

  const price = prices.cardPriceCents + (engraved ? prices.engravingPriceCents : 0);
  const n = Number(number);
  const numberOk = Number.isInteger(n) && n > 0 && available?.n === n && available.ok;

  useCardScanner({
    enabled: phase === "scan" && !pending,
    onScan: (raw, source) =>
      start(async () => {
        const res = await checkTagAction(raw, source);
        if (res.kind === "new") {
          setUid(res.uid);
          setScanError(undefined);
          setPhase("confirm");
        } else if (res.kind === "invalid") setScanError("Lecture invalide : rapprochez à nouveau la carte.");
        else setScanError(`Ce tag est déjà la carte ${formatCardNumber(res.number)} : utilisez un tag vierge.`);
      }),
  });

  useEffect(() => {
    if (phase !== "confirm" || !(Number.isInteger(n) && n > 0)) return;
    let alive = true;
    const t = window.setTimeout(async () => {
      const r = await checkNumberAction(n);
      if (alive) setAvailable({ n, ok: r.available });
    }, 250);
    return () => {
      alive = false;
      window.clearTimeout(t);
    };
  }, [n, phase]);

  function confirm() {
    if (!uid) return;
    setError(undefined);
    start(async () => {
      const res = await replaceCardAction({
        oldCardId: card.id,
        uid,
        number: n,
        engraved,
        engravingText: engraved ? engravingText : undefined,
        opId,
      });
      if (!res.ok) return setError(res.error);
      setDone(res.data);
      router.refresh();
    });
  }

  const context = {
    kicker: "Carte perdue",
    title: done
      ? "Carte remplacée"
      : phase === "choose"
        ? "Vendre une nouvelle carte"
        : phase === "scan"
          ? "Scanner la nouvelle carte"
          : "Transférer le solde",
    steps: LOST_STEPS,
    current: done ? 5 : phase === "choose" ? 2 : phase === "scan" ? 3 : 4,
    card: {
      number: card.number,
      name: card.fullName,
      balance: formatCents(done ? 0 : card.balanceCents),
      status: `Bloquée · ${card.reason.toLowerCase()}`,
    },
    note: "Transfert gratuit. L'ancienne carte reste bloquée.",
    tone: done ? ("success" as const) : ("info" as const),
  };

  if (done) {
    return (
      <ScreenLayout context={context}>
        <SuccessScreen
          title={`Carte ${formatCardNumber(done.newNumber)} remise à ${card.shortName ?? card.fullName}`}
          detail={`${formatCents(done.totalCashCents)} encaissés. Solde transféré gratuitement, la carte ${formatCardNumber(card.number)} reste bloquée.`}
          actions={
            <>
              <SuccessAction href={`/cards/${done.newCardId}`}>Ouvrir la nouvelle carte</SuccessAction>
              <SuccessSecondaryAction href="/">Accueil</SuccessSecondaryAction>
            </>
          }
        >
          <div className="flex items-baseline justify-between">
            <span className="text-muted-foreground">Solde de la nouvelle carte</span>
            <span className="text-[26px] font-extrabold text-success tabular-nums" data-testid="new-balance">
              {formatCents(done.balanceCents)}
            </span>
          </div>
        </SuccessScreen>
      </ScreenLayout>
    );
  }

  return (
    <ScreenLayout context={context}>
      <main
        className="mx-auto flex w-full max-w-[480px] flex-1 flex-col gap-4 px-5 pt-4 pb-6 md:max-w-[680px] md:px-8 md:pt-6"
        data-testid="replace-screen"
        data-phase={phase}
      >
        <AppHeader
          title="Remplacer une carte perdue"
          subtitle={card.holder}
          backHref={phase === "choose" ? `/cards/${card.id}/blocked` : undefined}
          onBack={phase === "choose" ? undefined : () => setPhase(phase === "confirm" ? "scan" : "choose")}
          backLabel="Retour"
        />
        <ol className="flex flex-col gap-2.5">
          <Step
            state="done"
            title={`Carte ${formatCardNumber(card.number)} bloquée`}
            detail={`${card.reason} · solde conservé ${formatCents(card.balanceCents)}`}
          />
          <Step
            state={phase === "choose" ? "current" : "done"}
            index={2}
            title="Vendre une nouvelle carte"
            detail="Prix normal. Les infos du jeune et du parent sont reprises."
          >
            {phase === "choose" && (
              <div className="mt-3 flex flex-col gap-2.5">
                <div role="radiogroup" aria-label="Type de carte" className="grid grid-cols-2 gap-2">
                  {[false, true].map((eng) => (
                    <button
                      key={String(eng)}
                      type="button"
                      role="radio"
                      aria-checked={engraved === eng}
                      onClick={() => setEngraved(eng)}
                      className={cn(
                        "flex h-[60px] flex-col items-center justify-center rounded-[14px] text-[15px] leading-tight font-bold",
                        engraved === eng
                          ? "border-2 border-primary bg-primary text-white"
                          : "border-[1.5px] border-[#CDD2DB] bg-surface",
                      )}
                    >
                      {eng ? "Gravée" : "Standard"}
                      <span className="font-semibold tabular-nums">
                        {formatCents(prices.cardPriceCents + (eng ? prices.engravingPriceCents : 0))}
                      </span>
                    </button>
                  ))}
                </div>
                {engraved && (
                  <label className="flex flex-col gap-1.5 text-sm font-bold">
                    Texte à graver
                    <input
                      value={engravingText}
                      maxLength={20}
                      onChange={(e) => setEngravingText(e.target.value)}
                      className={input}
                      data-scanner-ignore
                    />
                  </label>
                )}
              </div>
            )}
          </Step>
          <Step
            state={phase === "confirm" ? "current" : "todo"}
            index={3}
            title="Transfert du solde"
            detail={`${formatCents(card.balanceCents)} vers la nouvelle carte`}
            badge="Gratuit"
          />
        </ol>

        {phase === "scan" && (
          <div className="flex flex-col items-center gap-4 rounded-3xl bg-primary-strong px-5 py-7 text-center text-white">
            <div className="relative flex size-[150px] items-center justify-center" aria-hidden>
              <span className="absolute inset-0 animate-scan-ring rounded-full border-2 border-[#9DB2EE]" />
              <span className="flex h-[64px] w-[100px] animate-bob items-center justify-center rounded-xl border-2 border-dashed border-wood-border bg-wood text-sm font-extrabold text-wood-ink">
                Tag vierge
              </span>
            </div>
            <h2 className="text-[22px] font-extrabold">{pending ? "Vérification…" : "Approchez la nouvelle carte"}</h2>
            {scanError && (
              <p role="alert" className="rounded-md bg-white px-3 py-2 text-sm font-semibold text-danger">
                {scanError}
              </p>
            )}
          </div>
        )}

        {phase === "confirm" && uid && (
          <section className="flex flex-col gap-3 rounded-[20px] border border-border bg-surface p-4">
            <span className="flex items-center gap-2 text-sm font-semibold text-success">
              <Check className="size-[18px]" strokeWidth={3} aria-hidden />
              Tag vierge ·{" "}
              <span className="font-mono text-xs text-muted-foreground">UID {formatUidForDisplay(uid)}</span>
            </span>
            <label className="flex flex-col gap-1.5 text-sm font-bold">
              Numéro gravé sur la nouvelle carte
              <input
                value={number}
                inputMode="numeric"
                onChange={(e) => setNumber(e.target.value.replace(/\D/g, "").slice(0, 6))}
                className={cn(input, "text-xl font-extrabold tabular-nums")}
                data-scanner-ignore
              />
            </label>
            {available?.n === n && (
              <span
                aria-live="polite"
                className={cn(
                  "flex items-center gap-1.5 text-sm font-semibold",
                  available.ok ? "text-success" : "text-danger",
                )}
              >
                {available.ok ? (
                  <CircleCheck className="size-[18px]" aria-hidden />
                ) : (
                  <X className="size-[18px]" aria-hidden />
                )}
                {available.ok ? "Numéro disponible" : "Numéro déjà utilisé par une autre carte"}
              </span>
            )}
            <div className="flex items-center gap-3 pt-1">
              <WoodCard number={n || null} text={engraved ? engravingText : null} size="sm" />
              <span className="text-[13px] text-muted-foreground">Nouvelle carte de {card.fullName}</span>
            </div>
          </section>
        )}

        <section className="flex items-center justify-between gap-3 rounded-[20px] bg-surface p-4">
          <div className="flex flex-col">
            <span className="text-sm font-semibold text-muted-foreground">À encaisser en espèces</span>
            <span className="text-[13px] text-muted-foreground">
              Solde de la nouvelle carte : <b className="text-foreground">{formatCents(card.balanceCents)}</b>
            </span>
          </div>
          <span className="text-[34px] font-extrabold tabular-nums" data-testid="replace-total">
            {formatCents(price)}
          </span>
        </section>

        {phase === "confirm" && (
          <label className="flex min-h-14 cursor-pointer items-center gap-3 rounded-2xl border-[1.5px] border-[#CDD2DB] bg-surface px-4 text-[15px] font-semibold">
            <input
              type="checkbox"
              checked={cash}
              onChange={(e) => setCash(e.target.checked)}
              className="size-6 accent-primary"
            />
            J&apos;ai reçu {formatCents(price)} en espèces
          </label>
        )}
        {error && (
          <p role="alert" className="text-sm font-semibold text-danger">
            {error}
          </p>
        )}
        <div className="mt-auto">
          {phase === "choose" && (
            <button
              type="button"
              disabled={engraved && !engravingText.trim()}
              onClick={() => setPhase("scan")}
              className="flex h-[58px] w-full items-center justify-center gap-2 rounded-xl bg-primary text-[17px] font-bold text-white disabled:opacity-50"
            >
              <ScanLine className="size-5" aria-hidden />
              Scanner la nouvelle carte
            </button>
          )}
          {phase === "confirm" && (
            <button
              type="button"
              disabled={!cash || !numberOk || pending}
              aria-busy={pending}
              onClick={confirm}
              className="h-[58px] w-full rounded-xl bg-primary text-[17px] font-bold text-white disabled:bg-border disabled:text-[#6B7280]"
            >
              Valider et transférer {formatCents(card.balanceCents)}
            </button>
          )}
        </div>
      </main>
    </ScreenLayout>
  );
}

function Step({
  state,
  index,
  title,
  detail,
  badge,
  children,
}: {
  state: "done" | "current" | "todo";
  index?: number;
  title: string;
  detail: string;
  badge?: string;
  children?: React.ReactNode;
}) {
  return (
    <li
      className={cn(
        "flex gap-3 rounded-[18px] border bg-surface p-3.5",
        state === "current" ? "border-2 border-primary" : "border-border",
      )}
    >
      <span
        className={cn(
          "flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-extrabold",
          state === "done"
            ? "bg-success text-white"
            : state === "current"
              ? "bg-primary text-white"
              : "bg-muted text-muted-foreground",
        )}
      >
        {state === "done" ? <Check className="size-4" strokeWidth={3} aria-hidden /> : index}
      </span>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-col">
            <span className="font-bold">{title}</span>
            <span className="text-[13px] text-muted-foreground">{detail}</span>
          </div>
          {badge && (
            <span className="rounded-full bg-success-soft px-2.5 py-1 text-xs font-bold text-success">{badge}</span>
          )}
        </div>
        {children}
      </div>
    </li>
  );
}
