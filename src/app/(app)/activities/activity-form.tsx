"use client";

import { Check } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { SectionBadges } from "@/components/section-badge";
import { ToggleSwitch } from "@/components/toggle-switch";
import { SECTION_LABELS, SECTIONS, type Section } from "@/lib/domain";
import { sortProductsForSection } from "@/lib/sections";
import { formatCents } from "@/lib/money";
import { cn } from "@/lib/utils";
import { saveActivityAction } from "./actions";

export interface ActivityFormData {
  id: string | null;
  name: string;
  section: Section | null;
  startsOn: string | null;
  isOpen: boolean;
  productIds: string[];
}

type Item = { id: string; name: string; priceCents: number; active: boolean; sections: Section[] };
type Group = { id: string; name: string; items: Item[] };

/** Regroupe par catégorie une liste à plat (ordre d'origine conservé). */
function regroup(items: (Item & { groupId: string; groupName: string })[]): Group[] {
  const out: Group[] = [];
  for (const { groupId, groupName, ...item } of items) {
    let g = out.find((x) => x.id === groupId);
    if (!g) out.push((g = { id: groupId, name: groupName, items: [] }));
    g.items.push(item);
  }
  return out;
}

const field =
  "h-[50px] w-full min-w-0 rounded-[14px] border-[1.5px] border-[#CDD2DB] bg-surface px-3.5 text-base outline-none focus:border-2 focus:border-primary";

