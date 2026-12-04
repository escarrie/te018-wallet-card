import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { BLOCK_REASON_LABELS } from "@/lib/domain";
import { requireAdminPage } from "@/server/auth";
import { getBlockInfo, getCardHeader } from "@/server/queries/card-header";
import { nextFreeCardNumber } from "@/server/queries/members";
import { getSettings } from "@/server/services/settings";
import { ReplaceScreen } from "./replace-screen";

export const metadata = { title: "Remplacer une carte perdue" };

export default async function ReplacePage({ params }: PageProps<"/cards/[id]/replace">) {
  await requireAdminPage();
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const [card, block, settings, suggested] = await Promise.all([
    getCardHeader(id),
    getBlockInfo(id),
    getSettings(),
    nextFreeCardNumber(),
  ]);
  if (!card) notFound();
  if (card.status !== "blocked" || !card.hasMember) redirect(`/cards/${id}`);
  return (
    <ReplaceScreen
      card={{
        id: card.id,
        number: card.number,
        fullName: card.fullName,
        shortName: card.shortName,
        engravingName: card.engravingName,
        holder: card.holder,
        balanceCents: card.balanceCents,
        reason: block?.reason ? BLOCK_REASON_LABELS[block.reason] : "Bloquée",
      }}
      prices={{ cardPriceCents: settings.card_price_cents, engravingPriceCents: settings.engraving_price_cents }}
      suggestedNumber={suggested}
    />
  );
}
