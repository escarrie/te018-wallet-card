import type { CSSProperties } from "react";
import { SECTIONS, type Section } from "@/lib/domain";
import { sectionBadgeInfo, sectionCssVar, UNIT_COLORS } from "@/lib/sections";
import { cn } from "@/lib/utils";

/** Style d'une section : fond = sa couleur (`--section-<id>`), texte blanc ; « Unité » en ardoise pastel. */
export function sectionStyle(section: Section | null): CSSProperties {
  if (!section) return { background: UNIT_COLORS.bg, color: UNIT_COLORS.fg };
  return { background: `var(${sectionCssVar(section)})`, color: "#FFFFFF" };
}

/**
 * Pastille pleine d'une section (plan 22). `short` affiche « BAL », `label` « Baladins » ;
 * le nom complet reste lu par les lecteurs d'écran.
 */
export function SectionBadge({
  section,
  variant = "short",
  size = "sm",
  className,
}: {
  section: Section | null;
  variant?: "short" | "label";
  size?: "xs" | "sm";
  className?: string;
}) {
  const info = sectionBadgeInfo(section);
  return (
    <span
      data-testid="section-badge"
      data-section={section ?? "unit"}
      title={info.label}
      style={sectionStyle(section)}
      className={cn(
        "inline-flex shrink-0 items-center rounded-full font-bold whitespace-nowrap",
        size === "xs" ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-1 text-xs",
        className,
      )}
    >
      {variant === "short" ? (
        <>
          <span aria-hidden>{info.short}</span>
          <span className="sr-only">{info.label}</span>
        </>
      ) : (
        info.label
      )}
    </span>
  );
}

/** Pastilles de plusieurs sections (ordre de l'unité), qui passent à la ligne ; « Unité » si aucune (option). */
export function SectionBadges({
  sections,
  variant = "short",
  size = "sm",
  showUnit = false,
  className,
}: {
  sections: readonly Section[];
  variant?: "short" | "label";
  size?: "xs" | "sm";
  showUnit?: boolean;
  className?: string;
}) {
  const list = SECTIONS.filter((s) => sections.includes(s));
  if (!list.length && !showUnit) return null;
  return (
    <span className={cn("inline-flex flex-wrap items-center gap-1", className)}>
      {list.length ? (
        list.map((s) => <SectionBadge key={s} section={s} variant={variant} size={size} />)
      ) : (
        <SectionBadge section={null} variant="label" size={size} />
      )}
    </span>
  );
}
