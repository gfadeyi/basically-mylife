// Service worker de la version web (le .exe ne l'enregistre pas).
// Démarrage rapide sans jamais rester sur une ancienne version :
// - la page (index.html) vient toujours du réseau ; le cache ne sert que hors ligne ;
// - les fichiers de assets/ ont une empreinte dans leur nom (immuables) : servis depuis le cache ;
// - le reste du site (icônes, manifest) : réseau, cache hors ligne ;
// - les autres domaines (Supabase, Gemini, sites d'offres) ne passent jamais par ce cache.
// L'appli l'enregistre en sw.js?v=<id du build> : nouveau déploiement => nouveau service worker et nouveau cache, l'ancien est supprimé.
const CACHE = `bml-${new URL(self.location.href).searchParams.get("v") ?? "dev"}`;
const scope = new URL(self.registration.scope);

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) if (key !== CACHE) await caches.delete(key);
      await self.clients.claim();
    })(),
  );
});

// Une redirection ou une erreur ne doit jamais finir dans le cache.
const cacheable = (res) => res.ok && res.type === "basic" && !res.redirected;

async function networkFirst(request, key) {
  const cache = await caches.open(CACHE);
  try {
    const res = await fetch(request);
    if (cacheable(res)) await cache.put(key, res.clone());
    return res;
  } catch (err) {
    const hit = await cache.match(key);
    if (hit) return hit;
    throw err;
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE);
  // fichiers immuables : un « Vary: Origin » du serveur ne doit pas empêcher de les retrouver (mis en cache par un fetch
  // sans Origin, demandés par un <script crossorigin> qui en envoie un)
  const hit = await cache.match(request, { ignoreVary: true });
  if (hit) return hit;
  const res = await fetch(request);
  if (cacheable(res)) await cache.put(request, res.clone());
  return res;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;

  // Toutes les navigations (/, /index.html, liens #/…) partagent une seule entrée : la page d'accueil.
  if (request.mode === "navigate") return event.respondWith(networkFirst(request, scope.href));
  if (url.pathname.startsWith(`${scope.pathname}assets/`)) return event.respondWith(cacheFirst(request));
  event.respondWith(networkFirst(request, request));
});
