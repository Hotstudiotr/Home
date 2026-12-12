const CACHE = "hot-games-shell-v3";
const SHELL = [
  "/Home/", "/Home/index.html", "/Home/404.html", "/Home/offline.html",
  "/Home/manifest.webmanifest", "/Home/assets/hot-games-logo.svg", "/Home/assets/pwa-192.png", "/Home/assets/pwa-512.png",
  "/Home/assets/pwa-icon.svg", "/Home/assets/icons/arrow-left.png", "/Home/assets/icons/fullscreen.png", "/Home/assets/icons/home.png",
  "/Home/hotdrift-hero.jpg", "/Home/assets/osm-go-cover.jpg",
  "/Home/game-detail.css", "/Home/game-detail.js", "/Home/firebase-auth.js", "/Home/profile.js", "/Home/user-profile.js",
  "/Home/suggestion-form.js", "/Home/approved-games.js", "/Home/game-reviews.js", "/Home/achievements.js", "/Home/catalog-ratings.js",
  "/Home/weekly-leaderboard.js", "/Home/review-moderation.js", "/Home/pwa.js",
  "/Home/home/hotdrift/", "/Home/home/kanatli-esek/", "/Home/home/kanatli-esek/game.html", "/Home/assets/vendor/three-r128.min.js", "/Home/home/pong/", "/Home/home/pong/game.html", "/Home/home/osmgo/", "/Home/home/tel-orgu-mahalle/"
];
self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith("hot-games-") && key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
async function cachedPage(request, url) {
  const cache = await caches.open(CACHE);
  const exact = await cache.match(request, { ignoreSearch: true });
  if (exact) return exact;
  const path = url.pathname.endsWith("/") ? `${url.pathname}index.html` : `${url.pathname}/index.html`;
  const normalized = await cache.match(path, { ignoreSearch: true });
  return normalized || cache.match("/Home/offline.html");
}
self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin || !url.pathname.startsWith("/Home/") || url.pathname.includes("/functions/") || url.pathname.includes("/rest/")) return;
  if (request.mode === "navigate") {
    event.respondWith(fetch(request).then(async response => {
      if (response.ok) await (await caches.open(CACHE)).put(request, response.clone());
      return response;
    }).catch(() => cachedPage(request, url)));
    return;
  }
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(request, { ignoreSearch: true });
    const network = fetch(request).then(async response => {
      if (response.ok) await cache.put(request, response.clone());
      return response;
    });
    return cached || network;
  })());
});
