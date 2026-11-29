import { notFound } from "next/navigation";
import { AppHeader } from "@/components/app-header";
import { ScreenLayout } from "@/components/context-panel";
import { Page } from "@/components/page";
import { catalogForActivity, getActivity } from "@/server/queries/activities";
import { ActivityForm, type ActivityFormData } from "./activity-form";

export async function ActivityPage({ id }: { id: string | null }) {
  let activity: ActivityFormData = { id: null, name: "", section: null, startsOn: null, isOpen: true, productIds: [] };
  if (id) {
    const a = await getActivity(id);
    if (!a) notFound();
    activity = {
      id: a.id,
      name: a.name,
      section: a.section,
      startsOn: a.startsOn,
      isOpen: a.isOpen,
      productIds: a.productIds,
    };
  }
  const groups = await catalogForActivity(activity.productIds);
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
        <ActivityForm activity={activity} groups={groups} />
      </Page>
    </ScreenLayout>
  );
}
