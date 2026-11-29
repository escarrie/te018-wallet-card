import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { isNormalizedUid } from "@/lib/uid";
import { requireAdminPage } from "@/server/auth";
import { getCardHeader } from "@/server/queries/card-header";
import { findCardByUid } from "@/server/queries/cards";
import { nextFreeCardNumber } from "@/server/queries/members";
import { getSettings } from "@/server/services/settings";
import { CardWizard } from "./card-wizard";

export const metadata = { title: "Vente d'une carte" };

/** `/cards/new` : vente d'une carte ; `?uid=` depuis « carte inconnue » ; `?reassign=` revente d'une carte en stock. */
export default async function NewCardPage({ searchParams }: PageProps<"/cards/new">) {
  await requireAdminPage();
  const { uid, reassign, again } = await searchParams;
  const settings = await getSettings();
  let initialUid: string | null = null;
  let reassignCard: { cardId: string; number: number; uid: string } | null = null;

  if (typeof reassign === "string") {
    if (!z.string().uuid().safeParse(reassign).success) notFound();
    const card = await getCardHeader(reassign);
    if (!card) notFound();
    if (card.status !== "in_stock") redirect(`/cards/${reassign}`);
    reassignCard = { cardId: card.id, number: card.number, uid: card.uid };
  } else if (typeof uid === "string" && isNormalizedUid(uid)) {
    const existing = await findCardByUid(uid);
    if (existing?.status === "in_stock") redirect(`/cards/new?reassign=${existing.id}`);
    if (existing) redirect(`/cards/${existing.id}`);
    initialUid = uid;
  }

  return (
    <CardWizard
      key={`${reassignCard?.cardId ?? initialUid ?? "new"}-${typeof again === "string" ? again : ""}`}
      prices={{ cardPriceCents: settings.card_price_cents, engravingPriceCents: settings.engraving_price_cents }}
      initialUid={initialUid}
      reassign={reassignCard}
      suggestedNumber={await nextFreeCardNumber()}
    />
  );
}
