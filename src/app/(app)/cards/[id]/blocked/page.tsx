import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { CardDetailView } from "@/components/card/card-detail-view";
import { CaisseLayout, CaissePanel } from "@/components/caisse/caisse-panel";
import { requireAdminPage } from "@/server/auth";
import { getCurrentActivity } from "@/server/current-activity";
import { getCardDetail, recentCards } from "@/server/queries/card-detail";

export const metadata = { title: "Carte bloquée" };

/** Carte bloquée scannée : fiche sans aucune action de vente ni de recharge (écran d'alerte complet : plan 06). */
export default async function BlockedCardPage({ params }: PageProps<"/cards/[id]/blocked">) {
  await requireAdminPage();
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const [card, activity, recent] = await Promise.all([getCardDetail(id), getCurrentActivity(), recentCards()]);
  if (!card) notFound();
  if (card.status !== "blocked") redirect(`/cards/${id}`);
  return (
    <CaisseLayout panel={<CaissePanel activity={activity} recent={recent} currentCardId={card.id} />}>
      <CardDetailView card={card} />
    </CaisseLayout>
  );
}
