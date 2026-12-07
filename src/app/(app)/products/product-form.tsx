"use client";

import { Camera } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { ProductThumb } from "@/components/product-thumb";
import { SectionToggleGroup } from "@/components/section-toggle-group";
import { ToggleSwitch } from "@/components/toggle-switch";
import type { Section } from "@/lib/domain";
import { parseEuroToCents } from "@/lib/money";
import { centsToInput, marginLabel } from "@/lib/product-display";
import { cn } from "@/lib/utils";
import { deleteProductAction, saveProductAction, toggleProductAction } from "./actions";
import { type MergeCandidate, MergeProductButton } from "./merge-dialog";
import { StockPanel } from "./stock-panel";

export interface ProductFormData {
  id: string | null;
  name: string;
  categoryId: string;
  costCents: number;
  priceCents: number | null;
  active: boolean;
  imageUrl: string | null;
  activityIds: string[];
  /** Sections du produit (plan 22) ; [] = « Unité ». */
  sections: Section[];
  sold: boolean;
  categoryColor?: string | null;
  /** Stock (plan 25) : null = non suivi. */
  stockQuantity: number | null;
}

/**
 * Formulaire produit (maquettes ProduitForm / panneau de ProduitsDesk) :
 * photo carrée, nom, catégorie, coût, prix, marge en direct, disponibilité, activités.
 */
