import { notFound } from "next/navigation";
import { AppHeader } from "@/components/app-header";
import { Page } from "@/components/page";
import { listActivitiesBrief, listCategoriesWithCounts, listProducts } from "@/server/queries/catalog";
import { getSettings } from "@/server/services/settings";
import { ProductForm, type ProductFormData } from "./product-form";

/** Page formulaire produit (mobile / tablette portrait ; sur PC le panneau de /products fait la même chose). */
export async function ProductPage({ id }: { id: string | null }) {
  const [products, categories, activities, settings] = await Promise.all([
    listProducts(),
    listCategoriesWithCounts(),
    listActivitiesBrief(),
    getSettings(),
  ]);
  let product: ProductFormData;
  if (id) {
    const p = products.find((x) => x.id === id);
    if (!p) notFound();
    product = p;
  } else {
    product = {
      id: null,
      name: "",
      categoryId: categories[0]?.id ?? "",
      costCents: 0,
      priceCents: null,
      active: true,
      imageUrl: null,
      activityIds: [],
      sections: [],
      sold: false,
      stockQuantity: null,
    };
  }
  return (
    <Page size="narrow">
      <AppHeader
        title={id ? "Modifier le produit" : "Nouveau produit"}
        backHref="/products"
        backLabel="Retour aux produits"
      />
      <ProductForm
        product={product}
        categories={categories.map(({ id: cid, name, color }) => ({ id: cid, name, color }))}
        activities={activities}
        lowStockThreshold={settings.low_stock_threshold}
        developerMode={settings.developer_mode}
        mergeCandidates={products.map((x) => ({ id: x.id, name: x.name, categoryName: x.categoryName }))}
      />
    </Page>
  );
}
