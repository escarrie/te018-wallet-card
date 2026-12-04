import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/server/auth";
import { isCredentialsChangeEnforced } from "@/env";
import { clientIp, RateLimiter } from "@/lib/rate-limit";

/** Routes accessibles sans session. `/s/` : page publique du solde (familles) ; `/api/bridge/` : garde par jeton d'appareil. */
const PUBLIC_PATHS = ["/login", "/forgot-password", "/reset-password", "/offline", "/s"];

/** Page publique du solde : 30 consultations par minute et par IP (une seule instance de l'app). */
const publicLimiter = new RateLimiter(30, 60_000);

function isPublic(pathname: string) {
  return (
    PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`)) ||
    pathname.startsWith("/api/auth/") ||
    pathname.startsWith("/api/cron/") ||
    pathname.startsWith("/api/bridge/")
  );
}

/**
 * Vérification optimiste des sessions (la vraie garde est `requireAdmin()` côté serveur).
 * - non connecté → /login
 * - connecté + changement d'identifiants imposé (prod) → /setup-account
 */
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (pathname.startsWith("/s/")) {
    if (!publicLimiter.take(clientIp(request.headers))) {
      return new NextResponse("Trop de consultations : réessayez dans une minute.", {
        status: 429,
        headers: { "Retry-After": "60", "Content-Type": "text/plain; charset=utf-8" },
      });
    }
    const res = NextResponse.next();
    res.headers.set("X-Robots-Tag", "noindex, nofollow");
    res.headers.set("Referrer-Policy", "no-referrer");
    res.headers.set("Cache-Control", "no-store");
    return res;
  }
  if (isPublic(pathname)) return NextResponse.next();

  const isApi = pathname.startsWith("/api/");
  if (!getSessionCookie(request)) {
    if (isApi) return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
    const url = new URL("/login", request.url);
    if (pathname !== "/") url.searchParams.set("next", `${pathname}${search}`);
    return NextResponse.redirect(url);
  }

  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) {
    if (isApi) return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
    return NextResponse.redirect(new URL("/login", request.url));
  }

  const mustSetup = isCredentialsChangeEnforced() && session.user.mustChangeCredentials;
  if (mustSetup && pathname !== "/setup-account") {
    if (isApi) return NextResponse.json({ error: "Changement des identifiants requis" }, { status: 403 });
    return NextResponse.redirect(new URL("/setup-account", request.url));
  }
  if (!mustSetup && pathname === "/setup-account") {
    return NextResponse.redirect(new URL("/", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    // Tout sauf les assets statiques, le manifest, les icônes et le service worker.
    "/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|icons/|sw.js|robots.txt|.*\\.(?:png|jpg|jpeg|svg|webp|ico|woff2?)$).*)",
  ],
};
