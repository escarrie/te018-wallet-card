import { Page } from "@/components/page";
import { requireAdminPage } from "@/server/auth";
import { listActivitiesBrief, listCategoriesWithCounts, listProducts } from "@/server/queries/catalog";
import { getSettings } from "@/server/services/settings";
import { ProductsManager } from "./products-manager";

export const metadata = { title: "Produits" };

export default async function ProductsPage({ searchParams }: PageProps<"/products">) {
  await requireAdminPage();
  const { stock } = await searchParams;
  const [products, categories, activities, settings] = await Promise.all([
    listProducts(),
    listCategoriesWithCounts(),
    listActivitiesBrief(),
    getSettings(),
  ]);
  return (
    <Page size="wide">
      <ProductsManager
        products={products}
        categories={categories.map(({ id, name, color }) => ({ id, name, color }))}
        activities={activities}
        lowStockThreshold={settings.low_stock_threshold}
        initialLowStock={stock === "low"}
        developerMode={settings.developer_mode}
      />
    </Page>
  );
}
