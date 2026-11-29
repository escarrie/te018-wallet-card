import Link from "next/link";
import { cn } from "@/lib/utils";

function NfcWaves({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      aria-hidden
      className={className}
    >
      <path d="M6 8.5a5 5 0 0 1 0 7" />
      <path d="M9.5 6a9 9 0 0 1 0 12" />
      <path d="M13 3.5a13 13 0 0 1 0 17" />
    </svg>
  );
}

/** Gros bouton « Scanner une carte » animé (maquettes Main / TabletCaisse). */
export function ScanHero({ compact = false }: { compact?: boolean }) {
  return (
    <Link
      href="/scan"
      data-testid="scan-hero"
      className={cn(
        "relative flex flex-col items-center justify-center overflow-hidden bg-primary-strong text-white",
        compact ? "gap-3 rounded-3xl px-4 pt-[26px] pb-[22px]" : "gap-3.5 rounded-[28px] px-5 pt-[26px] pb-[22px]",
      )}
    >
      {!compact && (
        <span aria-hidden className="absolute inset-x-0 top-0 flex h-2.5 items-center bg-primary">
          <span className="h-1 w-full bg-brand-red" />
        </span>
      )}
      <span className={cn("relative flex items-center justify-center", compact ? "size-[110px]" : "size-[132px]")}>
        <span className="absolute inset-0 animate-scan-ring rounded-full border-2 border-[#9DB2EE]" />
        <span className="absolute inset-0 animate-scan-ring rounded-full border-2 border-[#9DB2EE] [animation-delay:1.2s]" />
        <span
          className={cn(
            "flex items-center justify-center rounded-full bg-primary",
            compact ? "size-[86px]" : "size-[104px]",
          )}
        >
          <NfcWaves className={compact ? "size-10" : "size-12"} />
        </span>
      </span>
      <span className={cn("font-extrabold", compact ? "text-[22px]" : "text-[26px]")}>Scanner une carte</span>
      <span className={cn("text-on-primary-muted", compact ? "text-sm" : "text-[15px]")}>
        {compact ? "Approchez la carte de la tablette" : "Approchez la carte du téléphone"}
      </span>
    </Link>
  );
}
