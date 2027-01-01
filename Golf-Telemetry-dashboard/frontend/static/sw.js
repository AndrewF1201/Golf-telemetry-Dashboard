const CACHE_NAME = "gtee-v2";
const APP_ASSETS = [
  "/",
  "/static/styles.css",
  "/static/stats.js",
  "/static/api.js",
  "/static/charts.js",
  "/static/summary.js",
  "/static/goals.js",
  "/static/app.js",
  "/static/manifest.json",
  "/static/fonts/BLACKOPS2.ttf",
  "/images/gtee-icon.svg"
];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(APP_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET") return;

  // Network-first for API data so online updates win, falling back to cache offline
  if (req.url.includes("/api/")) {
    event.respondWith(
      fetch(req)
        .then(res => {
          const copy = res.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(req, copy));
          return res;
        })
        .catch(() => caches.match(req))
    );
    return;
  }

  // Cache-first for static app shell assets
  event.respondWith(
    caches.match(req).then(cached => cached || fetch(req))
  );
});
