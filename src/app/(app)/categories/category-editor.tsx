"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import {
  CATEGORY_COLOR_KEYS,
  CATEGORY_COLORS,
  type CategoryColor,
  categoryColor,
  initialOf,
  productCountLabel,
} from "@/lib/catalog";
import { cn } from "@/lib/utils";
import { deleteCategoryAction, saveCategoryAction } from "./actions";

export interface EditableCategory {
  id: string | null;
  name: string;
  color: string | null;
  productCount: number;
}

/** Panneau d'édition (maquette CategoriesDesk) : aperçu de l'onglet, nom, couleur, Enregistrer / Supprimer. */
export function CategoryEditor({ category, onDone }: { category: EditableCategory; onDone: (id?: string) => void }) {
  const [name, setName] = useState(category.name);
  const [color, setColor] = useState<CategoryColor>((category.color as CategoryColor) ?? "blue");
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const c = categoryColor(color);
  const isNew = category.id === null;
  const canDelete = !isNew && category.productCount === 0;

  function save() {
    setError(undefined);
    start(async () => {
      const res = await saveCategoryAction(category.id, { name, color });
      if (!res.ok) {
        setError(res.fieldErrors?.name ?? res.error);
        return;
      }
      toast.success(isNew ? "Catégorie créée" : "Catégorie enregistrée");
      onDone(res.data.id);
    });
  }

  function remove() {
    if (!category.id) return;
    start(async () => {
      const res = await deleteCategoryAction(category.id!);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      toast.success("Catégorie supprimée");
      onDone();
    });
  }

  return (
    <form
      className="flex flex-col gap-3.5"
      data-testid="category-editor"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <h2 className="text-[17px] font-bold">{isNew ? "Nouvelle catégorie" : "Modifier la catégorie"}</h2>
      <div className="flex items-center gap-3 rounded-[14px] bg-background p-3">
        <span
          className="flex size-[52px] items-center justify-center rounded-[14px] text-[22px] font-extrabold"
          style={{ background: c.bg, color: c.fg }}
          aria-hidden
        >
          {initialOf(name || "?")}
        </span>
        <span className="text-[13px] text-muted-foreground">Aperçu de l&apos;onglet</span>
      </div>
      <label className="flex flex-col gap-1.5 text-[13px] font-bold">
        Nom
        <input
          name="name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={60}
          autoFocus={isNew}
          aria-invalid={Boolean(error)}
          className="h-11 rounded-md border-2 border-primary px-3 text-[15px] font-medium outline-none"
        />
      </label>
      <fieldset>
        <legend className="mb-2 text-[13px] font-bold">Couleur</legend>
        <div className="flex flex-wrap gap-2">
          {CATEGORY_COLOR_KEYS.map((key) => {
            const sw = CATEGORY_COLORS[key];
            const on = key === color;
            return (
              <button
                key={key}
                type="button"
                aria-label={sw.label}
                aria-pressed={on}
                onClick={() => setColor(key)}
                className={cn("size-11 rounded-md", on && "border-[3px] border-white shadow-[0_0_0_2px_#161B26]")}
                style={{ background: sw.fg }}
              />
            );
          })}
        </div>
      </fieldset>
      {!isNew && (
        <div className="rounded-md bg-warning-soft p-3 text-[13px] leading-normal text-[#6B4100]">
          {canDelete
            ? "Aucun produit : cette catégorie peut être supprimée."
            : `Suppression impossible tant que la catégorie contient des produits (${productCountLabel(category.productCount)}).`}
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm font-medium text-danger">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={pending}
          className="h-[46px] flex-1 rounded-md bg-primary text-[15px] font-bold text-white disabled:opacity-60"
        >
          Enregistrer
        </button>
        {!isNew && (
          <button
            type="button"
            onClick={remove}
            disabled={!canDelete || pending}
            className="h-[46px] rounded-md border-[1.5px] border-[#F2A49C] bg-surface px-3.5 text-sm font-semibold text-danger disabled:border-border disabled:text-[#9AA1AE]"
          >
            Supprimer
          </button>
        )}
      </div>
    </form>
  );
}
