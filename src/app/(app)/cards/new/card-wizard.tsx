"use client";

import { AlertTriangle, Check, CircleCheck, Info, Search, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useReducer, useRef, useState, useTransition } from "react";
import { CardLinkPanel } from "@/components/card/card-link-panel";
import { ChoiceCard } from "@/components/choice-card";
import { ScreenLayout } from "@/components/context-panel";
import { ScannerListener } from "@/components/scanner/scanner-listener";
import { SuccessAction, SuccessScreen, SuccessSecondaryAction } from "@/components/states";
import { Stepper } from "@/components/stepper";
import { formatCardNumber, WoodCard } from "@/components/wood-card";
import { useCardScanner } from "@/hooks/use-card-scanner";
import { formatSections, SECTION_LABELS, SECTIONS, toggleSection } from "@/lib/domain";
import {
  IDENTITY_HINT,
  identityIssue,
  memberFullName,
  memberPlainName,
  memberShortName,
  newMemberSchema,
} from "@/lib/member";
import { formatCents, parseEuroToCents } from "@/lib/money";
import { formatUidForDisplay } from "@/lib/uid";
import { cn } from "@/lib/utils";
import { uuidv4 } from "@/lib/uuid";
import { checkNumberAction, checkTagAction, searchMembersAction, sellCardAction, type TagCheck } from "./actions";
import { initialWizardState, type WizardState, wizardReducer, wizardTotals } from "./wizard-state";

const STORAGE_KEY = "scout-wallet:card-wizard";
const STEP_LABELS = [
  "Scanner le tag",
  "UID + numéro gravé",
  "Jeune + contact parent",
  "Option gravure",
  "Recharge initiale",
  "Encaissement",
];
const STEP_SHORT = [
  "Scanner le tag",
  "Numéro gravé",
  "Jeune et contact parent",
  "Option gravure",
  "Recharge initiale (optionnelle)",
  "Encaissement",
];
const TOPUPS = [0, 500, 1000, 1500, 2000, 3000];

const input =
  "h-12 w-full min-w-0 rounded-[14px] border-[1.5px] border-[#CDD2DB] bg-surface px-3.5 text-base font-medium outline-none focus:border-2 focus:border-primary aria-[invalid=true]:border-danger";
const primaryBtn =
  "flex h-[58px] w-full items-center justify-center rounded-xl bg-primary text-[17px] font-bold text-white disabled:bg-border disabled:text-[#6B7280]";

type MemberSearchResult = Awaited<ReturnType<typeof searchMembersAction>>[number];

interface Prices {
  cardPriceCents: number;
  engravingPriceCents: number;
}

