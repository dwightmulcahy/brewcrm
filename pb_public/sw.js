// Privacy-first offline navigation: do not cache authenticated HTML or API data.
const CACHE = "brewcrm-offline-v1";
self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.add("/offline.html")).then(() => self.skipWaiting()));
});
self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith("brewcrm-offline-") && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", event => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || req.mode !== "navigate" || url.origin !== self.location.origin ||
      !["/","/index.html"].includes(url.pathname)) return;
  event.respondWith(fetch(req,{cache:"no-store"}).catch(() => caches.open(CACHE).then(cache => cache.match("/offline.html"))));
});
