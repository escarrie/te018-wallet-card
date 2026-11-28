import { Check, Info } from "lucide-react";
import { WoodCard } from "@/components/wood-card";
import { cn } from "@/lib/utils";

export interface ScreenContext {
  /** Surtitre (« Caisse », « Vente d'une carte »…). */
  kicker: string;
  title: string;
  subtitle?: string;
  /** Étapes du parcours ; `current` = étape en cours (1-based, `steps.length + 1` = tout terminé). */
  steps?: string[];
  current?: number;
  card?: { number: number; name: string; balance: string; status: string };
  note?: string;
  tone?: "info" | "warn" | "danger" | "success";
}

const TONES = {
  info: "bg-primary-soft text-primary-strong",
  warn: "bg-warning-soft text-[#6B4100]",
  danger: "bg-danger-soft text-[#7A1A12]",
  success: "bg-success-soft text-[#14593A]",
} as const;

/** Panneau de contexte des écrans tablette / PC (maquette TabletContext, 380 px). */
export function ContextPanel({
  kicker,
  title,
  subtitle,
  steps,
  current = 1,
  card,
  note,
  tone = "info",
}: ScreenContext) {
  return (
    <aside
      data-testid="context-panel"
      className="flex h-full flex-col gap-5 overflow-y-auto border-r border-border bg-surface px-6 py-7"
    >
      <div className="flex flex-col gap-1.5">
        <span className="text-xs font-bold tracking-[1px] text-primary uppercase">{kicker}</span>
        <h2 className="text-[26px] leading-tight font-extrabold">{title}</h2>
        {subtitle && <p className="text-[15px] leading-normal text-muted-foreground">{subtitle}</p>}
      </div>
      {steps && steps.length > 0 && (
        <ol className="flex flex-col gap-1">
          {steps.map((label, i) => {
            const n = i + 1;
            const done = n < current;
            const now = n === current;
            return (
              <li
                key={label}
                aria-current={now ? "step" : undefined}
                className={cn("flex items-center gap-3 rounded-sm px-2.5 py-2", now && "bg-primary-soft")}
              >
                <span
                  className={cn(
                    "flex size-7 shrink-0 items-center justify-center rounded-full text-[13px] font-extrabold",
                    done ? "bg-success text-white" : now ? "bg-primary text-white" : "bg-muted text-muted-foreground",
                  )}
                >
                  {done ? <Check className="size-4" strokeWidth={3} aria-hidden /> : n}
                </span>
                <span
                  className={cn(
                    "text-[15px] font-semibold",
                    now ? "text-primary-strong" : done ? "text-foreground" : "text-muted-foreground",
                  )}
                >
                  {label}
                </span>
              </li>
            );
          })}
        </ol>
      )}
      {card && (
        <section className="flex items-center gap-3 rounded-[18px] border border-border bg-background p-3.5">
          <WoodCard number={card.number} size="xs" className="h-[46px] w-[70px]" />
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="truncate text-[15px] font-bold">{card.name}</span>
            <span className="truncate text-[13px] text-muted-foreground">{card.status}</span>
          </div>
          <span className="text-xl font-extrabold text-primary-strong tabular">{card.balance}</span>
        </section>
      )}
      {note && (
        <div className={cn("flex gap-2.5 rounded-[14px] p-3.5 text-sm leading-normal", TONES[tone])}>
          <Info className="mt-0.5 size-[18px] shrink-0" aria-hidden />
          <span>{note}</span>
        </div>
      )}
      <div aria-hidden className="mt-auto flex h-2.5 items-center overflow-hidden rounded-[5px] bg-primary">
        <div className="h-1 w-full bg-brand-red" />
      </div>
    </aside>
  );
}

/**
 * Gabarit d'écran responsive (décision 9, maquettes Tab*) :
 * mobile et tablette portrait = l'écran seul ; ≥ 1024 px = panneau de contexte 380 px + écran (colonne de 680 px).
 */
export function ScreenLayout({ context, children }: { context?: ScreenContext; children: React.ReactNode }) {
  if (!context) return <>{children}</>;
  return (
    <div className="flex flex-1 lg:min-h-dvh">
      <div className="sticky top-0 hidden h-dvh w-[380px] shrink-0 lg:block">
        <ContextPanel {...context} />
      </div>
      <div className="flex min-w-0 flex-1 flex-col">{children}</div>
    </div>
  );
}
