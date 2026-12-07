import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { requireAdminPage } from "@/server/auth";
import { getCurrentActivity } from "@/server/current-activity";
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

  // Sans activité choisie sur cet appareil : tout le catalogue actif.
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
        stockQuantity: r.product.stockQuantity,
      }))}
    />
  );
}
