"use client";

import { SECTION_LABELS, SECTIONS, type Section, toggleSection } from "@/lib/domain";
import { cn } from "@/lib/utils";
import { sectionStyle } from "./section-badge";

/**
 * Boutons bascule des sections (vente d'une carte, détenteur, produit) : un bouton sélectionné prend
 * la couleur de sa section, texte blanc ; non sélectionné, il reste neutre.
 */
export function SectionToggleGroup({
  value,
  onChange,
  size = "md",
}: {
  value: readonly Section[];
  onChange: (sections: Section[]) => void;
  size?: "sm" | "md";
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {SECTIONS.map((s) => {
        const on = value.includes(s);
        return (
          <button
            key={s}
            type="button"
            aria-pressed={on}
            data-section={s}
            onClick={() => onChange(toggleSection(value, s))}
            style={on ? { ...sectionStyle(s), borderColor: `var(--section-${s})` } : undefined}
            className={cn(
              "h-11 rounded-full border-[1.5px] font-semibold",
              size === "sm" ? "px-3.5 text-[13px]" : "px-4 text-sm",
              !on && "border-[#CDD2DB] bg-surface",
            )}
          >
            {SECTION_LABELS[s]}
          </button>
        );
      })}
    </div>
  );
}
