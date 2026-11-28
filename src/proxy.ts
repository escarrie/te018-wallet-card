import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/server/auth";
import { isCredentialsChangeEnforced } from "@/env";

/** Routes accessibles sans session. */
const PUBLIC_PATHS = ["/login", "/forgot-password", "/reset-password", "/offline"];

function isPublic(pathname: string) {
  return (
    PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`)) ||
    pathname.startsWith("/api/auth/") ||
    pathname.startsWith("/api/cron/")
  );
}

/**
 * Vérification optimiste des sessions (la vraie garde est `requireAdmin()` côté serveur).
 * - non connecté → /login
 * - connecté + changement d'identifiants imposé (prod) → /setup-account
 */
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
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
