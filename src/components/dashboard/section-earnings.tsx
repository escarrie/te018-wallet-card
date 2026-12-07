import { SectionBadge } from "@/components/section-badge";
import { SECTION_LABELS } from "@/lib/domain";
import { formatCents } from "@/lib/money";
import type { Beneficiary } from "@/lib/section-split";
import { sectionCssVar, UNIT_LABEL } from "@/lib/sections";
import { cn } from "@/lib/utils";

export interface SectionEarningRow {
  beneficiary: Beneficiary;
  revenueCents: number;
  marginCents: number;
}

/**
 * Encart « Gains par section » du tableau de bord (plan 26) : une ligne par section ayant vendu, puis l'Unité
 * (toujours affichée, avec ses autres recettes). Chiffre principal = marge ; barre proportionnelle à la marge.
 */
export function SectionEarnings({
  products,
  unitExtras,
  className,
}: {
  products: SectionEarningRow[];
  unitExtras: { revenueCents: number; marginCents: number };
  className?: string;
}) {
  const rows = products
    .filter((r) => r.beneficiary !== "unit" && (r.revenueCents !== 0 || r.marginCents !== 0))
    .map((r) => ({ ...r, extraRevenue: 0, extraMargin: 0 }));
  const unit = products.find((r) => r.beneficiary === "unit") ?? {
    beneficiary: "unit",
    revenueCents: 0,
    marginCents: 0,
  };
  rows.push({
    ...unit,
    beneficiary: "unit" as const,
    extraRevenue: unitExtras.revenueCents,
    extraMargin: unitExtras.marginCents,
  });
  const total = (r: (typeof rows)[number]) => r.marginCents + r.extraMargin;
  const max = Math.max(1, ...rows.map((r) => Math.abs(total(r))));
  return (
    <section
      className={cn("flex min-w-0 flex-col gap-3 rounded-[18px] border border-border bg-surface p-4", className)}
      data-testid="section-earnings"
    >
      <div className="flex flex-col gap-0.5">
        <h2 className="text-base font-bold">Gains par section</h2>
        <span className="text-[13px] text-muted-foreground">
          Marge des ventes : section du produit, sinon parts de l&apos;activité, sinon Unité.
        </span>
      </div>
      <ul className="flex flex-col gap-3">
        {rows.map((r) => {
          const isUnit = r.beneficiary === "unit";
          const label = isUnit ? UNIT_LABEL : SECTION_LABELS[r.beneficiary as Exclude<Beneficiary, "unit">];
          const t = total(r);
          return (
            <li
              key={r.beneficiary}
              className="flex flex-col gap-1"
              data-testid="section-earning"
              data-beneficiary={r.beneficiary}
            >
              <div className="flex items-center justify-between gap-3 text-sm">
                <span className="flex min-w-0 items-center gap-2">
                  <SectionBadge
                    section={isUnit ? null : (r.beneficiary as Exclude<Beneficiary, "unit">)}
                    variant="label"
                    size="xs"
                  />
                </span>
                <span className="shrink-0 text-right">
                  <span className="text-base font-extrabold tabular-nums" data-testid="earning-margin">
                    {formatCents(t)}
                  </span>
                  <span className="block text-xs text-muted-foreground tabular-nums">
                    ventes {formatCents(r.revenueCents)}
                    {isUnit && r.extraRevenue !== 0 ? ` · cartes et reversés ${formatCents(r.extraRevenue)}` : ""}
                  </span>
                </span>
              </div>
              <div className="h-2 rounded-full bg-muted" aria-hidden>
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${(Math.max(0, t) / max) * 100}%`,
                    background: isUnit
                      ? "#9AA1AE"
                      : `var(${sectionCssVar(r.beneficiary as Exclude<Beneficiary, "unit">)})`,
                  }}
                />
              </div>
              <span className="sr-only">{`${label} : marge ${formatCents(t)}`}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
