import Link from "next/link";
import { sectionBadge } from "@/lib/activities";
import type { Section } from "@/lib/domain";

/** Bandeau « Activité en cours · Changer » de l'accueil caisse (maquette Main). */
export function CurrentActivityPicker({ activity }: { activity: { name: string; section: Section | null } | null }) {
  if (!activity) {
    return (
      <Link
        href="/activities"
        data-testid="current-activity"
        className="flex h-14 items-center gap-3 rounded-2xl border-[1.5px] border-dashed border-primary bg-primary-soft px-3.5 text-primary-strong"
      >
        <span className="flex flex-1 flex-col">
          <span className="text-xs">Aucune activité choisie</span>
          <span className="text-base font-bold">Choisir l&apos;activité où vous vendez</span>
        </span>
        <span className="text-sm font-semibold">Choisir</span>
      </Link>
    );
  }
  const badge = sectionBadge(activity.section);
  return (
    <Link
      href="/activities"
      data-testid="current-activity"
      className="flex h-14 items-center gap-3 rounded-2xl border-[1.5px] border-[#CDD2DB] bg-surface px-3.5"
    >
      <span
        className="flex size-9 items-center justify-center rounded-[10px] text-[11px] font-extrabold"
        style={{ background: badge.bg, color: badge.fg }}
        aria-hidden
      >
        {badge.short}
      </span>
      <span className="flex flex-1 flex-col">
        <span className="text-xs text-muted-foreground">Activité en cours</span>
        <span className="text-base font-bold">{activity.name}</span>
      </span>
      <span className="text-sm font-semibold text-primary">Changer</span>
    </Link>
  );
}
