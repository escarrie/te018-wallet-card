import { notFound } from "next/navigation";
import { AppHeader } from "@/components/app-header";
import { ScreenLayout } from "@/components/context-panel";
import { Page } from "@/components/page";
import { SectionBadge } from "@/components/section-badge";
import { formatCents } from "@/lib/money";
import { catalogForActivity, getActivity } from "@/server/queries/activities";
import { sectionEarnings } from "@/server/queries/dashboard";
import { ActivityForm, type ActivityFormData } from "./activity-form";

export async function ActivityPage({ id }: { id: string | null }) {
  let activity: ActivityFormData = { id: null, name: "", sections: [], startsOn: null, isOpen: true, productIds: [] };
  if (id) {
    const a = await getActivity(id);
    if (!a) notFound();
    activity = {
      id: a.id,
      name: a.name,
      sections: a.sections,
      startsOn: a.startsOn,
      isOpen: a.isOpen,
      productIds: a.productIds,
    };
  }
  const groups = await catalogForActivity(activity.productIds);
  // Plan 26 : ce que l'activité a rapporté à chaque section (toutes périodes), selon la règle de répartition.
  const earned = activity.id
    ? (await sectionEarnings({ period: "all", activityId: activity.id })).filter((e) => e.revenueCents !== 0)
    : [];
  const title = activity.id ? activity.name : "Nouvelle activité";
  return (
    <ScreenLayout
      context={{
        kicker: "Activités",
        title,
        subtitle: "Cochez les produits du catalogue vendus à ce point de vente.",
        note: "Les prix sont ceux du catalogue (Produits).",
      }}
    >
      <Page gap="gap-3.5">
        <AppHeader title={title} backHref="/activities" backLabel="Retour aux activités" />
        {earned.length > 0 && (
          <section
            className="flex flex-col gap-2 rounded-[20px] border border-border bg-surface p-4"
            data-testid="activity-earnings"
          >
            <h2 className="text-[15px] font-bold">Reversé par section</h2>
            <ul className="flex flex-col gap-1.5">
              {earned.map((e) => (
                <li
                  key={e.beneficiary}
                  className="flex items-center justify-between gap-3 text-sm"
                  data-beneficiary={e.beneficiary}
                >
                  <SectionBadge section={e.beneficiary === "unit" ? null : e.beneficiary} variant="label" size="xs" />
                  <span className="text-right tabular-nums">
                    <b>{formatCents(e.marginCents)}</b>{" "}
                    <span className="text-muted-foreground">de marge · ventes {formatCents(e.revenueCents)}</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
        <ActivityForm activity={activity} groups={groups} />
      </Page>
    </ScreenLayout>
  );
}
