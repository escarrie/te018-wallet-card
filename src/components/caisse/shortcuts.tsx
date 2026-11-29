import { BarChart3, Clock, CreditCard, Package, Store, WalletCards } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";

const SHORTCUTS = [
  { href: "/cards/new", label: "Vendre une carte", icon: CreditCard, primary: true },
  { href: "/cards", label: "Cartes", icon: WalletCards, primary: true },
  { href: "/products", label: "Produits", icon: Package },
  { href: "/dashboard", label: "Tableau de bord", icon: BarChart3 },
  { href: "/history", label: "Historique", icon: Clock },
  { href: "/activities", label: "Activités", icon: Store },
] as const;

/** Raccourcis de l'accueil (maquette Main). */
export function Shortcuts({ className }: { className?: string }) {
  return (
    <nav aria-label="Raccourcis" className={cn("grid grid-cols-3 gap-2.5", className)}>
      {SHORTCUTS.map(({ href, label, icon: Icon, ...rest }) => (
        <Link
          key={href}
          href={href}
          className="flex flex-col items-center gap-2 rounded-[18px] border border-border bg-surface px-1.5 py-3 text-center text-[13px] font-semibold"
        >
          <span
            className={cn(
              "flex size-10 items-center justify-center rounded-md",
              "primary" in rest ? "bg-primary-soft text-primary-strong" : "bg-muted text-[#3B4456]",
            )}
          >
            <Icon className="size-5" aria-hidden />
          </span>
          {label}
        </Link>
      ))}
    </nav>
  );
}
