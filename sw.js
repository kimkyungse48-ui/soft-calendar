const CACHE_NAME = "soft-calendar-v2";
const APP_SHELL = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./icon-192.png",
  "./icon-512.png",
  "./apple-touch-icon.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;

  const request = event.request;
  const url = new URL(request.url);
  const scopePath = new URL(self.registration.scope).pathname;

  if (url.origin !== self.location.origin || !url.pathname.startsWith(scopePath)) {
    return;
  }

  const isNavigation =
    request.mode === "navigate" ||
    url.pathname === scopePath ||
    url.pathname === scopePath + "index.html";

  // App page: network-first so an updated page reaches the installed PWA right away;
  // fall back to the cached shell when offline.
  if (isNavigation) {
    event.respondWith(
      fetch(request, { cache: "no-cache" })
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() =>
          caches.match(request).then((cached) => {
            if (cached) return cached;
            return caches.match("./index.html").then(
              (shell) =>
                shell || caches.match("./").then((root) => root || new Response("Offline", { status: 503, statusText: "Offline" }))
            );
          })
        )
    );
    return;
  }

  // Static assets: serve from cache when present, refresh in the background.
  event.respondWith(
    caches.match(request).then((cached) => {
      const network = fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(
          () => cached || new Response("Offline", { status: 503, statusText: "Offline" })
        );
      return cached || network;
    })
  );
});
