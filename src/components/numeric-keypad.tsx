"use client";

import { Delete } from "lucide-react";
import { cn } from "@/lib/utils";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ",", "0", "del"] as const;

/**
 * Applique une touche à la saisie (chaîne `12,5`) : 2 décimales max, 5 chiffres max (999,99 €).
 * Fonction pure, testée.
 */
export function applyKeypadKey(entry: string, key: string, maxDigits = 5): string {
  if (key === "del") return entry.slice(0, -1);
  if (key === ",") return entry.includes(",") ? entry : `${entry || "0"},`;
  if (!/^\d$/.test(key)) return entry;
  if (entry.includes(",") && entry.split(",")[1].length >= 2) return entry;
  if (entry.replace(",", "").length >= maxDigits) return entry;
  return entry === "0" ? key : entry + key;
}

/** Texte affiché pour une saisie : `12` → `12,00`, `12,5` → `12,5`. */
export function keypadDisplay(entry: string): string {
  if (!entry) return "0,00";
  return entry.includes(",") ? entry : `${entry},00`;
}

/** Pavé numérique 3×4 (maquette Recharge). */
export function NumericKeypad({
  value,
  onChange,
  disabled,
  maxDigits,
}: {
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
  maxDigits?: number;
}) {
  return (
    <div className="grid grid-cols-3 gap-2" role="group" aria-label="Pavé numérique">
      {KEYS.map((k) => (
        <button
          key={k}
          type="button"
          disabled={disabled}
          aria-label={k === "del" ? "Effacer" : k === "," ? "Virgule" : k}
          onClick={() => onChange(applyKeypadKey(value, k, maxDigits))}
          className="flex h-[52px] items-center justify-center rounded-md bg-surface text-2xl font-bold text-foreground shadow-[0_1px_0_var(--input)] active:bg-muted disabled:opacity-50"
        >
          {k === "del" ? <Delete className="size-6" aria-hidden /> : k}
        </button>
      ))}
    </div>
  );
}

/** Montants rapides (5 / 10 / 20 €). */
export function QuickAmounts({
  amounts = [500, 1000, 2000],
  onPick,
  selected,
  className,
}: {
  amounts?: number[];
  onPick: (cents: number) => void;
  selected?: number;
  className?: string;
}) {
  return (
    <div
      className={cn("grid gap-2", className)}
      style={{ gridTemplateColumns: `repeat(${amounts.length}, minmax(0, 1fr))` }}
    >
      {amounts.map((c) => (
        <button
          key={c}
          type="button"
          onClick={() => onPick(c)}
          aria-pressed={selected === c}
          className={cn(
            "h-12 rounded-md border-[1.5px] border-input bg-surface text-lg font-bold text-foreground",
            selected === c && "border-2 border-primary bg-primary-soft text-primary-strong",
          )}
        >
          {c % 100 === 0 ? c / 100 : (c / 100).toFixed(2).replace(".", ",")} €
        </button>
      ))}
    </div>
  );
}
