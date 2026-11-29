import { Page } from "@/components/page";
import { requireAdminPage } from "@/server/auth";
import { listCategoriesWithCounts } from "@/server/queries/catalog";
import { CategoriesManager } from "./categories-manager";

export const metadata = { title: "Catégories" };

export default async function CategoriesPage() {
  await requireAdminPage();
  const categories = await listCategoriesWithCounts();
  return (
    <Page size="wide" className="lg:max-w-[1180px]">
      <CategoriesManager
        initial={categories.map(({ id, name, color, productCount }) => ({
          id,
          name,
          color,
          productCount: Number(productCount),
        }))}
      />
    </Page>
  );
}
