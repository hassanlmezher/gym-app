/* StrengthLog service worker — keeps today's workout available offline.
 * Static assets: cache-first. Pages + RSC payloads: network-first with a short timeout, cached fallback.
 * Writes (POST/DELETE) are never cached; the app queues them itself while offline. */
const VERSION = "sl-v1";
const STATIC = `${VERSION}-static`;
const PAGES = `${VERSION}-pages`;
const RSC = `${VERSION}-rsc`;
const PRECACHE = ["/", "/body", "/history", "/manifest.webmanifest", "/icons/icon-192.png", "/icons/icon-512.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(PAGES)
      .then((c) => Promise.allSettled(PRECACHE.map((u) => fetch(u, { credentials: "same-origin" }).then((r) => (r.ok && !r.redirected ? c.put(u, r) : null)))))
      .then(() => self.skipWaiting()),
  );
});

// The page sends the JS/CSS/font URLs it already loaded so the first install is offline-ready too.
self.addEventListener("message", (event) => {
  if (event.data?.type !== "warm" || !Array.isArray(event.data.urls)) return;
  event.waitUntil(
    caches.open(STATIC).then((c) =>
      Promise.allSettled(
        event.data.urls
          .filter((u) => typeof u === "string" && new URL(u).origin === self.location.origin && new URL(u).pathname.startsWith("/_next/static/"))
          .map((u) => c.match(u).then((hit) => hit || fetch(u).then((r) => (cacheable(r) ? c.put(u, r) : null)))),
      ),
    ),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

const timeout = (ms) => new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), ms));
const cacheable = (res) => res && res.ok && !res.redirected && res.type === "basic";

function rscKey(url) {
  const u = new URL(url);
  u.searchParams.delete("_rsc");
  return `${u.origin}${u.pathname}${u.search}#rsc`;
}

async function networkFirst(request, cacheName, key, fallbackKey) {
  const cache = await caches.open(cacheName);
  try {
    const res = await Promise.race([fetch(request), timeout(4500)]);
    if (cacheable(res)) cache.put(key, res.clone());
    return res;
  } catch (err) {
    const hit = (await cache.match(key, { ignoreVary: true })) || (fallbackKey && (await cache.match(fallbackKey, { ignoreVary: true })));
    if (hit) return hit;
    throw err;
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(STATIC);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (cacheable(res)) cache.put(request, res.clone());
  return res;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;

  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/") || /\.(woff2?|png|svg|ico)$/.test(url.pathname)) {
    event.respondWith(cacheFirst(request));
    return;
  }

  if (request.headers.get("RSC") === "1") {
    event.respondWith(networkFirst(request, RSC, rscKey(request.url)));
    return;
  }

  if (request.mode === "navigate") {
    const key = `${url.origin}${url.pathname}`;
    event.respondWith(networkFirst(request, PAGES, key, `${url.origin}/`));
  }
});
