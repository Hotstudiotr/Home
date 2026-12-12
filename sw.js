const CACHE = "hot-games-shell-v1";
const SHELL = [
  "/Home/",
  "/Home/index.html",
  "/Home/404.html",
  "/Home/manifest.webmanifest",
  "/Home/assets/hot-games-logo.svg",
  "/Home/assets/pwa-192.png",
  "/Home/assets/pwa-512.png",
  "/Home/game-detail.css",
  "/Home/game-detail.js",
  "/Home/firebase-auth.js",
  "/Home/profile.js",
  "/Home/user-profile.js",
  "/Home/suggestion-form.js",
  "/Home/approved-games.js",
  "/Home/game-reviews.js",
  "/Home/achievements.js"
];
self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith("hot-games-") && key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin || !url.pathname.startsWith("/Home/") || url.pathname.includes("/functions/") || url.pathname.includes("/rest/")) return;
  if (request.mode === "navigate") {
    event.respondWith(fetch(request).then(response => {
      if (response.ok) caches.open(CACHE).then(cache => cache.put(request, response.clone()));
      return response;
    }).catch(async () => {
      const cache = await caches.open(CACHE);
      const exact = await cache.match(request);
      if (exact) return exact;
      if (url.pathname.startsWith("/Home/user/")) return (await cache.match("/Home/404.html")) || (await cache.match("/Home/"));
      return (await cache.match("/Home/")) || Response.error();
    }));
    return;
  }
  event.respondWith(caches.match(request).then(cached => {
    const update = fetch(request).then(response => {
      if (response.ok) caches.open(CACHE).then(cache => cache.put(request, response.clone()));
      return response;
    });
    return cached || update;
  }));
});
