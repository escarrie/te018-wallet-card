"use client";

import { Search } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import { cn } from "@/lib/utils";

function useUrlPatch() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();
  const patch = (key: string, value: string | null) => {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    next.delete("cursor");
    start(() => router.push(`${pathname}${next.size ? `?${next}` : ""}`));
  };
  return { patch, pending, params };
}

/** Recherche dans l'URL (`?q=`) : appliquée à la validation ou quand le champ perd le focus (historique, liste des cartes). */
export function UrlSearch({
  initial,
  placeholder,
  label = "Rechercher une carte",
  className,
}: {
  initial: string;
  placeholder: string;
  label?: string;
  className?: string;
}) {
  const { patch, pending } = useUrlPatch();
  const [value, setValue] = useState(initial);
  return (
    <form
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        patch("q", value.trim() || null);
      }}
      className={cn(
        "flex h-12 min-w-0 shrink-0 items-center gap-2.5 rounded-[14px] border-[1.5px] border-[#CDD2DB] bg-surface px-3.5",
        className,
      )}
    >
      <Search className="size-[18px] shrink-0 text-muted-foreground" aria-hidden />
      <input
        type="search"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onBlur={() => value.trim() !== initial && patch("q", value.trim() || null)}
        aria-label={label}
        aria-busy={pending}
        placeholder={placeholder}
        data-scanner-ignore
        className="min-w-0 flex-1 bg-transparent text-[15px] font-medium outline-none"
      />
    </form>
  );
}
