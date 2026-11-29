import { percentShares } from "@/lib/dashboard";
import { formatCents } from "@/lib/money";
import { cn } from "@/lib/utils";

/**
 * Graphiques du tableau de bord en HTML (skill dataviz) : marques fines, 2 px d'espace entre segments,
 * extrémités arrondies, légende toujours présente pour ≥ 2 séries, texte en encre de texte (jamais la couleur de série),
 * infobulle au survol (`title`) et équivalent textuel (`role="img"` + `aria-label`).
 */
export function SegmentedBar({
  items,
  label,
  testId,
}: {
  items: { name: string; value: number; color: string; display: string }[];
  label: string;
  testId?: string;
}) {
  const shown = items.filter((i) => i.value > 0);
  const pct = percentShares(shown.map((i) => i.value));
  const aria = `${label} : ${shown.map((i, k) => `${i.name} ${i.display} (${pct[k]} %)`).join(", ") || "aucune donnée"}`;
  return (
    <div className="flex flex-col gap-3" data-testid={testId}>
      <div role="img" aria-label={aria} className="flex h-3.5 gap-0.5 overflow-hidden rounded-full bg-muted">
        {shown.map((i, k) => (
          <span
            key={i.name}
            title={`${i.name} · ${i.display} · ${pct[k]} %`}
            className="h-full first:rounded-l-full last:rounded-r-full hover:opacity-80"
            style={{ width: `${(i.value / shown.reduce((a, b) => a + b.value, 0)) * 100}%`, background: i.color }}
          />
        ))}
      </div>
      <ul className="grid grid-cols-1 gap-x-4 gap-y-1.5 text-sm sm:grid-cols-2">
        {items.map((i) => {
          const k = shown.indexOf(i);
          return (
            <li key={i.name} className="flex items-center gap-2">
              <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ background: i.color }} />
              <span className="min-w-0 flex-1 truncate text-muted-foreground">{i.name}</span>
              <b className="tabular-nums">
                {i.display}
                {k >= 0 && shown.length > 1 ? ` · ${pct[k]} %` : ""}
              </b>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Barres horizontales à une série (top produits) : une teinte, libellé et valeur au-dessus de chaque barre. */
export function RankedBars({ items }: { items: { name: string; value: number; detail: string }[] }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  if (!items.length) return <p className="text-sm text-muted-foreground">Aucune vente sur la période.</p>;
  return (
    <ol className="flex flex-col gap-3" data-testid="top-products">
      {items.map((i) => (
        <li key={i.name} title={`${i.name} · ${i.detail}`} className="flex flex-col gap-1">
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="truncate font-semibold">{i.name}</span>
            <span className="shrink-0 text-muted-foreground tabular-nums">{i.detail}</span>
          </div>
          <div className="h-2 rounded-full bg-muted">
            <div className="h-full rounded-full bg-primary" style={{ width: `${(i.value / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ol>
  );
}

/** Colonnes par heure (une série) : ligne de base, valeur affichée seulement sur le pic, infobulle sur chaque colonne. */
export function HourColumns({
  hours,
  data,
}: {
  hours: number[];
  data: { hour: number; sales: number; totalCents: number }[];
}) {
  const max = Math.max(1, ...data.map((d) => d.sales));
  const peak = data.reduce<(typeof data)[number] | null>((best, d) => (!best || d.sales > best.sales ? d : best), null);
  const aria = data.length
    ? `Ventes par heure, pic à ${peak?.hour} h (${peak?.sales} ventes)`
    : "Aucune vente aujourd'hui";
  return (
    <div className="flex flex-col gap-1.5">
      <div role="img" aria-label={aria} className="flex h-36 items-end gap-1 border-b border-border">
        {hours.map((h) => {
          const d = data.find((x) => x.hour === h);
          const n = d?.sales ?? 0;
          return (
            <div
              key={h}
              className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1"
              title={`${h} h · ${n} vente${n > 1 ? "s" : ""} · ${formatCents(d?.totalCents ?? 0)}`}
            >
              {d && d === peak && <span className="text-[11px] font-bold tabular-nums">{n}</span>}
              <div
                className={cn("w-full max-w-7 rounded-t-[4px]", n ? "bg-primary hover:bg-primary-strong" : "")}
                style={{ height: `${(n / max) * 100}%` }}
              />
            </div>
          );
        })}
      </div>
      <div className="flex gap-1" aria-hidden>
        {hours.map((h) => (
          <span key={h} className="min-w-0 flex-1 text-center text-[11px] text-muted-foreground tabular-nums">
            {h % 2 === 0 ? `${h}h` : ""}
          </span>
        ))}
      </div>
    </div>
  );
}
