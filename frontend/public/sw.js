/* RideSaathi service worker: keeps the app shell available offline.
 * - Pages: network first, falling back to the cached shell (the app then shows its
 *   offline quick phrases and last Driver Card from local storage).
 * - Built assets and fonts: cache first (asset file names are content-hashed).
 * - /api: never cached here; conversations stay on the server, not in caches.
 * - The offline models are stored by the app itself, not here: speech in "rs-stt-*"
 *   (src/offline/stt/store.ts), translation in "rs-offline-*" (src/offline/modelStore.ts).
 *   Their runtime files live in /assets and are cached like any other asset.
 */
const VERSION = "rs-v2"; // v2: drops a .mjs cached with the wrong type before the nginx fix
const SHELL = ["/", "/index.html", "/favicon.svg", "/manifest.webmanifest", "/icon-192.png", "/icon-512.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(VERSION).then((cache) => cache.addAll(SHELL)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      // Only our own old shells: the offline model caches ("rs-stt-*", "rs-offline-*") are kept.
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("rs-v") && k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

const cacheFirst = async (request) => {
  const cached = await caches.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok || response.type === "opaque") {
    const cache = await caches.open(VERSION);
    cache.put(request, response.clone());
  }
  return response;
};

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);

  if (url.origin === self.location.origin && url.pathname.startsWith("/api/")) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(VERSION).then((cache) => cache.put("/index.html", copy));
          return response;
        })
        .catch(async () => (await caches.match("/index.html")) || Response.error()),
    );
    return;
  }

  const isAsset = url.origin === self.location.origin && (url.pathname.startsWith("/assets/") || SHELL.includes(url.pathname));
  const isFont = url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com";
  if (isAsset || isFont) event.respondWith(cacheFirst(request));
});
