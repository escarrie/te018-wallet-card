"use client";

import { GitMerge } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { SectionBadges } from "@/components/section-badge";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import type { Section } from "@/lib/domain";
import { cn } from "@/lib/utils";
import { mergeProductsAction, previewMergeAction } from "./actions";

export interface MergeCandidate {
  id: string;
  name: string;
  categoryName: string;
}

type Preview = {
  source: { name: string; sections: Section[]; stockQuantity: number | null };
  target: { name: string; sections: Section[]; stockQuantity: number | null };
  salesLines: number;
  salesQuantity: number;
  activitiesAdded: number;
  stockAfter: number | null;
  unionSections: Section[];
};

/**
 * Fusion d'un produit dans un autre (plan 27, mode développeur) : choix de la cible, aperçu, confirmation.
 * Irréversible ; le journal des ventes n'est pas modifié.
 */
export function MergeProductButton({
  product,
  candidates,
  compact,
}: {
  product: { id: string; name: string };
  candidates: MergeCandidate[];
  compact?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [targetId, setTargetId] = useState<string | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [sections, setSections] = useState<"target" | "union">("target");
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();

  const q = query.trim().toLocaleLowerCase("fr-BE");
  const list = candidates
    .filter((c) => c.id !== product.id)
    .filter((c) => !q || c.name.toLocaleLowerCase("fr-BE").includes(q))
    .slice(0, 30);

  function pick(id: string) {
    setTargetId(id);
    setPreview(null);
    setError(undefined);
    start(async () => {
      const res = await previewMergeAction(product.id, id);
      if (res.ok) setPreview(res.data as Preview);
      else setError(res.error);
    });
  }

  function confirm() {
    if (!targetId) return;
    setError(undefined);
    start(async () => {
      const res = await mergeProductsAction(product.id, targetId, sections);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      toast.success(`« ${product.name} » fusionné dans « ${preview?.target.name} »`);
      setOpen(false);
      router.push("/products");
      router.refresh();
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          setTargetId(null);
          setPreview(null);
          setQuery("");
          setError(undefined);
        }}
        className={cn(
          "flex items-center justify-center gap-2 border-[1.5px] border-dashed border-[#9AA1AE] font-semibold text-[#3B4456]",
          compact ? "h-11 rounded-md text-sm" : "h-12 rounded-[14px] text-[15px]",
        )}
      >
        <GitMerge className="size-[18px]" aria-hidden />
        Fusionner dans un autre produit…
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-[480px]">
          <DialogTitle>Fusionner « {product.name} »</DialogTitle>
          <DialogDescription>
            Ce produit disparaît : ses ventes, son stock et ses activités passent au produit choisi. Irréversible.
          </DialogDescription>
          {!preview ? (
            <div className="flex flex-col gap-2">
              <input
                type="search"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Rechercher le produit qui reste"
                aria-label="Rechercher le produit qui reste"
                data-scanner-ignore
                className="h-11 rounded-md border-[1.5px] border-[#CDD2DB] bg-surface px-3 text-[15px] outline-none focus:border-2 focus:border-primary"
              />
              <ul className="flex max-h-[45dvh] flex-col overflow-y-auto" aria-label="Produits">
                {list.map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => pick(c.id)}
                      className="flex min-h-12 w-full flex-col justify-center border-b border-[#EEF0F4] px-1 text-left disabled:opacity-60"
                    >
                      <span className="text-[15px] font-semibold">{c.name}</span>
                      <span className="text-xs text-muted-foreground">{c.categoryName}</span>
                    </button>
                  </li>
                ))}
                {list.length === 0 && <li className="py-3 text-sm text-muted-foreground">Aucun produit.</li>}
              </ul>
            </div>
          ) : (
            <div className="flex flex-col gap-3" data-testid="merge-preview">
              <p className="text-[15px]">
                <b>{preview.source.name}</b> → <b>{preview.target.name}</b>
              </p>
              <ul className="flex flex-col gap-1 rounded-lg bg-background p-3 text-sm">
                <li>
                  {preview.salesLines} ligne(s) de vente ({preview.salesQuantity} article(s)) comptées pour «{" "}
                  {preview.target.name} » dans les rapports. L&apos;historique garde le nom d&apos;origine.
                </li>
                <li>
                  {preview.activitiesAdded} activité(s) recevront « {preview.target.name} ».
                </li>
                <li>Stock : {preview.stockAfter === null ? "non suivi" : `${preview.stockAfter} après fusion`}</li>
              </ul>
              <fieldset className="flex flex-col gap-1.5 text-sm">
                <legend className="mb-1 font-bold">Sections après fusion</legend>
                <label className="flex min-h-11 items-center gap-2.5">
                  <input
                    type="radio"
                    name="merge-sections"
                    checked={sections === "target"}
                    onChange={() => setSections("target")}
                    className="size-[18px] accent-primary"
                  />
                  Celles de « {preview.target.name} »
                  <SectionBadges sections={preview.target.sections} size="xs" showUnit />
                </label>
                <label className="flex min-h-11 items-center gap-2.5">
                  <input
                    type="radio"
                    name="merge-sections"
                    checked={sections === "union"}
                    onChange={() => setSections("union")}
                    className="size-[18px] accent-primary"
                  />
                  Les deux réunies
                  <SectionBadges sections={preview.unionSections} size="xs" showUnit />
                </label>
              </fieldset>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setPreview(null)}
                  disabled={pending}
                  className="h-12 flex-1 rounded-md border-[1.5px] border-[#CDD2DB] bg-surface text-[15px] font-semibold"
                >
                  Changer
                </button>
                <button
                  type="button"
                  onClick={confirm}
                  disabled={pending}
                  className="h-12 flex-1 rounded-md bg-danger text-[15px] font-bold text-white disabled:opacity-60"
                >
                  Fusionner
                </button>
              </div>
            </div>
          )}
          {error && (
            <p role="alert" className="text-sm font-medium text-danger">
              {error}
            </p>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
