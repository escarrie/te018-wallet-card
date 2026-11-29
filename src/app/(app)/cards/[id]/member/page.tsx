import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { AppHeader } from "@/components/app-header";
import { Page } from "@/components/page";
import { formatCardNumber } from "@/components/wood-card";
import { requireAdminPage } from "@/server/auth";
import { getCardDetail } from "@/server/queries/card-detail";
import { MemberForm } from "./member-form";

export const metadata = { title: "Modifier le détenteur" };

export default async function EditMemberPage({ params }: PageProps<"/cards/[id]/member">) {
  await requireAdminPage();
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const card = await getCardDetail(id);
  if (!card) notFound();
  if (!card.member) redirect(`/cards/${id}`);
  return (
    <Page size="narrow">
      <AppHeader
        title="Jeune et contact parent"
        subtitle={`Carte ${formatCardNumber(card.number)}`}
        backHref={`/cards/${id}`}
        backLabel="Retour à la fiche"
      />
      <MemberForm cardId={id} memberId={card.member.id} initial={card.member} />
    </Page>
  );
}
