"use client";

import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { cn } from "@/lib/utils";

/** Parse `42`, `#042`, ` 042 ` → 42 (null si invalide). */
export function parseCardNumber(input: string): number | null {
  const m = input
    .trim()
    .replace(/^#/, "")
    .match(/^\d{1,6}$/);
  if (!m) return null;
  const n = Number(m[0]);
  return n > 0 ? n : null;
}

/** Recherche par numéro gravé : champ `#` + bouton loupe (maquette Main). */
export function CardNumberSearch({
  label = "Pas de NFC ? Recherche par numéro",
  onSearch,
  buttonLabel = "Ouvrir la carte",
  autoFocus,
  className,
  error: externalError,
}: {
  label?: string;
  onSearch?: (number: number) => void;
  buttonLabel?: string;
  autoFocus?: boolean;
  className?: string;
  error?: string;
}) {
  const id = useId();
  const router = useRouter();
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const n = parseCardNumber(value);
    if (n === null) {
      setError("Saisissez le numéro gravé sur la carte (ex. 042).");
      return;
    }
    setError(null);
    if (onSearch) onSearch(n);
    else router.push(`/cards/find?number=${n}`);
  }

  const shownError = error ?? externalError;
  return (
    <form onSubmit={submit} className={cn("flex flex-col gap-2", className)} noValidate>
      <label htmlFor={id} className="text-sm font-semibold text-label">
        {label}
      </label>
      <div className="flex gap-2">
        <div
          className={cn(
            "flex h-14 min-w-0 flex-1 items-center gap-1.5 rounded-lg border-[1.5px] border-input bg-surface px-3.5 focus-within:border-2 focus-within:border-primary",
            shownError && "border-danger",
          )}
        >
          <span className="text-xl font-bold text-muted-foreground">#</span>
          <input
            id={id}
            inputMode="numeric"
            autoComplete="off"
            placeholder="042"
            autoFocus={autoFocus}
            value={value}
            data-scanner-ignore
            onChange={(e) => setValue(e.target.value)}
            aria-invalid={shownError ? true : undefined}
            className="min-w-0 flex-1 border-0 bg-transparent text-xl font-bold text-foreground outline-none"
          />
        </div>
        <button
          type="submit"
          aria-label={buttonLabel}
          className="flex size-14 shrink-0 items-center justify-center rounded-lg bg-primary-strong text-white hover:bg-primary"
        >
          <Search className="size-6" aria-hidden />
        </button>
      </div>
      {shownError && (
        <p role="alert" className="text-[13px] font-medium text-danger">
          {shownError}
        </p>
      )}
    </form>
  );
}
