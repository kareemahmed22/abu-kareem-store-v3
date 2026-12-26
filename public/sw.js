/*
 * Service worker for محل أبو كريم (PWA install + offline fallback).
 *
 * Safety rules:
 * - Only GET requests to our own origin are ever handled.
 * - Account/admin/auth paths and anything API-like are NEVER cached and
 *   never served from cache: they always go straight to the network.
 * - Navigations are network-first; the cached Arabic /offline page is
 *   shown only when the network fails.
 * - Immutable build assets (/_next/static), images, icons and fonts are
 *   cache-first so repeat visits and the installed app open fast.
 *
 * Bump CACHE_VERSION when the offline page or this strategy changes;
 * old caches are deleted on activate.
 */

const CACHE_VERSION = "v1";
const STATIC_CACHE = `abu-kareem-static-${CACHE_VERSION}`;
const OFFLINE_URL = "/offline";

// Paths that must never be cached or answered from cache: private account
// and admin areas, auth flows, and any API endpoint.
const NEVER_CACHE_PREFIXES = [
  "/admin",
  "/login",
  "/account",
  "/technician",
  "/auth",
  "/reset-password",
  "/api",
];

// Precached on install: the offline page plus the app icons, so the
// installed app and the offline screen always have their artwork.
const PRECACHE_URLS = [
  OFFLINE_URL,
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-512.png",
  "/icons/apple-touch-icon.png",
];

function isNeverCachePath(pathname) {
  return NEVER_CACHE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

function isStaticAsset(url, request) {
  if (url.pathname.startsWith("/_next/static/")) return true;
  if (url.pathname.startsWith("/icons/") || url.pathname.startsWith("/images/")) return true;
  return ["image", "font", "style", "script"].includes(request.destination);
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== STATIC_CACHE).map((key) => caches.delete(key))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;

  // Never intercept writes (POST forms, server actions, auth, orders).
  if (request.method !== "GET") return;

  const url = new URL(request.url);

  // Cross-origin (Supabase, fonts CDN, maps…) goes straight to network.
  if (url.origin !== self.location.origin) return;

  // Private/auth/API paths: network only, nothing stored, nothing replayed.
  if (isNeverCachePath(url.pathname)) return;

  // Optimized images (/_next/image?url=…) hide their source page, so only
  // cache them when the referring page is a public one — an image loaded
  // inside /admin or /account must never land in the cache.
  if (url.pathname === "/_next/image") {
    let referrerPath = "";
    try {
      referrerPath = new URL(request.referrer).pathname;
    } catch {
      referrerPath = "";
    }
    if (!referrerPath || isNeverCachePath(referrerPath)) return;
  }

  // Page navigations: fresh HTML first, Arabic offline page as fallback.
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(async () => {
        const cache = await caches.open(STATIC_CACHE);
        const offline = await cache.match(OFFLINE_URL);
        return (
          offline ||
          new Response("أنت غير متصل بالإنترنت حاليًا.", {
            status: 503,
            headers: { "Content-Type": "text/plain; charset=utf-8" },
          })
        );
      }),
    );
    return;
  }

  // Static assets: cache-first, then fill the cache from the network.
  if (isStaticAsset(url, request)) {
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        const response = await fetch(request);
        if (response.ok) cache.put(request, response.clone());
        return response;
      }),
    );
  }
  // Everything else (RSC payloads, data fetches) is left to the network.
});
