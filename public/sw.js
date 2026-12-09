/*
 * Service worker minimal de la Caisse TE018.
 * - Met en cache UNIQUEMENT le shell statique (JS/CSS immuables de /_next/static, icônes) et la page « hors connexion ».
 * - Ne met JAMAIS en cache les pages, les données, les Server Actions ni les API : le serveur est la seule source de vérité.
 * - Navigation sans réseau → page /offline.
 */
const VERSION = "v4"; // v4 : icônes renommées « unite-* » pour forcer leur rechargement (plan 35).
const SHELL = `shell-${VERSION}`;
const PRECACHE = ["/offline", "/icons/unite-192.png", "/icons/unite-512.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== SHELL).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return; // Server Actions (POST) : jamais interceptées.
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // Page publique du solde (familles) : jamais interceptée.
  if (url.pathname.startsWith("/s/")) return;

  // Assets immuables (hash dans le nom) : cache d'abord.
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    event.respondWith(
      caches.open(SHELL).then(async (cache) => {
        const hit = await cache.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok) cache.put(req, res.clone());
        return res;
      }),
    );
    return;
  }

  // Pages : toujours le réseau ; page de secours si hors connexion.
  if (req.mode === "navigate") {
    event.respondWith(fetch(req).catch(() => caches.match("/offline").then((r) => r ?? Response.error())));
  }
});
