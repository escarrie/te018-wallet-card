"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { cn } from "@/lib/utils";

/** Liste déroulante liée à un paramètre d'URL (filtres du tableau de bord et de l'historique). */
export function UrlSelect({
  name,
  label,
  value,
  options,
  className,
  resetKeys = ["cursor"],
}: {
  name: string;
  label: string;
  value: string;
  options: { value: string; label: string }[];
  className?: string;
  resetKeys?: string[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();
  return (
    <label className={cn("flex min-w-0 flex-col gap-1 text-xs font-semibold text-muted-foreground", className)}>
      <span className="sr-only lg:not-sr-only">{label}</span>
      <select
        aria-label={label}
        value={value}
        aria-busy={pending}
        onChange={(e) => {
          const next = new URLSearchParams(params.toString());
          if (e.target.value) next.set(name, e.target.value);
          else next.delete(name);
          for (const k of resetKeys) next.delete(k);
          start(() => router.push(`${pathname}${next.size ? `?${next}` : ""}`));
        }}
        className="h-11 w-full min-w-0 rounded-xl border-[1.5px] border-[#CDD2DB] bg-surface px-2.5 text-sm font-semibold text-foreground"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}