/** Parcours « Vente d'une carte » en 6 étapes (maquettes Creation1 → Creation6, CreationOK). */
export function CardWizard({
  prices,
  initialUid,
  reassign,
  suggestedNumber,
}: {
  prices: Prices;
  initialUid: string | null;
  reassign: { cardId: string; number: number; uid: string } | null;
  suggestedNumber: number;
}) {
  const router = useRouter();
  const [state, dispatch] = useReducer(wizardReducer, null, () =>
    initialWizardState(uuidv4(), { uid: initialUid, reassign }),
  );
  const [done, setDone] = useState<{
    cardId: string;
    number: number;
    balanceCents: number;
    totalCashCents: number;
    name: string;
    shortName: string;
    detail: string;
  } | null>(null);
  const restored = useRef(false);

  // Survit à un rechargement : on restaure le brouillon s'il correspond au même point d'entrée.
  useEffect(() => {
    if (restored.current) return;
    restored.current = true;
    try {
      const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "null") as WizardState | null;
      const sameEntry =
        saved && saved.reassign?.cardId === reassign?.cardId && (!initialUid || saved.uid === initialUid);
      if (saved && sameEntry && saved.opId) dispatch({ type: "reset", state: saved });
    } catch {
      /* brouillon illisible : ignoré */
    }
  }, [initialUid, reassign]);
  useEffect(() => {
    if (!done) sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }, [state, done]);

  const number = state.reassign?.number ?? (Number(state.number) || null);
  const holderName =
    state.memberMode === "existing" ? (state.existing?.label ?? "") : (memberFullName(state.member) ?? "");
  const holderShortName =
    state.memberMode === "existing"
      ? (state.existing?.shortName ?? state.existing?.label ?? "")
      : (memberShortName(state.member) ?? "");
  const title = number && state.step >= 3 ? `Vente de la carte ${formatCardNumber(number)}` : "Vente d'une carte";
  const back = () => dispatch({ type: "back" });
  const canBack = state.step > (state.reassign ? 3 : 1);

  if (done) {
    return (
      <SuccessScreen
        title={`Carte ${formatCardNumber(done.number)} vendue`}
        detail={`${formatCents(done.totalCashCents)} encaissés. Remettez la carte à ${done.shortName} : elle la garde d'une activité à l'autre.`}
        actions={
          <>
            <SuccessAction href={`/cards/${done.cardId}/sell`}>Vendre des produits</SuccessAction>
            <div className="grid grid-cols-2 gap-2.5">
              <SuccessSecondaryAction href={`/cards/new?again=${done.cardId.slice(0, 8)}`}>
                Vendre une autre carte
              </SuccessSecondaryAction>
              <SuccessSecondaryAction href={`/cards/${done.cardId}`}>Ouvrir la fiche</SuccessSecondaryAction>
            </div>
          </>
        }
      >
        <ScannerListener />
        <dl className="flex flex-col gap-2 text-[15px]">
          <div className="flex justify-between gap-3">
            <dt className="text-muted-foreground">Jeune</dt>
            <dd className="text-right font-semibold">{done.name}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-muted-foreground">Carte</dt>
            <dd className="font-semibold">{done.detail}</dd>
          </div>
          <div className="my-1 h-px bg-border" />
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-muted-foreground">Solde</dt>
            <dd className="text-[26px] font-extrabold text-success tabular-nums" data-testid="new-balance">
              {formatCents(done.balanceCents)}
            </dd>
          </div>
        </dl>
        <CardLinkPanel cardId={done.cardId} written={false} className="mt-3" />
      </SuccessScreen>
    );
  }

  const notes = [
    "Un tag déjà enregistré est refusé.",
    "Vérifiez que le numéro saisi correspond bien à la gravure.",
    "Le contact parent sert aux remboursements et aux alertes d'expiration.",
    "Une carte gravée est archivée si elle est rendue : elle ne retourne pas en stock.",
    "Ce montant devient le solde disponible de la carte.",
    "Encaissez en espèces avant de valider.",
  ];

  return (
    <ScreenLayout
      context={{
        kicker: state.reassign ? "Revente d'une carte" : "Vente d'une carte",
        title: number ? `Nouvelle carte ${formatCardNumber(number)}` : "Nouvelle carte",
        subtitle: `Carte ${formatCents(prices.cardPriceCents)} · gravée ${formatCents(prices.cardPriceCents + prices.engravingPriceCents)} · prix réglables dans Paramètres.`,
        steps: STEP_LABELS,
        current: state.step,
        note: notes[state.step - 1],
      }}
    >
      <main
        className="mx-auto flex w-full max-w-[480px] flex-1 flex-col gap-4 px-5 pt-4 pb-6 md:max-w-[680px] md:px-8 md:pt-6"
        data-testid="card-wizard"
        data-step={state.step}
      >
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <Stepper
              title={title}
              step={state.step}
              total={6}
              stepLabel={STEP_SHORT[state.step - 1]}
              onBack={canBack ? back : undefined}
              backHref={canBack ? undefined : "/"}
            />
          </div>
        </div>
        {state.step === 1 && (
          <StepScan
            onNew={(uid) => dispatch({ type: "tag", uid })}
            onReassign={(c) => dispatch({ type: "reassign", ...c })}
          />
        )}
        {state.step === 2 && state.uid && (
          <StepNumber
            uid={state.uid}
            value={state.number}
            suggested={suggestedNumber}
            onChange={(v) => dispatch({ type: "number", value: v })}
            onNext={() => dispatch({ type: "goto", step: 3 })}
          />
        )}
        {state.step === 3 && (
          <StepMember state={state} dispatch={dispatch} onNext={() => dispatch({ type: "goto", step: 4 })} />
        )}
        {state.step === 4 && <StepEngraving state={state} number={number} prices={prices} dispatch={dispatch} />}
        {state.step === 5 && <StepTopup state={state} dispatch={dispatch} />}
        {state.step === 6 && (
          <StepCheckout
            state={state}
            number={number}
            holderName={holderName}
            prices={prices}
            dispatch={dispatch}
            onDone={(r) => {
              sessionStorage.removeItem(STORAGE_KEY);
              setDone({
                ...r,
                name: holderName,
                shortName: holderShortName,
                detail: state.engraved
                  ? `Gravée · ${formatCents(prices.cardPriceCents + prices.engravingPriceCents)}`
                  : `Standard · ${formatCents(prices.cardPriceCents)}`,
              });
              router.refresh();
            }}
          />
        )}
      </main>
    </ScreenLayout>
  );
}

