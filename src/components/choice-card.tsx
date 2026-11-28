"use client";

import { cn } from "@/lib/utils";

/** Carte radio (motifs, gravure, destination du solde). Placer dans un conteneur role="radiogroup". */
export function ChoiceCard({
  checked,
  onSelect,
  title,
  description,
  aside,
  tone = "primary",
  compact = false,
  disabled,
  name,
}: {
  checked: boolean;
  onSelect: () => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  aside?: React.ReactNode;
  tone?: "primary" | "danger";
  compact?: boolean;
  disabled?: boolean;
  name?: string;
}) {
  const active =
    tone === "danger" ? "border-2 border-danger" : "border-2 border-primary shadow-[0_0_0_3px_var(--primary-soft)]";
  return (
    <button
      type="button"
      role="radio"
      aria-checked={checked}
      data-name={name}
      disabled={disabled}
      onClick={onSelect}
      className={cn(
        "flex w-full items-center gap-3.5 bg-surface text-left text-foreground disabled:opacity-50",
        compact ? "h-[58px] rounded-lg px-4" : "rounded-2xl p-4",
        checked ? active : "border-[1.5px] border-input",
      )}
    >
      <span
        aria-hidden
        className={cn(
          "shrink-0 rounded-full",
          compact ? "size-[22px]" : "size-6",
          checked
            ? tone === "danger"
              ? "border-[7px] border-danger"
              : "border-[7px] border-primary"
            : "border-2 border-[#9AA1AE]",
        )}
      />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className={cn("font-semibold", !compact && "font-bold")}>{title}</span>
        {description && <span className="text-[13px] font-normal text-muted-foreground">{description}</span>}
      </span>
      {aside && <span className="text-[22px] font-extrabold whitespace-nowrap">{aside}</span>}
    </button>
  );
}
