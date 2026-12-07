import { BarChart3, Clock, CreditCard, Package, Settings, Store, Tags, WalletCards } from "lucide-react";

/** Liens de la navigation principale, partagés par la SideNav (tablette / PC) et la barre du bas (mobile, plan 23). */
export const NAV_LINKS = [
  { href: "/", label: "Caisse", short: "Caisse", icon: CreditCard, exact: true },
  { href: "/cards", label: "Cartes", short: "Cartes", icon: WalletCards, exact: true },
  { href: "/activities", label: "Activités", short: "Activités", icon: Store, exact: false },
  { href: "/products", label: "Produits", short: "Produits", icon: Package, exact: false },
  { href: "/categories", label: "Catégories", short: "Catégories", icon: Tags, exact: false },
  { href: "/dashboard", label: "Tableau de bord", short: "Tableau", icon: BarChart3, exact: false },
  { href: "/history", label: "Historique", short: "Historique", icon: Clock, exact: false },
  { href: "/settings", label: "Paramètres", short: "Paramètres", icon: Settings, exact: false },
] as const;

export type NavLink = (typeof NAV_LINKS)[number];

/** Onglets directs de la barre du bas ; les autres liens sont dans « Plus ». */
export const BOTTOM_TABS: readonly string[] = ["/", "/cards", "/activities", "/dashboard"];

export const BOTTOM_NAV_TABS = NAV_LINKS.filter((l) => BOTTOM_TABS.includes(l.href));
export const BOTTOM_NAV_MORE = NAV_LINKS.filter((l) => !BOTTOM_TABS.includes(l.href));

export { isNavActive } from "@/lib/navigation";