export function ProductForm({
  product,
  categories,
  activities,
  variant = "page",
  onSaved,
  lowStockThreshold,
  developerMode = false,
  mergeCandidates = [],
}: {
  product: ProductFormData;
  lowStockThreshold: number;
  /** Mode développeur (plan 27) : affiche « Fusionner dans un autre produit… ». */
  developerMode?: boolean;
  mergeCandidates?: MergeCandidate[];
  categories: { id: string; name: string; color: string | null }[];
  activities: { id: string; name: string }[];
  variant?: "page" | "panel";
  onSaved?: (id: string | null) => void;
}) {
  const router = useRouter();
  const [name, setName] = useState(product.name);
  const [categoryId, setCategoryId] = useState(product.categoryId || categories[0]?.id || "");
  const [cost, setCost] = useState(centsToInput(product.costCents));
  const [price, setPrice] = useState(centsToInput(product.priceCents));
  const [active, setActive] = useState(product.active);
  const [activityIds, setActivityIds] = useState(product.activityIds);
  const [sections, setSections] = useState<Section[]>(product.sections);
  const [trackStock, setTrackStock] = useState(false);
  const [initialStock, setInitialStock] = useState("");
  const [preview, setPreview] = useState<string | null>(product.imageUrl);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);
  const isNew = product.id === null;
  const panel = variant === "panel";

  const costCents = parseEuroToCents(cost || "0");
  const priceCents = parseEuroToCents(price);
  const margin = costCents !== null && priceCents !== null ? marginLabel(priceCents, costCents) : "—";
  const negative = costCents !== null && priceCents !== null && priceCents < costCents;
  const color = categories.find((c) => c.id === categoryId)?.color ?? product.categoryColor;

  function submit(form: HTMLFormElement) {
    setError(undefined);
    setErrors({});
    const fd = new FormData(form);
    fd.set("active", active ? "true" : "false");
    fd.set("activitiesSubmitted", "1");
    fd.delete("activityIds");
    for (const id of activityIds) fd.append("activityIds", id);
    fd.set("sectionsSubmitted", "1");
    fd.delete("sections");
    for (const s of sections) fd.append("sections", s);
    if (isNew && trackStock) fd.set("initialStock", initialStock || "0");
    else fd.delete("initialStock");
    start(async () => {
      const res = await saveProductAction(product.id, fd);
      if (!res.ok) {
        setError(res.error);
        setErrors(res.fieldErrors ?? {});
        return;
      }
      toast.success(isNew ? "Produit créé" : "Produit enregistré");
      if (onSaved) onSaved(res.data.id);
      else router.push("/products");
      router.refresh();
    });
  }

  function remove() {
    if (!product.id) return;
    start(async () => {
      const res = product.sold ? await toggleProductAction(product.id!, false) : await deleteProductAction(product.id!);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      toast.success(product.sold ? "Produit désactivé (historique conservé)" : "Produit supprimé");
      if (onSaved) onSaved(null);
      else router.push("/products");
      router.refresh();
    });
  }

  const input = cn(
    "w-full min-w-0 rounded-lg border-[1.5px] border-[#CDD2DB] bg-surface outline-none focus:border-2 focus:border-primary",
    panel ? "h-11 rounded-md px-3 text-[15px]" : "h-[54px] px-3.5 text-base",
  );
  const label = cn("flex flex-col font-bold", panel ? "gap-1.5 text-[13px]" : "gap-1.5 text-sm");

  return (
    <form
      className={cn("flex flex-1 flex-col", panel ? "gap-3" : "gap-4")}
      data-testid="product-form"
      onSubmit={(e) => {
        e.preventDefault();
        submit(e.currentTarget);
      }}
    >
      <div className={cn("flex items-center", panel ? "gap-3" : "gap-3.5")}>
        <ProductThumb
          name={name}
          imageUrl={preview}
          color={color}
          className={panel ? "size-[72px] rounded-2xl" : "size-[104px] rounded-[20px]"}
          textClassName={panel ? "text-[28px]" : "text-[40px]"}
        />
        <div className="flex flex-1 flex-col gap-2">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className={cn(
              "flex items-center justify-center gap-2 border-[1.5px] border-dashed border-[#9AA1AE] bg-surface font-semibold",
              panel ? "h-11 rounded-md text-sm" : "h-12 rounded-[14px] text-[15px]",
            )}
          >
            <Camera className="size-5" aria-hidden />
            {preview ? "Changer la photo" : "Ajouter une photo"}
          </button>
          {!panel && (
            <span className="text-xs text-muted-foreground">Photo carrée, prise au téléphone ou importée.</span>
          )}
          <input
            ref={fileRef}
            type="file"
            name="photo"
            accept="image/*"
            className="sr-only"
            aria-label="Photo du produit"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) setPreview(URL.createObjectURL(f));
            }}
          />
        </div>
      </div>

      <label className={label}>
        Nom
        <input
          name="name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={60}
          className={cn(input, "font-medium")}
          aria-invalid={Boolean(errors.name)}
        />
        {errors.name && <span className="text-xs font-medium text-danger">{errors.name}</span>}
      </label>

      <label className={label}>
        Catégorie
        <select
          name="categoryId"
          value={categoryId}
          onChange={(e) => setCategoryId(e.target.value)}
          className={cn(input, "font-normal")}
        >
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        {errors.categoryId && <span className="text-xs font-medium text-danger">{errors.categoryId}</span>}
      </label>

      <div className={cn("grid grid-cols-2", panel ? "gap-2.5" : "gap-3")}>
        <label className={label}>
          Coût d&apos;achat
          <input
            name="cost"
            inputMode="decimal"
            placeholder="0,00"
            value={cost}
            onChange={(e) => setCost(e.target.value)}
            className={cn(input, "font-semibold tabular-nums")}
            aria-invalid={Boolean(errors.cost)}
          />
          {errors.cost && <span className="text-xs font-medium text-danger">{errors.cost}</span>}
        </label>
        <label className={label}>
          Prix de vente
          <input
            name="price"
            inputMode="decimal"
            placeholder="0,00"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            className={cn(input, "border-2 border-primary font-bold tabular-nums")}
            aria-invalid={Boolean(errors.price)}
          />
          {errors.price && <span className="text-xs font-medium text-danger">{errors.price}</span>}
        </label>
      </div>

      <div
        data-testid="margin"
        className={cn(
          "flex items-center justify-between font-semibold",
          negative ? "bg-danger-soft text-danger" : "bg-success-soft text-[#14593A]",
          panel ? "rounded-md px-3 py-2.5 text-sm" : "rounded-2xl px-4 py-3.5",
        )}
      >
        <span className={panel ? "" : "text-[15px]"}>{panel ? "Marge" : "Marge calculée"}</span>
        <span className={cn("tabular-nums", panel ? "" : "text-xl font-extrabold")}>{margin}</span>
      </div>

      <div
        className={cn(
          "flex items-center gap-3.5 border border-border bg-surface",
          panel ? "rounded-md p-3" : "rounded-2xl px-4 py-3.5",
        )}
      >
        <div className="flex flex-1 flex-col gap-0.5">
          <span className="text-[15px] font-bold">Disponible à la vente</span>
          <span className="text-[13px] text-muted-foreground">
            Désactivé, il est masqué sans perdre son historique.
          </span>
        </div>
        <ToggleSwitch checked={active} onChange={setActive} label="Disponible à la vente" />
      </div>

      {isNew ? (
        <div
          data-testid="stock-new"
          className={cn(
            "flex flex-col gap-3 border border-border bg-surface",
            panel ? "rounded-md p-3" : "rounded-2xl px-4 py-3.5",
          )}
        >
          <div className="flex items-center gap-3.5">
            <div className="flex flex-1 flex-col gap-0.5">
              <span className="text-[15px] font-bold">Suivre le stock</span>
              <span className="text-[13px] text-muted-foreground">Sinon, la vente est illimitée.</span>
            </div>
            <ToggleSwitch checked={trackStock} onChange={setTrackStock} label="Suivre le stock" />
          </div>
          {trackStock && (
            <label className={label}>
              Quantité en stock
              <input
                name="initialStock"
                inputMode="numeric"
                pattern="[0-9]*"
                placeholder="0"
                value={initialStock}
                onChange={(e) => setInitialStock(e.target.value.replace(/\D/g, ""))}
                className={cn(input, "font-semibold tabular-nums")}
                aria-invalid={Boolean(errors.initialStock)}
              />
              {errors.initialStock && <span className="text-xs font-medium text-danger">{errors.initialStock}</span>}
            </label>
          )}
        </div>
      ) : (
        <StockPanel
          productId={product.id!}
          productName={product.name}
          quantity={product.stockQuantity}
          threshold={lowStockThreshold}
          compact={panel}
        />
      )}

      <fieldset className="flex flex-col gap-1.5" data-testid="product-sections">
        <legend className="mb-1.5 text-[13px] font-bold">Sections</legend>
        <SectionToggleGroup value={sections} onChange={setSections} size={panel ? "sm" : "md"} />
        <span className="text-xs text-muted-foreground">
          Aucune = produit commun à l&apos;unité. L&apos;argent de ses ventes revient à ces sections, ventes déjà faites
          comprises.
        </span>
        {errors.sections && <span className="text-xs font-medium text-danger">{errors.sections}</span>}
      </fieldset>

      {activities.length > 0 && (
        <fieldset className="flex flex-col gap-1.5">
          <legend className="mb-1.5 text-[13px] font-bold">Vendu dans les activités</legend>
          {activities.map((a) => (
            <label key={a.id} className="flex min-h-11 items-center gap-2.5 text-sm">
              <input
                type="checkbox"
                checked={activityIds.includes(a.id)}
                onChange={(e) =>
                  setActivityIds((ids) => (e.target.checked ? [...ids, a.id] : ids.filter((i) => i !== a.id)))
                }
                className="size-[18px] accent-primary"
              />
              {a.name}
            </label>
          ))}
        </fieldset>
      )}

      {error && (
        <p role="alert" className="text-sm font-medium text-danger">
          {error}
        </p>
      )}

      <div className={cn(panel ? "mt-1 flex gap-2" : "mt-auto flex flex-col gap-2 pt-2")}>
        <button
          type="submit"
          disabled={pending}
          className={cn(
            "bg-primary font-bold text-white disabled:opacity-60",
            panel ? "h-[46px] flex-1 rounded-md text-[15px]" : "h-[58px] rounded-xl text-[17px]",
          )}
        >
          Enregistrer
        </button>
        {!isNew && (
          <button
            type="button"
            onClick={remove}
            disabled={pending}
            className={cn(
              "font-semibold text-danger",
              panel
                ? "h-[46px] rounded-md border-[1.5px] border-[#F2A49C] bg-surface px-3.5 text-sm"
                : "h-12 text-[15px]",
            )}
          >
            {product.sold
              ? panel
                ? "Désactiver"
                : "Désactiver le produit"
              : panel
                ? "Supprimer"
                : "Supprimer le produit"}
          </button>
        )}
      </div>
      {!isNew && product.sold && !panel && (
        <p className="text-center text-xs text-muted-foreground">
          Déjà vendu : il ne peut plus être supprimé, seulement désactivé.
        </p>
      )}
      {!isNew && developerMode && (
        <MergeProductButton
          product={{ id: product.id!, name: product.name }}
          candidates={mergeCandidates}
          compact={panel}
        />
      )}
    </form>
  );
}
