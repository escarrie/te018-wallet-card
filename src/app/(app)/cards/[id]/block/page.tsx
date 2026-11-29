import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { ScreenLayout } from "@/components/context-panel";
import { Page } from "@/components/page";
import { LOST_STEPS } from "@/lib/card-lifecycle";
import { STATUS_LABELS_SHORT } from "@/lib/card-status";
import { formatCents } from "@/lib/money";
import { requireAdminPage } from "@/server/auth";
import { getCardHeader } from "@/server/queries/card-header";
import { BlockForm } from "./block-form";

export const metadata = { title: "Bloquer la carte" };

export default async function BlockPage({ params }: PageProps<"/cards/[id]/block">) {
  await requireAdminPage();
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const card = await getCardHeader(id);
  if (!card) notFound();
  if (card.status === "blocked") redirect(`/cards/${id}/blocked`);
  if (card.status !== "active") redirect(`/cards/${id}`);
  return (
    <ScreenLayout
      context={{
        kicker: "Carte perdue",
        title: "Bloquer la carte",
        steps: LOST_STEPS,
        current: 1,
        card: {
          number: card.number,
          name: card.fullName,
          balance: formatCents(card.balanceCents),
          status: STATUS_LABELS_SHORT[card.status],
        },
        note: "La nouvelle carte est vendue au prix normal, le transfert du solde est gratuit.",
      }}
    >
      <Page gap="gap-4">
        <BlockForm card={card} />
      </Page>
    </ScreenLayout>
  );
}
