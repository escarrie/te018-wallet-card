import { Page } from "@/components/page";
import { requireAdminPage } from "@/server/auth";
import { listActivitiesBrief, listCategoriesWithCounts, listProducts } from "@/server/queries/catalog";
import { ProductsManager } from "./products-manager";

export const metadata = { title: "Produits" };

export default async function ProductsPage() {
  await requireAdminPage();
  const [products, categories, activities] = await Promise.all([
    listProducts(),
    listCategoriesWithCounts(),
    listActivitiesBrief(),
  ]);
  return (
    <Page size="wide">
      <ProductsManager
        products={products}
        categories={categories.map(({ id, name, color }) => ({ id, name, color }))}
        activities={activities}
      />
    </Page>
  );
}