type Dispatch = React.Dispatch<Parameters<typeof wizardReducer>[1]>;

// ─── 6.1 Scanner le tag ────────────────────────────────────────────────────

function StepScan({
  onNew,
  onReassign,
}: {
  onNew: (uid: string) => void;
  onReassign: (c: { cardId: string; number: number; uid: string }) => void;
}) {
  const [result, setResult] = useState<TagCheck | null>(null);
  const [manual, setManual] = useState("");
  const [pending, start] = useTransition();

  const handle = (raw: string, source: "webnfc" | "keyboard" | "manual") =>
    start(async () => {
      const res = await checkTagAction(raw, source);
      if (res.kind === "new") onNew(res.uid);
      else setResult(res);
    });
  useCardScanner({ onScan: (raw, source) => handle(raw, source), enabled: !pending });

  return (
    <>
      <div className="flex flex-1 flex-col items-center justify-center gap-5 rounded-3xl bg-primary-strong px-5 py-8 text-center text-white">
        <div className="relative flex size-[200px] items-center justify-center" aria-hidden>
          <span className="absolute inset-0 animate-scan-ring rounded-full border-2 border-[#9DB2EE]" />
          <span className="absolute inset-0 animate-scan-ring rounded-full border-2 border-[#9DB2EE] [animation-delay:1.2s]" />
          <span className="flex h-[78px] w-[124px] animate-bob items-center justify-center rounded-xl border-2 border-dashed border-wood-border bg-wood text-[15px] font-extrabold text-wood-ink">
            Tag vierge
          </span>
        </div>
        <div className="flex flex-col gap-1.5">
          <h2 className="text-[24px] font-extrabold">
            {pending ? "Vérification du tag…" : "Approchez la nouvelle carte"}
          </h2>
          <p className="text-[15px] text-on-primary-muted">
            L&apos;identifiant unique (UID) de la puce sera lu automatiquement.
          </p>
        </div>
      </div>
      {result && result.kind !== "new" && <TagResult result={result} onReassign={onReassign} />}
      <div className="flex items-start gap-2.5 rounded-lg bg-primary-soft p-3.5 text-sm text-primary-strong">
        <Info className="mt-0.5 size-[18px] shrink-0" aria-hidden />
        <span>Un tag déjà enregistré sera refusé. Une carte « en stock » se revend directement depuis sa fiche.</span>
      </div>
      <details className="text-sm">
        <summary className="cursor-pointer py-2 font-semibold text-primary">
          Pas de lecteur ? Saisir l&apos;UID à la main
        </summary>
        <form
          className="flex gap-2 pt-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (manual.trim()) handle(manual, "manual");
          }}
        >
          <input
            value={manual}
            onChange={(e) => setManual(e.target.value)}
            placeholder="04:A3:5F:2B:7C:61:80"
            aria-label="UID du tag"
            className={cn(input, "font-mono")}
            data-scanner-ignore
          />
          <button type="submit" className="h-12 shrink-0 rounded-[14px] bg-primary px-4 font-bold text-white">
            Valider
          </button>
        </form>
      </details>
    </>
  );
}

function TagResult({
  result,
  onReassign,
}: {
  result: Exclude<TagCheck, { kind: "new" }>;
  onReassign: (c: { cardId: string; number: number; uid: string }) => void;
}) {
  if (result.kind === "invalid") {
    return (
      <p role="alert" className="rounded-lg bg-danger-soft p-3.5 text-sm font-semibold text-danger">
        Lecture invalide : rapprochez à nouveau la carte.
      </p>
    );
  }
  const n = formatCardNumber(result.number);
  if (result.kind === "in_stock") {
    return (
      <div
        role="alert"
        className="flex flex-col gap-2 rounded-lg border border-[#F0C878] bg-warning-soft p-3.5 text-sm text-[#6B4100]"
      >
        <b>Ce tag est la carte {n}, actuellement en stock.</b>
        <button
          type="button"
          onClick={() => onReassign({ cardId: result.cardId, number: result.number, uid: result.uid })}
          className="h-11 rounded-md bg-primary font-bold text-white"
        >
          Revendre la carte {n}
        </button>
      </div>
    );
  }
  return (
    <div role="alert" className="flex flex-col gap-1.5 rounded-lg bg-danger-soft p-3.5 text-sm text-[#7A1A12]">
      <b className="flex items-center gap-2">
        <AlertTriangle className="size-[18px]" aria-hidden />
        {result.kind === "active"
          ? `Ce tag est déjà la carte active ${n}.`
          : `Ce tag appartient à la carte ${n} (${result.status === "blocked" ? "bloquée" : "archivée"}) : il ne peut pas être revendu.`}
      </b>
      <Link href={`/cards/${result.cardId}`} className="font-bold text-primary">
        Ouvrir la fiche {n}
      </Link>
    </div>
  );
}

