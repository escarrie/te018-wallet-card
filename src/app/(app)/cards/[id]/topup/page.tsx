import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { ScreenLayout } from "@/components/context-panel";
import { Page } from "@/components/page";
import { STATUS_LABELS_SHORT } from "@/lib/card-status";
import { formatCents } from "@/lib/money";
import { requireAdminPage } from "@/server/auth";
import { getCardHeader } from "@/server/queries/card-header";
import { TopupScreen } from "./topup-screen";

export const metadata = { title: "Recharge" };

export default async function TopupPage({ params, searchParams }: PageProps<"/cards/[id]/topup">) {
  await requireAdminPage();
  const [{ id }, { mode }] = await Promise.all([params, searchParams]);
  if (!z.string().uuid().safeParse(id).success) notFound();
  const card = await getCardHeader(id);
  if (!card) notFound();
  if (card.status !== "active") redirect(`/cards/${id}`);
  return (
    <ScreenLayout
      context={{
        kicker: "Caisse",
        title: "Recharge ou débit",
        subtitle: "Les parents donnent l'argent en main propre, l'animateur crédite la carte.",
        card: {
          number: card.number,
          name: card.fullName,
          balance: formatCents(card.balanceCents),
          status: STATUS_LABELS_SHORT[card.status],
        },
        note: "Le solde ne peut jamais devenir négatif : un débit plus grand que le solde est refusé.",
      }}
    >
      <Page gap="gap-3">
        <TopupScreen card={card} initialMode={mode === "debit" ? "debit" : "credit"} />
      </Page>
    </ScreenLayout>
  );
}