/** Formulaire d'activité (maquette ActiviteDetail) : infos + produits du catalogue cochés. */
export function ActivityForm({ activity, groups }: { activity: ActivityFormData; groups: Group[] }) {
  const router = useRouter();
  const [name, setName] = useState(activity.name);
  const [section, setSection] = useState<Section | "">(activity.section ?? "");
  const [startsOn, setStartsOn] = useState(activity.startsOn ?? "");
  const [isOpen, setIsOpen] = useState(activity.isOpen);
  const [selected, setSelected] = useState<string[]>(activity.productIds);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();

  const toggle = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const count = selected.length;

  // Activité d'une section : ses produits et les produits « Unité » d'abord (plan 22).
  const flat = groups.flatMap((g) => g.items.map((p) => ({ ...p, groupId: g.id, groupName: g.name })));
  const sorted = sortProductsForSection(flat, section || null);
  const featured = regroup(sorted.featured);
  const others = regroup(sorted.others);
  const toAdd = sorted.featured.filter((p) => p.active && !selected.includes(p.id)).map((p) => p.id);
  const addSectionProducts = () => setSelected((s) => [...s, ...toAdd.filter((id) => !s.includes(id))]);

  const renderGroup = (g: Group) => (
    <section key={g.id} className="flex flex-col gap-1.5">
      <h3 className="mt-1 text-[13px] font-bold tracking-[1px] text-muted-foreground uppercase">{g.name}</h3>
      <ul className="overflow-hidden rounded-2xl border border-border bg-surface">
        {g.items.map((p) => {
          const on = selected.includes(p.id);
          return (
            <li key={p.id} className="border-b border-[#EEF0F4] last:border-b-0">
              <button
                type="button"
                role="checkbox"
                aria-checked={on}
                onClick={() => toggle(p.id)}
                className="flex min-h-[52px] w-full items-center gap-3 px-3.5 py-2.5 text-left"
              >
                <span
                  className={cn(
                    "flex size-6 shrink-0 items-center justify-center rounded-[7px] text-white",
                    on ? "bg-primary" : "border-2 border-[#CDD2DB] bg-surface",
                  )}
                >
                  {on && <Check className="size-4" strokeWidth={3} aria-hidden />}
                </span>
                <span
                  className={cn(
                    "flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5 gap-y-1 text-[15px] font-semibold",
                    !p.active && "text-muted-foreground",
                  )}
                >
                  <span>{p.name}</span>
                  {!p.active && <span className="text-xs font-medium">(inactif)</span>}
                  <SectionBadges sections={p.sections} size="xs" />
                </span>
                <span className="text-[15px] font-bold text-[#3B4456] tabular-nums">{formatCents(p.priceCents)}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );

  function save() {
    setErrors({});
    setError(undefined);
    start(async () => {
      const res = await saveActivityAction(activity.id, {
        name,
        section: section || null,
        startsOn: startsOn || null,
        isOpen,
        productIds: selected,
      });
      if (!res.ok) {
        setError(res.error);
        setErrors(res.fieldErrors ?? {});
        return;
      }
      toast.success(activity.id ? "Activité enregistrée" : "Activité créée");
      router.push("/activities");
      router.refresh();
    });
  }

  return (
    <form
      className="flex flex-1 flex-col gap-3.5"
      data-testid="activity-form"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <section className="flex flex-col gap-3 rounded-[20px] border border-border bg-surface p-4">
        <label className="flex flex-col gap-1.5 text-sm font-bold">
          Nom de l&apos;activité
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={60}
            className={cn(field, "font-normal")}
            aria-invalid={Boolean(errors.name)}
            placeholder="Bar Pio"
          />
          {errors.name && <span className="text-xs font-medium text-danger">{errors.name}</span>}
        </label>
        <div className="grid grid-cols-2 gap-2.5">
          <label className="flex flex-col gap-1.5 text-sm font-bold">
            Section
            <select
              value={section}
              onChange={(e) => setSection(e.target.value as Section | "")}
              className={cn(field, "px-2.5 text-[15px] font-normal")}
            >
              <option value="">Unité (toutes)</option>
              {[...SECTIONS].reverse().map((s) => (
                <option key={s} value={s}>
                  {SECTION_LABELS[s]}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-bold">
            Date
            <input
              type="date"
              value={startsOn}
              onChange={(e) => setStartsOn(e.target.value)}
              className={cn(field, "px-3 text-[15px] font-normal")}
            />
          </label>
        </div>
        <div className="flex items-center gap-3">
          <span className="flex flex-1 flex-col gap-0.5">
            <span className="text-[15px] font-bold">Ouverte à la vente</span>
            <span className="text-[13px] text-muted-foreground">Visible dans le sélecteur d&apos;activité</span>
          </span>
          <ToggleSwitch checked={isOpen} onChange={setIsOpen} label="Ouverte à la vente" />
        </div>
      </section>

      <div className="flex items-baseline justify-between">
        <h2 className="text-[17px] font-bold">Produits vendus</h2>
        <span className="text-sm font-bold text-primary" data-testid="product-count">
          {count === 0 ? "Aucun produit" : count === 1 ? "1 produit" : `${count} produits`}
        </span>
      </div>
      <p className="-mt-1.5 text-[13px] text-muted-foreground">
        Cochez les produits du catalogue proposés à ce point de vente. Le prix est celui du catalogue.
      </p>

      {groups.length === 0 && (
        <p className="rounded-lg bg-surface p-4 text-sm text-muted-foreground">
          Le catalogue est vide : ajoutez d&apos;abord des produits.
        </p>
      )}
      {section && flat.length > 0 && (
        <div className="flex flex-col gap-2.5" data-testid="section-products">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-[15px] font-bold">Produits {SECTION_LABELS[section]} et Unité</h3>
            <button
              type="button"
              onClick={addSectionProducts}
              disabled={toAdd.length === 0}
              className="h-11 rounded-[14px] border-[1.5px] border-primary px-3.5 text-sm font-bold text-primary disabled:border-[#CDD2DB] disabled:text-muted-foreground"
            >
              Ajouter les produits de la section
            </button>
          </div>
          {featured.length === 0 ? (
            <p className="rounded-lg bg-surface p-3 text-sm text-muted-foreground">
              Aucun produit lié à cette section ni commun à l&apos;unité.
            </p>
          ) : (
            featured.map(renderGroup)
          )}
          {others.length > 0 && <h3 className="mt-2 text-[15px] font-bold">Autres produits</h3>}
        </div>
      )}
      {(section ? others : groups).map(renderGroup)}

      {error && (
        <p role="alert" className="text-sm font-medium text-danger">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="mt-2 h-[58px] rounded-xl bg-primary text-[17px] font-bold text-white disabled:opacity-60"
      >
        Enregistrer l&apos;activité
      </button>
    </form>
  );
}
