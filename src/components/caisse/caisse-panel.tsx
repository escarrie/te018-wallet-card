import Link from "next/link";
import { CardNumberSearch } from "@/components/card-number-search";
import { CurrentActivityPicker } from "@/components/current-activity-picker";
import { formatCardNumber } from "@/components/wood-card";
import type { SectionShare } from "@/lib/section-split";
import { formatCents } from "@/lib/money";
import { cn } from "@/lib/utils";
import { ScanHero } from "./scan-hero";
import { memberShortName } from "@/lib/member";

export interface RecentCard {
  id: string;
  number: number;
  firstName: string | null;
  totem: string | null;
  balanceCents: number;
}

/** Colonne « caisse » de la maquette TabletCaisse (≥ 1024 px) : activité, scan, recherche, cartes récentes. */
export function CaissePanel({
  activity,
  recent,
  currentCardId,
}: {
  activity: { name: string; sections: SectionShare[] } | null;
  recent: RecentCard[];
  currentCardId?: string;
}) {
  return (
    <section className="flex flex-col gap-4 border-r border-border p-6" aria-label="Caisse">
      <CurrentActivityPicker activity={activity} />
      <ScanHero compact />
      <CardNumberSearch label="Recherche par numéro" buttonLabel="Ouvrir" />
      {recent.length > 0 && (
        <>
          <h2 className="mt-1 text-[13px] font-bold tracking-[1px] text-muted-foreground uppercase">Cartes récentes</h2>
          <ul className="flex flex-col gap-1.5">
            {recent.map((c) => (
              <li key={c.id}>
                <Link
                  href={`/cards/${c.id}`}
                  className={cn(
                    "flex items-center gap-2.5 rounded-[14px] px-3 py-2.5",
                    c.id === currentCardId
                      ? "border-[1.5px] border-primary bg-primary-soft"
                      : "border border-border bg-surface",
                  )}
                >
                  <span className="w-12 font-extrabold">{formatCardNumber(c.number)}</span>
                  <span className="flex-1 truncate text-sm">{memberShortName(c) ?? "—"}</span>
                  <span className="text-sm font-bold tabular-nums">{formatCents(c.balanceCents)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

/** Mise en page caisse : colonne caisse (380 px) + contenu sur tablette paysage / PC ; contenu seul sinon. */
export function CaisseLayout({ panel, children }: { panel: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex flex-1 lg:grid lg:grid-cols-[380px_minmax(0,1fr)]">
      <div className="hidden lg:block">{panel}</div>
      <div className="flex min-w-0 flex-1 flex-col">{children}</div>
    </div>
  );
}