// ─── 6.2 Numéro gravé ──────────────────────────────────────────────────────

function StepNumber({
  uid,
  value,
  suggested,
  onChange,
  onNext,
}: {
  uid: string;
  value: string;
  suggested: number;
  onChange: (v: string) => void;
  onNext: () => void;
}) {
  const [status, setStatus] = useState<{ n: number; available: boolean } | null>(null);
  const n = Number(value);
  const valid = Number.isInteger(n) && n > 0;
  const current = valid && status?.n === n ? status : null;

  useEffect(() => {
    if (!valid) return;
    let alive = true;
    const t = window.setTimeout(async () => {
      const res = await checkNumberAction(n);
      if (alive) setStatus({ n, available: res.available });
    }, 250);
    return () => {
      alive = false;
      window.clearTimeout(t);
    };
  }, [n, valid]);

  return (
    <>
      <div className="flex items-center gap-3 rounded-2xl border border-[#A8DDBE] bg-success-soft p-3.5">
        <span className="flex size-10 items-center justify-center rounded-full bg-success text-white">
          <Check className="size-5" strokeWidth={3} aria-hidden />
        </span>
        <div className="flex flex-col">
          <span className="font-bold text-[#14593A]">Tag détecté, jamais utilisé</span>
          <span className="font-mono text-xs text-[#3B4456]" data-testid="wizard-uid">
            UID {formatUidForDisplay(uid)}
          </span>
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <label htmlFor="card-number" className="text-[15px] font-bold">
          Numéro gravé sur la carte
        </label>
        <div
          className={cn(
            "flex h-[68px] items-center gap-1.5 rounded-2xl border-2 bg-surface px-4",
            current && !current.available ? "border-danger" : "border-primary",
          )}
        >
          <span className="text-[30px] font-extrabold text-muted-foreground">#</span>
          <input
            id="card-number"
            inputMode="numeric"
            autoComplete="off"
            value={value}
            placeholder={String(suggested).padStart(3, "0")}
            onChange={(e) => onChange(e.target.value)}
            data-scanner-ignore
            className="min-w-0 flex-1 bg-transparent text-[30px] font-extrabold tabular-nums outline-none"
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm" aria-live="polite">
          {current ? (
            current.available ? (
              <span className="flex items-center gap-1.5 font-semibold text-success">
                <CircleCheck className="size-[18px]" aria-hidden />
                Numéro disponible
              </span>
            ) : (
              <span role="alert" className="flex items-center gap-1.5 font-semibold text-danger">
                <X className="size-[18px]" aria-hidden />
                Numéro déjà utilisé par une autre carte
              </span>
            )
          ) : (
            <span className="text-muted-foreground">Saisissez le numéro gravé.</span>
          )}
          {String(n) !== String(suggested) && (
            <button
              type="button"
              onClick={() => onChange(String(suggested).padStart(3, "0"))}
              className="font-semibold text-primary"
            >
              Prochain libre : {formatCardNumber(suggested)}
            </button>
          )}
        </div>
      </div>
      <div className="flex items-center gap-4 rounded-2xl bg-surface p-4">
        <WoodCard number={valid ? n : null} size="sm" />
        <p className="text-sm text-muted-foreground">
          Vérifiez que le numéro saisi correspond bien à la gravure, il sert à retrouver la carte sans NFC.
        </p>
      </div>
      <button type="button" onClick={onNext} disabled={!current?.available} className={cn(primaryBtn, "mt-auto")}>
        Continuer
      </button>
    </>
  );
}

// ─── 6.3 Jeune et contact parent ───────────────────────────────────────────

