import { Store } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { AppHeader } from "@/components/app-header";
import { Page } from "@/components/page";
import { EmptyState } from "@/components/states";
import { formatCardNumber } from "@/components/wood-card";
import { requireAdminPage } from "@/server/auth";
import { getCurrentActivity } from "@/server/current-activity";
import { listOpenActivities } from "@/server/queries/activities";
import { getCardHeader } from "@/server/queries/card-header";
import { sellableProducts } from "@/server/services/catalog";
import { SaleScreen } from "./sale-screen";

export const metadata = { title: "Vente" };

export default async function SellPage({ params, searchParams }: PageProps<"/cards/[id]/sell">) {
  await requireAdminPage();
  const [{ id }, { again }] = await Promise.all([params, searchParams]);
  if (!z.string().uuid().safeParse(id).success) notFound();
  const card = await getCardHeader(id);
  if (!card) notFound();
  if (card.status !== "active") redirect(`/cards/${id}`);
  const activity = await getCurrentActivity();

  // Sans activité choisie : on demande d'en choisir une s'il en existe d'ouvertes ; sinon tout le catalogue actif.
  if (!activity && (await listOpenActivities()).length > 0) {
    return (
      <Page>
        <AppHeader
          title={`Vente · ${formatCardNumber(card.number)}`}
          backHref={`/cards/${id}`}
          backLabel="Retour à la fiche"
        />
        <EmptyState
          icon={<Store className="size-12" aria-hidden />}
          title="Choisissez l'activité"
          description="Cet appareil ne vend pour aucune activité : choisissez le point de vente pour afficher ses produits."
          actions={
            <Link
              href="/activities"
              className="flex h-12 items-center justify-center rounded-lg bg-primary px-5 font-bold text-white"
            >
              Choisir l&apos;activité
            </Link>
          }
        />
      </Page>
    );
  }

  const rows = await sellableProducts(activity?.id);
  const categories: { id: string; name: string }[] = [];
  for (const r of rows)
    if (!categories.some((c) => c.id === r.category.id)) categories.push({ id: r.category.id, name: r.category.name });
  return (
    <SaleScreen
      key={typeof again === "string" ? again : "sale"}
      card={card}
      activity={activity ? { name: activity.name } : null}
      categories={categories}
      products={rows.map((r) => ({
        id: r.product.id,
        name: r.product.name,
        priceCents: r.product.priceCents,
        imageUrl: r.product.imageUrl,
        categoryId: r.category.id,
        categoryColor: r.category.color,
      }))}
    />
  );
}
