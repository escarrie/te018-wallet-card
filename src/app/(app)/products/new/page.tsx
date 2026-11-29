import { requireAdminPage } from "@/server/auth";
import { ProductPage } from "../product-page";

export const metadata = { title: "Nouveau produit" };

export default async function NewProductPage() {
  await requireAdminPage();
  return <ProductPage id={null} />;
}