function StepMember({ state, dispatch, onNext }: { state: WizardState; dispatch: Dispatch; onNext: () => void }) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const m = state.member;
  const set = (patch: Partial<typeof m>) => dispatch({ type: "member", patch });
  // Erreur affichée en direct pour le couple prénom / nom (le bouton « Continuer » est alors désactivé).
  const pairIssue = identityIssue(m);
  const livePair = pairIssue && pairIssue.field !== "identity" ? { [pairIssue.field]: pairIssue.message } : undefined;

  function next() {
    if (state.memberMode === "existing") {
      if (state.existing) onNext();
      else setErrors({ existing: "Choisissez un membre dans la liste." });
      return;
    }
    const issue = identityIssue(m);
    if (issue) {
      setErrors({ [issue.field]: issue.message });
      return;
    }
    const parsed = newMemberSchema.safeParse({ ...m, sections: m.sections ?? [] });
    if (!parsed.success) {
      const e: Record<string, string> = {};
      for (const issue of parsed.error.issues) e[String(issue.path[0])] ??= issue.message;
      setErrors(e);
      return;
    }
    setErrors({});
    onNext();
  }

  return (
    <>
      <div role="tablist" aria-label="Détenteur" className="grid grid-cols-2 gap-1 rounded-2xl bg-[#E6E9EF] p-1">
        {(["new", "existing"] as const).map((mode) => (
          <button
            key={mode}
            type="button"
            role="tab"
            aria-selected={state.memberMode === mode}
            onClick={() => dispatch({ type: "memberMode", mode })}
            className={cn(
              "h-11 rounded-md text-[15px] font-bold",
              state.memberMode === mode ? "bg-surface shadow-[0_1px_3px_rgba(0,0,0,.12)]" : "text-muted-foreground",
            )}
          >
            {mode === "new" ? "Nouveau jeune" : "Déjà inscrit"}
          </button>
        ))}
      </div>
      {state.memberMode === "existing" ? (
        <MemberSearch
          selected={state.existing}
          onSelect={(v) => dispatch({ type: "existing", value: v })}
          error={errors.existing}
        />
      ) : (
        <>
          <section className="flex flex-col gap-3 rounded-[20px] border border-border bg-surface p-4">
            <div className="flex flex-col gap-0.5">
              <h2 className="text-[17px] font-bold">Le jeune</h2>
              <span className="text-[13px] text-muted-foreground">{IDENTITY_HINT}</span>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <Field label="Prénom" error={errors.firstName ?? livePair?.firstName}>
                <input
                  value={m.firstName}
                  onChange={(e) => set({ firstName: e.target.value })}
                  autoComplete="off"
                  aria-invalid={Boolean(errors.firstName)}
                  className={input}
                  data-scanner-ignore
                />
              </Field>
              <Field label="Nom" error={errors.lastName ?? livePair?.lastName}>
                <input
                  value={m.lastName}
                  onChange={(e) => set({ lastName: e.target.value })}
                  autoComplete="off"
                  aria-invalid={Boolean(errors.lastName)}
                  className={input}
                  data-scanner-ignore
                />
              </Field>
            </div>
            <Field label="Totem" hint="(si elle ou il en a un)">
              <input
                value={m.totem}
                onChange={(e) => set({ totem: e.target.value })}
                placeholder="ex. Hirondelle"
                aria-invalid={Boolean(errors.identity)}
                className={input}
                data-scanner-ignore
              />
            </Field>
            {errors.identity && (
              <p role="alert" className="text-sm font-medium text-danger">
                {errors.identity}
              </p>
            )}
            <fieldset>
              <legend className="mb-2 text-sm font-bold">
                Sections <span className="font-normal text-muted-foreground">(une ou plusieurs)</span>
              </legend>
              <div className="flex flex-wrap gap-2">
                {SECTIONS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    aria-pressed={(m.sections ?? []).includes(s)}
                    onClick={() => set({ sections: toggleSection(m.sections ?? [], s) })}
                    className={cn(
                      "h-11 rounded-full border-[1.5px] px-4 text-sm font-semibold",
                      (m.sections ?? []).includes(s)
                        ? "border-primary bg-primary text-white"
                        : "border-[#CDD2DB] bg-surface",
                    )}
                  >
                    {SECTION_LABELS[s]}
                  </button>
                ))}
              </div>
            </fieldset>
          </section>
          <section className="flex flex-col gap-3 rounded-[20px] border border-border bg-surface p-4">
            <div className="flex flex-col gap-0.5">
              <h2 className="text-[17px] font-bold">Contact d&apos;un parent</h2>
              <span className="text-[13px] text-muted-foreground">
                Pour un remboursement ou avant l&apos;expiration de la carte
              </span>
            </div>
            <Field label="Nom du parent" error={errors.parentName}>
              <input
                value={m.parentName}
                onChange={(e) => set({ parentName: e.target.value })}
                autoComplete="off"
                className={input}
                data-scanner-ignore
              />
            </Field>
            <Field label="Téléphone" error={errors.parentPhone}>
              <input
                type="tel"
                inputMode="tel"
                value={m.parentPhone}
                onChange={(e) => set({ parentPhone: e.target.value })}
                placeholder="0470 12 34 56"
                aria-invalid={Boolean(errors.parentPhone)}
                className={input}
                data-scanner-ignore
              />
            </Field>
            <Field label="Email" hint="(optionnel)" error={errors.parentEmail}>
              <input
                type="email"
                value={m.parentEmail}
                onChange={(e) => set({ parentEmail: e.target.value })}
                placeholder="parent@exemple.be"
                aria-invalid={Boolean(errors.parentEmail)}
                className={input}
                data-scanner-ignore
              />
            </Field>
          </section>
        </>
      )}
      <button
        type="button"
        onClick={next}
        disabled={state.memberMode === "new" && identityIssue(m) !== null}
        className={cn(primaryBtn, "mt-auto")}
      >
        Continuer
      </button>
    </>
  );
}

