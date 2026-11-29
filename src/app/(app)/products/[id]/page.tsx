import { notFound } from "next/navigation";
import { z } from "zod";
import { requireAdminPage } from "@/server/auth";
import { ProductPage } from "../product-page";

export const metadata = { title: "Modifier le produit" };

export default async function EditProductPage({ params }: PageProps<"/products/[id]">) {
  await requireAdminPage();
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  return <ProductPage id={id} />;
}
