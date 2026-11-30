/* StrengthLog service worker — the whole app opens without a connection.
 * Static assets: cache-first. Pages: network-first with a short timeout, cached fallback.
 * The API is never cached: data lives in the app's own on-device store. */
const VERSION = "sl-v2";
const STATIC = `${VERSION}-static`;
const PAGES = `${VERSION}-pages`;
const SCREENS = ["/", "/history", "/body", "/settings"];
const EXTRAS = ["/manifest.webmanifest", "/icons/icon-192.png", "/icons/icon-512.png"];

const isAsset = (path) => path.startsWith("/_next/static/") || path.startsWith("/icons/") || /\.(woff2?|png|svg|ico)$/.test(path);

async function addAsset(cache, url) {
  if (await cache.match(url)) return;
  const res = await fetch(url);
  if (cacheable(res)) await cache.put(url, res);
}

/** Download every screen and each file it needs, including screens never opened yet. */
async function warm(urls = []) {
  const pages = await caches.open(PAGES);
  const assets = new Set([...EXTRAS, ...urls]);
  await Promise.allSettled(
    SCREENS.map(async (path) => {
      const res = await fetch(path, { credentials: "same-origin", cache: "no-store" });
      if (!cacheable(res)) return; // locked: try again after unlocking
      const html = await res.clone().text();
      for (const [file] of html.matchAll(/\/_next\/static\/[^"'\\\s)<>]+/g)) assets.add(file);
      await pages.put(new URL(path, self.location.origin).href, res);
    }),
  );
  const cache = await caches.open(STATIC);
  await Promise.allSettled([...assets].map((u) => addAsset(cache, u)));
}

self.addEventListener("install", (event) => {
  event.waitUntil(warm().then(() => self.skipWaiting()));
});

// Each app open sends the files it loaded and refreshes the offline copy.
self.addEventListener("message", (event) => {
  if (event.data?.type !== "warm" || !Array.isArray(event.data.urls)) return;
  const own = event.data.urls.filter((u) => typeof u === "string" && new URL(u).origin === self.location.origin && new URL(u).pathname.startsWith("/_next/static/"));
  event.waitUntil(warm(own));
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

async function networkFirst(request, key, fallbackKey) {
  const cache = await caches.open(PAGES);
  const network = fetch(request).then((res) => {
    if (cacheable(res)) cache.put(key, res.clone());
    return res;
  });
  try {
    return await Promise.race([network, timeout(2500)]);
  } catch {
    // offline or slow: the saved copy, otherwise keep waiting for the network
    return (await cache.match(key, { ignoreVary: true })) || (await cache.match(fallbackKey, { ignoreVary: true })) || network;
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

  if (isAsset(url.pathname)) {
    event.respondWith(cacheFirst(request));
    return;
  }

  // In-app navigation data isn't cached: when it fails offline, Next.js loads the saved page instead.
  if (request.mode === "navigate") {
    event.respondWith(networkFirst(request, `${url.origin}${url.pathname}`, `${url.origin}/`));
  }
});