function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  children: React.ReactNode;
}) {
  // L'erreur reste hors du <label> : elle ne doit pas changer le nom accessible du champ.
  return (
    <div className="flex flex-col gap-1.5">
      <label className="flex flex-col gap-1.5 text-sm font-bold">
        <span>
          {label} {hint && <span className="font-normal text-muted-foreground">{hint}</span>}
        </span>
        {children}
      </label>
      {error && <span className="text-xs font-medium text-danger">{error}</span>}
    </div>
  );
}

function MemberSearch({
  selected,
  onSelect,
  error,
}: {
  selected: WizardState["existing"];
  onSelect: (v: WizardState["existing"]) => void;
  error?: string;
}) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<MemberSearchResult[]>([]);
  useEffect(() => {
    let alive = true;
    const t = window.setTimeout(async () => {
      const r = q.trim().length >= 2 ? await searchMembersAction(q) : [];
      if (alive) setResults(r);
    }, 250);
    return () => {
      alive = false;
      window.clearTimeout(t);
    };
  }, [q]);
  return (
    <section className="flex flex-col gap-3 rounded-[20px] border border-border bg-surface p-4">
      <label className="flex h-12 items-center gap-2 rounded-[14px] border-[1.5px] border-[#CDD2DB] px-3.5">
        <Search className="size-[18px] text-muted-foreground" aria-hidden />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Prénom, nom ou totem"
          aria-label="Rechercher un membre"
          className="min-w-0 flex-1 bg-transparent outline-none"
          data-scanner-ignore
        />
      </label>
      {selected && (
        <div className="flex items-center justify-between rounded-md bg-primary-soft px-3 py-2.5 text-sm font-semibold text-primary-strong">
          <span>Sélectionné : {selected.label}</span>
          <button type="button" onClick={() => onSelect(null)} className="text-primary">
            Changer
          </button>
        </div>
      )}
      <ul className="flex flex-col">
        {results.map((r) => {
          const label = [r.firstName, r.lastName].filter(Boolean).join(" ") || `« ${r.totem} »`;
          return (
            <li key={r.id} className="border-b border-[#EEF0F4] last:border-b-0">
              <button
                type="button"
                onClick={() =>
                  onSelect({
                    id: r.id,
                    label: memberFullName(r) ?? label,
                    shortName: memberShortName(r) ?? label,
                    engravingName: memberPlainName(r),
                  })
                }
                className="flex min-h-12 w-full flex-col items-start py-2 text-left"
              >
                <span className="font-semibold">{label}</span>
                <span className="text-xs text-muted-foreground">
                  {[
                    r.totem && r.firstName ? `« ${r.totem} »` : null,
                    formatSections(r.sections) || null,
                    r.activeCards ? `${r.activeCards} carte(s) active(s)` : null,
                  ]
                    .filter(Boolean)
                    .join(" · ") || "—"}
                </span>
              </button>
            </li>
          );
        })}
        {q.trim().length >= 2 && results.length === 0 && (
          <li className="py-2 text-sm text-muted-foreground">Aucun membre trouvé.</li>
        )}
      </ul>
      {error && (
        <p role="alert" className="text-sm font-medium text-danger">
          {error}
        </p>
      )}
    </section>
  );
}

// ─── 6.4 Option gravure ────────────────────────────────────────────────────

