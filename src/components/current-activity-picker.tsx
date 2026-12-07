import { X } from "lucide-react";
import Link from "next/link";
import { clearActivityAction } from "@/app/(app)/activities/actions";
import { sectionStyle } from "@/components/section-badge";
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
          <span className="text-base font-bold">Où vendez-vous ?</span>
        </span>
        <span className="text-sm font-semibold">Choisir</span>
      </Link>
    );
  }
  const badge = sectionBadge(activity.section);
  return (
    <div className="relative">
      <Link
        href="/activities"
        data-testid="current-activity"
        className="flex h-14 items-center gap-3 rounded-2xl border-[1.5px] border-[#CDD2DB] bg-surface px-3.5"
      >
        <span
          className="flex size-9 items-center justify-center rounded-[10px] text-[11px] font-extrabold"
          style={sectionStyle(activity.section)}
          aria-hidden
        >
          {badge.short}
        </span>
        <span className="flex flex-1 flex-col">
          <span className="text-xs text-muted-foreground">Activité en cours</span>
          <span className="text-base font-bold">{activity.name}</span>
        </span>
        <span className="pr-2 text-sm font-semibold text-primary">Changer</span>
      </Link>
      {/* Badge X rouge : retire l'activité de cet appareil (formulaire → fonctionne sans JS). */}
      <form action={clearActivityAction} className="absolute -top-3 -right-3">
        <button
          type="submit"
          aria-label={`Retirer l'activité en cours (${activity.name})`}
          title="Retirer l'activité en cours"
          className="group flex size-11 items-center justify-center rounded-full"
        >
          <span className="flex size-[22px] items-center justify-center rounded-full bg-danger text-white shadow-[0_0_0_2px_var(--background)] group-hover:bg-[#9A1B12] group-active:scale-95">
            <X className="size-3.5" strokeWidth={3} aria-hidden />
          </span>
        </button>
      </form>
    </div>
  );
}
