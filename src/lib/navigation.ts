/** N'accepte qu'un chemin interne (évite les redirections ouvertes). */
export function safeNext(value: unknown): string {
  const next = typeof value === "string" ? value : "";
  if (!next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return "/";
  if (next === "/login" || next.startsWith("/login?") || next.startsWith("/login/")) return "/";
  return next;
}

/**
 * Lien de navigation actif pour `pathname`. « Caisse » couvre l'accueil et les écrans d'une carte
 * (fiche, vente…) ; « Cartes » la liste seule.
 */
export function isNavActive(pathname: string, href: string, exact = false): boolean {
  if (href === "/") return pathname === "/" || (pathname.startsWith("/cards/") && pathname !== "/cards");
  if (exact) return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * Écrans de tâche (plan 23) : ils ont un bouton retour et souvent une barre d'action fixe en bas
 * (panier, pavé numérique, étapes) — la barre de navigation mobile y est masquée.
 */
const TASK_SCREENS = [
  /^\/cards\/new(\/|$)/,
  /^\/cards\/[^/]+\/(sell|topup|block|close|replace|member)(\/|$)/,
  /^\/transfer(\/|$)/,
  /^\/scan(\/|$)/,
];

export function shouldShowBottomNav(pathname: string): boolean {
  return !TASK_SCREENS.some((re) => re.test(pathname));
}
