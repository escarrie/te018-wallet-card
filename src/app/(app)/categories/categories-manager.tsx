"use client";

import {
  closestCenter,
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, Pencil, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { AppHeader } from "@/components/app-header";
import { EmptyState } from "@/components/states";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { DESKTOP_QUERY, useMediaQuery } from "@/hooks/use-media-query";
import { categoryColor, initialOf, productCountLabel } from "@/lib/catalog";
import { cn } from "@/lib/utils";
import { deleteCategoryAction, reorderCategoriesAction } from "./actions";
import { CategoryEditor, type EditableCategory } from "./category-editor";

export interface CategoryItem {
  id: string;
  name: string;
  color: string | null;
  productCount: number;
}

function SortableRow({
  cat,
  position,
  selected,
  onEdit,
  onDelete,
}: {
  cat: CategoryItem;
  position: number;
  selected: boolean;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: cat.id,
  });
  const c = categoryColor(cat.color);
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      data-testid="category-row"
      data-name={cat.name}
      className={cn(
        "flex items-center gap-2.5 rounded-[18px] bg-surface py-2.5 pr-2.5 pl-1 lg:gap-3.5 lg:rounded-2xl lg:py-3 lg:pr-4 lg:pl-2",
        isDragging && "relative z-10 shadow-[0_12px_28px_rgba(22,27,38,.18)]",
        selected && "lg:shadow-[0_0_0_2px_var(--color-primary)]",
      )}
    >
      <button
        ref={setActivatorNodeRef}
        type="button"
        aria-label={`Déplacer ${cat.name}`}
        className="flex h-11 w-9 shrink-0 cursor-grab touch-none items-center justify-center text-[#9AA1AE] lg:w-8"
        {...attributes}
        {...listeners}
      >
        <GripVertical className="size-5" aria-hidden />
      </button>
      <span className="hidden w-6 font-extrabold text-muted-foreground lg:inline">{position}</span>
      <span
        className="flex size-11 shrink-0 items-center justify-center rounded-[14px] text-lg font-extrabold lg:rounded-md"
        style={{ background: c.bg, color: c.fg }}
        aria-hidden
      >
        {initialOf(cat.name)}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5 lg:flex-row lg:items-center lg:gap-3.5">
        <span className="truncate text-base font-bold lg:flex-1">{cat.name}</span>
        <span className="text-[13px] whitespace-nowrap text-muted-foreground lg:text-sm">
          {productCountLabel(cat.productCount)}
        </span>
      </div>
      <button
        type="button"
        onClick={onEdit}
        aria-label={`Modifier ${cat.name}`}
        className="flex size-11 items-center justify-center rounded-md bg-background text-[#3B4456] lg:hidden"
      >
        <Pencil className="size-[18px]" aria-hidden />
      </button>
      <button
        type="button"
        onClick={onDelete}
        aria-label={`Supprimer ${cat.name}`}
        className="flex size-11 items-center justify-center rounded-md bg-background text-danger lg:hidden"
      >
        <Trash2 className="size-[18px]" aria-hidden />
      </button>
      <button
        type="button"
        onClick={onEdit}
        className="hidden h-10 rounded-[10px] border-[1.5px] border-[#CDD2DB] bg-surface px-3.5 text-sm font-semibold lg:block"
      >
        Modifier
      </button>
    </li>
  );
}