function StepEngraving({
  state,
  number,
  prices,
  dispatch,
}: {
  state: WizardState;
  number: number | null;
  prices: Prices;
  dispatch: Dispatch;
}) {
  const price = prices.cardPriceCents + (state.engraved ? prices.engravingPriceCents : 0);
  const canContinue = !state.engraved || state.engravingText.trim().length > 0;
  return (
    <>
      <div role="radiogroup" aria-label="Type de carte" className="flex flex-col gap-2.5">
        <ChoiceCard
          checked={!state.engraved}
          onSelect={() => dispatch({ type: "engraved", value: false })}
          title="Carte standard"
          description={`Numéro gravé ${formatCardNumber(number)} uniquement`}
          aside={formatCents(prices.cardPriceCents)}
        />
        <ChoiceCard
          checked={state.engraved}
          onSelect={() => dispatch({ type: "engraved", value: true })}
          title="Carte gravée"
          description={`+ nom et/ou totem · ${formatCents(prices.cardPriceCents)} + ${formatCents(prices.engravingPriceCents)}`}
          aside={formatCents(prices.cardPriceCents + prices.engravingPriceCents)}
        />
      </div>
      {state.engraved && (
        <div className="flex flex-col gap-2 rounded-[20px] border border-border bg-surface p-4">
          <label htmlFor="engraving" className="text-sm font-bold">
            Texte à graver
          </label>
          <input
            id="engraving"
            value={state.engravingText}
            maxLength={20}
            onChange={(e) => dispatch({ type: "engravingText", value: e.target.value })}
            className={input}
            data-scanner-ignore
          />
          <div className="flex items-center gap-3.5 pt-1">
            <WoodCard number={number} text={state.engravingText} size="md" />
            <span className="text-[13px] text-muted-foreground">
              20 caractères max. Une carte gravée ne retourne pas en stock : elle est archivée si elle est rendue.
            </span>
          </div>
        </div>
      )}
      <button
        type="button"
        disabled={!canContinue}
        onClick={() => dispatch({ type: "goto", step: 5 })}
        className={cn(primaryBtn, "mt-auto")}
      >
        Continuer · carte {formatCents(price)}
      </button>
    </>
  );
}

// ─── 6.5 Recharge initiale ─────────────────────────────────────────────────

function StepTopup({ state, dispatch }: { state: WizardState; dispatch: Dispatch }) {
  const [other, setOther] = useState("");
  const [otherError, setOtherError] = useState<string>();
  return (
    <>
      <p className="text-[15px] leading-normal text-muted-foreground">
        Les parents peuvent déjà mettre de l&apos;argent sur la carte. Ce montant devient le solde disponible.
      </p>
      <div className="flex flex-col items-center gap-0.5 rounded-[20px] bg-surface py-4">
        <span className="text-[13px] font-semibold text-muted-foreground">Recharge initiale</span>
        <span
          className="text-[44px] leading-tight font-extrabold text-primary-strong tabular-nums"
          data-testid="initial-topup"
        >
          {formatCents(state.topupCents)}
        </span>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {TOPUPS.map((c) => (
          <button
            key={c}
            type="button"
            aria-pressed={state.topupCents === c}
            onClick={() => dispatch({ type: "topup", cents: c })}
            className={cn(
              "h-[52px] rounded-[14px] border-[1.5px] text-lg font-bold",
              state.topupCents === c ? "border-primary bg-primary text-white" : "border-[#CDD2DB] bg-surface",
            )}
          >
            {c ? `${c / 100} €` : "Aucune"}
          </button>
        ))}
      </div>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const cents = parseEuroToCents(other);
          if (cents === null || cents > 1000_00) return setOtherError("Montant invalide (ex. 12,50).");
          setOtherError(undefined);
          dispatch({ type: "topup", cents });
        }}
      >
        <input
          value={other}
          onChange={(e) => setOther(e.target.value)}
          inputMode="decimal"
          placeholder="Autre montant (€)"
          aria-label="Autre montant"
          className={input}
          data-scanner-ignore
        />
        <button
          type="submit"
          className="h-12 shrink-0 rounded-[14px] border-[1.5px] border-primary px-4 font-bold text-primary"
        >
          Appliquer
        </button>
      </form>
      {otherError && (
        <p role="alert" className="-mt-2 text-sm font-medium text-danger">
          {otherError}
        </p>
      )}
      <div className="mt-auto flex flex-col gap-2">
        <button type="button" onClick={() => dispatch({ type: "goto", step: 6 })} className={primaryBtn}>
          Continuer
        </button>
        <button
          type="button"
          onClick={() => {
            dispatch({ type: "topup", cents: 0 });
            dispatch({ type: "goto", step: 6 });
          }}
          className="h-12 text-[15px] font-semibold text-primary"
        >
          Pas de recharge
        </button>
      </div>
    </>
  );
}

