import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { ScreenLayout } from "@/components/context-panel";
import { Page } from "@/components/page";
import { formatCents } from "@/lib/money";
import { requireAdminPage } from "@/server/auth";
import { getCardDetail } from "@/server/queries/card-detail";
import { getSettings } from "@/server/services/settings";
import { CloseForm } from "./close-form";
import { memberFullName, memberShortName } from "@/lib/member";

export const metadata = { title: "Clôturer la carte" };

export default async function ClosePage({ params }: PageProps<"/cards/[id]/close">) {
  await requireAdminPage();
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const [card, settings] = await Promise.all([getCardDetail(id), getSettings()]);
  if (!card) notFound();
  if (card.status !== "active") redirect(`/cards/${id}`);
  const m = card.member;
  const fullName = memberFullName(m) ?? "Aucun détenteur";
  return (
    <ScreenLayout
      context={{
        kicker: "Clôture",
        title: "Rendre / clôturer",
        subtitle: `Carte rendue : ${formatCents(settings.return_refund_cents)} rendu au détenteur. Départ : le solde est remboursé ou reversé à l'unité.`,
        card: {
          number: card.number,
          name: fullName,
          balance: formatCents(card.balanceCents),
          status: `Active · ${card.engraved ? "gravée" : "non gravée"}`,
        },
        note: "Non gravée → retour en stock. Gravée → archivée.",
      }}
    >
      <Page gap="gap-4">
        <CloseForm
          card={{
            id: card.id,
            number: card.number,
            fullName,
            shortName: memberShortName(m),
            parentName: m?.parentName ?? null,
            engraved: card.engraved,
            balanceCents: card.balanceCents,
          }}
          returnRefundCents={settings.return_refund_cents}
        />
      </Page>
    </ScreenLayout>
  );
}
