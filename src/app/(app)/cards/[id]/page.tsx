import { LiveRefresh } from "@/components/live-refresh";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { CardDetailView } from "@/components/card/card-detail-view";
import { CaisseLayout, CaissePanel } from "@/components/caisse/caisse-panel";
import { ScannerListener } from "@/components/scanner/scanner-listener";
import { requireAdminPage } from "@/server/auth";
import { getCurrentActivity } from "@/server/current-activity";
import { getCardDetail, recentCards } from "@/server/queries/card-detail";
import { lastEndedAssignment } from "@/server/queries/members";
import { getSettings } from "@/server/services/settings";

export const metadata = { title: "Fiche carte" };

export default async function CardPage({ params, searchParams }: PageProps<"/cards/[id]">) {
  await requireAdminPage();
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const [card, activity, recent] = await Promise.all([getCardDetail(id), getCurrentActivity(), recentCards()]);
  if (!card) notFound();
  // Une carte bloquée scannée affiche l'alerte ; `?fiche=1` (lien « Voir la fiche ») montre la fiche.
  if (card.status === "blocked" && (await searchParams).fiche !== "1") redirect(`/cards/${id}/blocked`);
  const closed = card.status === "in_stock" || card.status === "returned";
  const [previous, settings] = closed ? await Promise.all([lastEndedAssignment(id), getSettings()]) : [null, null];
  return (
    <CaisseLayout panel={<CaissePanel activity={activity} recent={recent} currentCardId={card.id} />}>
      <ScannerListener />
      <LiveRefresh />
      <CardDetailView
        card={card}
        previous={previous}
        prices={settings ? { card: settings.card_price_cents, engraving: settings.engraving_price_cents } : undefined}
      />
    </CaisseLayout>
  );
}