// ─── 6.6 Encaissement ──────────────────────────────────────────────────────

function StepCheckout({
  state,
  number,
  holderName,
  prices,
  dispatch,
  onDone,
}: {
  state: WizardState;
  number: number | null;
  holderName: string;
  prices: Prices;
  dispatch: Dispatch;
  onDone: (r: { cardId: string; number: number; balanceCents: number; totalCashCents: number }) => void;
}) {
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const t = wizardTotals(state, prices);
  const m = state.member;
  const subtitle =
    state.memberMode === "existing"
      ? "Membre déjà inscrit"
      : [formatSections(m.sections) || null, m.parentName ? `parent : ${m.parentName}` : null]
          .filter(Boolean)
          .join(" · ");

  function validate() {
    setError(undefined);
    start(async () => {
      const member =
        state.memberMode === "existing" && state.existing
          ? { id: state.existing.id }
          : {
              firstName: m.firstName,
              lastName: m.lastName,
              totem: m.totem,
              sections: m.sections ?? [],
              parentName: m.parentName,
              parentPhone: m.parentPhone,
              parentEmail: m.parentEmail,
            };
      const res = await sellCardAction({
        opId: state.opId,
        uid: state.reassign ? undefined : (state.uid ?? undefined),
        number: state.reassign ? undefined : Number(state.number),
        cardId: state.reassign?.cardId,
        member: member as never,
        engraved: state.engraved,
        engravingText: state.engraved ? state.engravingText : undefined,
        initialTopupCents: state.topupCents,
      });
      if (!res.ok) {
        // Détenteur refusé côté serveur (règle d'identité…) : message FR du champ plutôt que le message générique.
        setError(res.fieldErrors?.member ?? res.error);
        return;
      }
      onDone(res.data);
    });
  }

  return (
    <>
      <section className="flex items-center gap-3.5 rounded-[20px] border border-border bg-surface p-4">
        <WoodCard number={number} text={state.engraved ? state.engravingText : null} size="sm" />
        <div className="flex min-w-0 flex-col">
          <span className="truncate text-base font-bold">{holderName}</span>
          <span className="text-[13px] text-muted-foreground">{subtitle || "—"}</span>
        </div>
      </section>
      <section
        className="flex flex-col gap-2.5 rounded-[20px] border border-border bg-surface p-4 text-[15px]"
        data-testid="checkout-summary"
      >
        <div className="flex justify-between">
          <span>{state.reassign ? "Carte (revente)" : "Carte"}</span>
          <span className="font-semibold tabular-nums">{formatCents(t.card)}</span>
        </div>
        {state.engraved && (
          <div className="flex justify-between gap-3">
            <span className="truncate">Gravure « {state.engravingText} »</span>
            <span className="font-semibold tabular-nums">{formatCents(t.engraving)}</span>
          </div>
        )}
        <div className="flex justify-between">
          <span>Recharge initiale</span>
          <span className="font-semibold tabular-nums">{formatCents(t.topup)}</span>
        </div>
        <div className="h-px bg-border" />
        <div className="flex flex-col items-center gap-0.5 pt-1">
          <span className="text-[13px] font-semibold text-muted-foreground">À encaisser en espèces</span>
          <span className="text-[44px] leading-tight font-extrabold tabular-nums" data-testid="checkout-total">
            {formatCents(t.total)}
          </span>
          <span className="text-[13px] text-muted-foreground">
            Solde de la carte après vente : <b className="text-foreground">{formatCents(t.topup)}</b>
          </span>
        </div>
      </section>
      <label className="flex min-h-14 cursor-pointer items-center gap-3 rounded-2xl border-[1.5px] border-[#CDD2DB] bg-surface px-4 text-[15px] font-semibold">
        <input
          type="checkbox"
          checked={state.cashReceived}
          onChange={(e) => dispatch({ type: "cash", value: e.target.checked })}
          className="size-6 accent-primary"
        />
        J&apos;ai reçu {formatCents(t.total)} en espèces
      </label>
      {error && (
        <p role="alert" className="text-sm font-semibold text-danger">
          {error}
        </p>
      )}
      <button
        type="button"
        disabled={!state.cashReceived || pending}
        aria-busy={pending}
        onClick={validate}
        className={cn(primaryBtn, "mt-auto")}
      >
        Valider la vente
      </button>
    </>
  );
}
