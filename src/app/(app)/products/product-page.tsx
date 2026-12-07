import { notFound } from "next/navigation";
import { AppHeader } from "@/components/app-header";
import { Page } from "@/components/page";
import { listActivitiesBrief, listCategoriesWithCounts, listProducts } from "@/server/queries/catalog";
import { ProductForm, type ProductFormData } from "./product-form";

/** Page formulaire produit (mobile / tablette portrait ; sur PC le panneau de /products fait la même chose). */
export async function ProductPage({ id }: { id: string | null }) {
  const [products, categories, activities] = await Promise.all([
    listProducts(),
    listCategoriesWithCounts(),
    listActivitiesBrief(),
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
      />
    </Page>
  );
}
