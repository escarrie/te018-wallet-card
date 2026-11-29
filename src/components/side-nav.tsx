"use client";

import { BarChart3, Clock, CreditCard, LogOut, Package, Settings, Store, Tags, WalletCards } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { logoutAction } from "@/app/(auth)/actions";
import { UnitLogo } from "@/components/brand";
import { cn } from "@/lib/utils";

export const NAV_LINKS = [
  { href: "/", label: "Caisse", icon: CreditCard, exact: true },
  { href: "/cards", label: "Cartes", icon: WalletCards, exact: true },
  { href: "/activities", label: "Activités", icon: Store },
  { href: "/products", label: "Produits", icon: Package },
  { href: "/categories", label: "Catégories", icon: Tags },
  { href: "/dashboard", label: "Tableau de bord", icon: BarChart3 },
  { href: "/history", label: "Historique", icon: Clock },
  { href: "/settings", label: "Paramètres", icon: Settings },
] as const;

function isActive(pathname: string, href: string, exact?: boolean) {
  // « Caisse » couvre l'accueil et les écrans d'une carte (fiche, vente…) ; « Cartes » la liste seule.
  if (href === "/") return pathname === "/" || (pathname.startsWith("/cards/") && pathname !== "/cards");
  if (exact) return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Navigation latérale : barre d'icônes (76 px) en tablette portrait, complète (220 px) dès 1024 px ; item actif en blanc. */
export function SideNav({
  username,
  className,
  badges,
}: {
  username: string;
  className?: string;
  badges?: Partial<Record<string, number>>;
}) {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Navigation principale"
      className={cn(
        "relative flex w-[76px] shrink-0 flex-col gap-[18px] bg-primary-strong px-3 py-5 text-white lg:w-[220px] lg:px-3.5",
        className,
      )}
    >
      <div aria-hidden className="absolute inset-x-0 top-0 flex h-2 items-center bg-primary">
        <div className="h-[3px] w-full bg-brand-red" />
      </div>
      <div className="flex items-center justify-center gap-2.5 pt-1.5 lg:justify-start lg:px-1.5">
        <UnitLogo size={40} />
        <div className="hidden flex-col lg:flex">
          <span className="text-[15px] font-extrabold">Caisse TE018</span>
          <span className="text-xs text-on-primary-muted">Scouts de Châtelineau</span>
        </div>
      </div>
      <ul className="flex flex-col gap-1">
        {NAV_LINKS.map(({ href, label, icon: Icon, ...rest }) => {
          const active = isActive(pathname, href, "exact" in rest ? rest.exact : false);
          const badge = badges?.[href];
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                title={label}
                className={cn(
                  "relative flex h-11 items-center justify-center gap-2.5 rounded-sm px-3 text-[15px] font-semibold transition-colors lg:justify-start",
                  active ? "bg-white text-primary-strong" : "text-on-primary-muted hover:bg-primary hover:text-white",
                )}
              >
                <Icon className="size-[18px]" aria-hidden />
                <span className="sr-only lg:not-sr-only lg:flex-1">{label}</span>
                {badge ? (
                  <span
                    aria-label={`${badge} alerte${badge > 1 ? "s" : ""}`}
                    className="absolute top-1 right-1 rounded-full bg-brand-red px-1.5 py-0.5 text-[11px] font-bold text-white lg:static lg:px-2 lg:text-xs"
                  >
                    {badge}
                  </span>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
      <div className="mt-auto flex flex-col items-center gap-2.5 rounded-[14px] bg-primary p-2 lg:flex-row lg:p-2.5">
        <span className="flex size-[34px] items-center justify-center rounded-full bg-white text-[13px] font-extrabold text-primary-strong uppercase">
          {username.slice(0, 2)}
        </span>
        <div className="hidden flex-1 flex-col lg:flex">
          <span className="text-sm font-bold">{username}</span>
          <span className="text-xs text-on-primary-muted">Admin</span>
        </div>
        <form action={logoutAction}>
          <button
            type="submit"
            aria-label="Se déconnecter"
            title="Se déconnecter"
            className="flex size-9 items-center justify-center rounded-sm text-on-primary-muted hover:bg-primary-strong hover:text-white"
          >
            <LogOut className="size-[18px]" aria-hidden />
          </button>
        </form>
      </div>
    </nav>
  );
}