/** Écran Catégories : liste réordonnable (drag & drop tactile), édition en panneau (PC) ou feuille (mobile). */
export function CategoriesManager({ initial }: { initial: CategoryItem[] }) {
  const router = useRouter();
  const isDesktop = useMediaQuery(DESKTOP_QUERY);
  const [items, setItems] = useState(initial);
  const [syncedFrom, setSyncedFrom] = useState(initial);
  const [editing, setEditing] = useState<EditableCategory | null>(null);
  const [toDelete, setToDelete] = useState<CategoryItem | null>(null);
  const [pending, start] = useTransition();
  if (initial !== syncedFrom) {
    setSyncedFrom(initial);
    setItems(initial);
  }

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function onDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    const from = items.findIndex((i) => i.id === active.id);
    const to = items.findIndex((i) => i.id === over.id);
    const next = arrayMove(items, from, to);
    setItems(next);
    start(async () => {
      const res = await reorderCategoriesAction(next.map((i) => i.id));
      if (!res.ok) {
        toast.error(res.error);
        setItems(items);
      } else toast.success("Ordre des onglets enregistré");
    });
  }

  const desktopSelection =
    editing ?? (items[0] ? { ...items[0] } : { id: null, name: "", color: "blue", productCount: 0 });
  const startNew = () => setEditing({ id: null, name: "", color: "blue", productCount: 0 });
  const done = (id?: string) => {
    router.refresh();
    if (isDesktop && id) {
      const found = items.find((i) => i.id === id);
      setEditing(found ? { ...found } : null);
    } else setEditing(null);
  };

  function confirmDelete() {
    if (!toDelete) return;
    const target = toDelete;
    start(async () => {
      const res = await deleteCategoryAction(target.id);
      setToDelete(null);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Catégorie supprimée");
      router.refresh();
    });
  }

  const list = items.length ? (
    <DndContext id="categories-dnd" sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={items.map((i) => i.id)} strategy={verticalListSortingStrategy}>
        <ol className="flex min-w-0 flex-col gap-2" aria-busy={pending}>
          {items.map((cat, i) => (
            <SortableRow
              key={cat.id}
              cat={cat}
              position={i + 1}
              selected={isDesktop && desktopSelection.id === cat.id}
              onEdit={() => setEditing({ ...cat })}
              onDelete={() =>
                cat.productCount > 0
                  ? toast.error(`« ${cat.name} » contient encore des produits : suppression impossible.`)
                  : setToDelete(cat)
              }
            />
          ))}
        </ol>
      </SortableContext>
    </DndContext>
  ) : (
    <EmptyState
      title="Aucune catégorie"
      description="Créez une première catégorie (Boissons, Snacks…) pour ranger vos produits."
    />
  );

  return (
    <>
      {/* En-tête mobile / tablette portrait */}
      <div className="flex flex-col gap-4 lg:hidden">
        <AppHeader
          title="Catégories"
          backHref="/"
          right={
            <Link href="/products" className="px-1 py-2.5 text-[15px] font-semibold text-primary">
              Produits
            </Link>
          }
        />
        <p className="text-sm text-muted-foreground">
          Maintenez <GripVertical className="inline size-4 align-[-3px]" aria-label="la poignée" /> puis glissez pour
          changer l&apos;ordre des onglets de vente.
        </p>
      </div>
      {/* En-tête PC (maquette CategoriesDesk) */}
      <header className="hidden flex-wrap items-center gap-3 lg:flex">
        <div className="flex flex-1 flex-col gap-0.5">
          <h1 className="text-[26px] font-extrabold">Catégories</h1>
          <span className="text-sm text-muted-foreground">
            Glissez les lignes pour définir l&apos;ordre des onglets à la vente.
          </span>
        </div>
        <button
          type="button"
          onClick={startNew}
          className="h-11 rounded-md bg-primary px-4 text-sm font-bold text-white"
        >
          + Nouvelle catégorie
        </button>
      </header>

      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        {list}
        {isDesktop && (
          <aside className="flex flex-col rounded-[18px] border border-border bg-surface p-[18px]">
            <CategoryEditor key={`${desktopSelection.id ?? "new"}`} category={desktopSelection} onDone={done} />
          </aside>
        )}
      </div>

      <p className="text-[13px] leading-normal text-muted-foreground lg:hidden">
        Une catégorie qui contient encore des produits ne peut pas être supprimée : déplacez ou désactivez d&apos;abord
        ses produits.
      </p>
      <button
        type="button"
        onClick={startNew}
        className="mt-auto flex h-[60px] items-center justify-center gap-2.5 rounded-xl bg-primary text-lg font-bold text-white lg:hidden"
      >
        <Plus className="size-[22px]" aria-hidden />
        Nouvelle catégorie
      </button>

      <Sheet open={!isDesktop && editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        <SheetContent side="bottom" className="rounded-t-[24px] px-5 pt-5 pb-8">
          <SheetTitle className="sr-only">Catégorie</SheetTitle>
          {editing && <CategoryEditor key={editing.id ?? "new"} category={editing} onDone={done} />}
        </SheetContent>
      </Sheet>

      <Dialog open={toDelete !== null} onOpenChange={(o) => !o && setToDelete(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Supprimer « {toDelete?.name} » ?</DialogTitle>
            <DialogDescription>La catégorie ne contient aucun produit. Cette action est définitive.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <button
              type="button"
              onClick={() => setToDelete(null)}
              className="h-11 rounded-md border border-border px-4 font-semibold"
            >
              Annuler
            </button>
            <button
              type="button"
              onClick={confirmDelete}
              disabled={pending}
              className="h-11 rounded-md bg-danger px-4 font-bold text-white"
            >
              Supprimer
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
