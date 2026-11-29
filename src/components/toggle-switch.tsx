"use client";

import { cn } from "@/lib/utils";

/** Interrupteur des maquettes (48×28, piste bleue / grise). Cible tactile étendue à 44 px. */
export function ToggleSwitch({
  checked,
  onChange,
  label,
  size = "md",
  disabled,
  name,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  size?: "sm" | "md";
  disabled?: boolean;
  name?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative flex shrink-0 rounded-full p-[3px] transition-colors before:absolute before:-inset-2 disabled:opacity-50",
        size === "md" ? "h-7 w-12" : "h-[26px] w-11",
        checked ? "justify-end bg-primary" : "justify-start bg-[#CDD2DB]",
      )}
    >
      <span
        className={cn(
          "rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,.2)]",
          size === "md" ? "size-[22px]" : "size-5",
        )}
      />
      {name && <input type="hidden" name={name} value={checked ? "true" : "false"} />}
    </button>
  );
}
