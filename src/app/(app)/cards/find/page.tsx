import { SearchX } from "lucide-react";
import { redirect } from "next/navigation";
import { AppHeader } from "@/components/app-header";
import { CardNumberSearch } from "@/components/card-number-search";
import { parseCardNumber } from "@/lib/card-number";
import { Page } from "@/components/page";
import { EmptyState } from "@/components/states";
import { formatCardNumber } from "@/components/wood-card";
import { cardHref } from "@/lib/card-routes";
import { requireAdminPage } from "@/server/auth";
import { findCardByNumber } from "@/server/queries/cards";

export const metadata = { title: "Recherche de carte" };

/** Recherche par numéro gravé : redirige vers la fiche, sinon « carte introuvable ». */
export default async function FindCardPage({ searchParams }: PageProps<"/cards/find">) {
  await requireAdminPage();
  const { number } = await searchParams;
  const n = typeof number === "string" ? parseCardNumber(number) : null;
  if (n !== null) {
    const card = await findCardByNumber(n);
    if (card) redirect(cardHref(card));
  }
  return (
    <Page>
      <AppHeader title="Recherche de carte" backHref="/" />
      <EmptyState
        icon={<SearchX className="size-12" aria-hidden />}
        title={n !== null ? `Carte ${formatCardNumber(n)} introuvable` : "Numéro invalide"}
        description="Vérifiez le numéro gravé sur la carte en bois, ou scannez-la."
      />
      <CardNumberSearch label="Numéro de la carte" autoFocus />
    </Page>
  );
}
