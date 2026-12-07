import { Check, Pencil, Plus } from "lucide-react";
import Link from "next/link";
import { AppHeader } from "@/components/app-header";
import { ScreenLayout } from "@/components/context-panel";
import { Page } from "@/components/page";
import { SectionBadge, sectionStyle } from "@/components/section-badge";
import { EmptyState } from "@/components/states";
import {
  ACTIVITY_STATUS_LABELS,
  activityStatus,
  chipPreview,
  monthYearLabel,
  productsLabel,
  sectionBadge,
  todayIso,
} from "@/lib/activities";
import { formatDate } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { requireAdminPage } from "@/server/auth";
import { getCurrentActivity } from "@/server/current-activity";
import { listActivitiesWithProducts } from "@/server/queries/activities";
import { selectActivityAction } from "./actions";

export const metadata = { title: "Activités" };

const BADGE = {
  planned: "bg-warning-soft text-warning",
  ended: "bg-[#EEF0F4] text-[#3B4456]",
  open: "bg-success-soft text-success",
} as const;

/** Écran Activités (maquettes Activites / TabActivites). */
export default async function ActivitiesPage({ searchParams }: PageProps<"/activities">) {
  await requireAdminPage();
  const [list, current, { closed }] = await Promise.all([
    listActivitiesWithProducts(),
    getCurrentActivity(),
    searchParams,
  ]);
  const today = todayIso();
  const open = list.filter((a) => activityStatus(a, today) === "open");
  const other = list.filter((a) => activityStatus(a, today) !== "open");

  return (
    <ScreenLayout
      context={{
        kicker: "Points de vente",
        title: "Activités",
        subtitle: "Chaque activité (bar, camp, fancy-fair…) a sa propre liste de produits.",
        note: "L'activité choisie s'applique à cet appareil uniquement.",
      }}
    >
      <Page gap="gap-3.5">
        <AppHeader
          title="Activités"
          backHref="/"
          right={
            <Link
              href="/activities/new"
              className="flex h-11 items-center gap-1.5 rounded-[14px] bg-primary px-3.5 text-[15px] font-bold text-white"
            >
              <Plus className="size-[18px]" aria-hidden />
              Créer
            </Link>
          }
        />
        <p className="text-sm leading-normal text-muted-foreground">
          Chaque activité est un point de vente avec sa propre liste de produits. Choisissez celle où vous vendez.
        </p>
        {closed && (
          <p role="alert" className="rounded-lg bg-warning-soft p-3 text-sm font-medium text-[#6B4100]">
            Cette activité est fermée à la vente : choisissez une activité ouverte.
          </p>
        )}

        <h2 className="mt-1 text-[13px] font-bold tracking-[1px] text-muted-foreground uppercase">Ouvertes</h2>
        {open.length === 0 ? (
          <EmptyState
            title="Aucune activité ouverte"
            description="Créez une activité ou ouvrez-en une à la vente pour pouvoir vendre."
          />
        ) : (
          open.map((a) => {
            const badge = sectionBadge(a.section);
            const isCurrent = current?.id === a.id;
            const meta = [
              a.startsOn ? formatDate(new Date(`${a.startsOn}T12:00:00`)) : badge.label,
              productsLabel(a.productNames.length),
            ].join(" · ");
            return (
              <article
                key={a.id}
                data-testid="activity-card"
                data-name={a.name}
                data-current={isCurrent}
                className={cn(
                  "flex flex-col gap-3 rounded-[20px] bg-surface p-3.5",
                  isCurrent ? "border-2 border-primary" : "border border-border",
                )}
              >
                <div className="flex items-center gap-3">
                  <span
                    data-testid="section-badge"
                    data-section={a.section ?? "unit"}
                    className="flex size-12 shrink-0 items-center justify-center rounded-[14px] text-[15px] font-extrabold"
                    style={sectionStyle(a.section)}
                    aria-hidden
                  >
                    {badge.short}
                  </span>
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="truncate text-[17px] font-bold">{a.name}</span>
                    <span className="text-[13px] text-muted-foreground">{meta}</span>
                  </div>
                  <Link
                    href={`/activities/${a.id}`}
                    aria-label={`Modifier ${a.name}`}
                    className="flex size-11 items-center justify-center rounded-md bg-background text-[#3B4456]"
                  >
                    <Pencil className="size-[18px]" aria-hidden />
                  </Link>
                </div>
                {a.productNames.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {chipPreview(a.productNames).map((c) => (
                      <span
                        key={c}
                        className="rounded-full border border-border bg-background px-2.5 py-[5px] text-[13px] font-medium"
                      >
                        {c}
                      </span>
                    ))}
                  </div>
                )}
                {isCurrent ? (
                  <span className="flex h-11 items-center gap-2 rounded-[14px] bg-primary-soft px-3.5 text-[15px] font-bold text-primary-strong">
                    <Check className="size-5" aria-hidden />
                    Activité en cours sur cet appareil
                  </span>
                ) : (
                  <form action={selectActivityAction}>
                    <input type="hidden" name="activityId" value={a.id} />
                    <button
                      type="submit"
                      className="flex h-11 w-full items-center justify-center rounded-[14px] border-[1.5px] border-primary text-[15px] font-bold text-primary"
                    >
                      Vendre pour cette activité
                    </button>
                  </form>
                )}
              </article>
            );
          })
        )}

        {other.length > 0 && (
          <>
            <h2 className="mt-2 text-[13px] font-bold tracking-[1px] text-muted-foreground uppercase">
              Planifiées et terminées
            </h2>
            <ul className="overflow-hidden rounded-[18px] border border-border bg-surface">
              {other.map((a) => {
                const status = activityStatus(a, today);
                return (
                  <li key={a.id} className="border-b border-[#EEF0F4] last:border-b-0">
                    <Link
                      href={`/activities/${a.id}`}
                      className="flex min-h-14 items-center gap-3 px-3.5 py-3"
                      data-testid="activity-other"
                      data-name={a.name}
                    >
                      <div className="flex flex-1 flex-col gap-0.5">
                        <span className="text-[15px] font-semibold">{a.name}</span>
                        <span className="text-xs text-muted-foreground">
                          {[
                            a.startsOn ? monthYearLabel(a.startsOn) : sectionBadge(a.section).label,
                            productsLabel(a.productIds.length),
                          ].join(" · ")}
                        </span>
                      </div>
                      {a.section && <SectionBadge section={a.section} size="xs" />}
                      <span className={cn("rounded-full px-2.5 py-1 text-xs font-bold", BADGE[status])}>
                        {ACTIVITY_STATUS_LABELS[status]}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </Page>
    </ScreenLayout>
  );
}
