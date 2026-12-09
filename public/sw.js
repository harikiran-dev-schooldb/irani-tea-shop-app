/* Irani Tea PWA — authenticated data is never cached by the service worker. */
const STATIC_CACHE = "irani-tea-static-v14";
const STATIC = [
  "/offline.html",
  "/manifest.webmanifest",
  "/customer.webmanifest",
  "/order-qr.svg",
  "/icon.svg",
  "/favicon.svg",
  "/icons/irani-premium.webp",
  "/icons/irani-premium-192.png",
  "/icons/irani-premium-512.png",
  "/icons/irani-premium-180.png",
  "/icons/irani-premium-32.png",
  "/irani-tea-banner.png",
];
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then((cache) => cache.addAll(STATIC)).then(() => self.skipWaiting()),
  );
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(
      keys.filter((key) => key.startsWith("irani-tea-") && key !== STATIC_CACHE)
        .map((key) => caches.delete(key)),
    )).then(() => self.clients.claim()),
  );
});
self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") self.skipWaiting();
});
self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never cache personal sessions, API/financial data, HTML navigations,
  // account flows, or mutable application endpoints.
  if (
    url.pathname.startsWith("/api/") ||
    url.pathname.includes("/auth") ||
    url.pathname.startsWith("/callback") ||
    url.pathname.startsWith("/signin") ||
    url.pathname.startsWith("/signout")
  ) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request, { cache: "no-store" }).catch(async () =>
        (await caches.match("/offline.html")) || Response.error()
      ),
    );
    return;
  }

  const isStatic = url.pathname.startsWith("/_next/static/") || STATIC.includes(url.pathname);
  if (!isStatic) return;
  event.respondWith(
    caches.match(request).then((cached) => cached || fetch(request).then((response) => {
      if (response.ok && response.type === "basic") {
        const copy = response.clone();
        event.waitUntil(caches.open(STATIC_CACHE).then((cache) => cache.put(request, copy)));
      }
      return response;
    })),
  );
});

self.addEventListener("push", (event) => {
  let payload = {};
  try { payload = event.data?.json() || {}; } catch { /* use generic alert */ }
  event.waitUntil(self.registration.showNotification("Irani Tea", {
    body: "You have a new business alert. Open the app to view it.",
    icon: "/icons/irani-premium-192.png",
    badge: "/icons/irani-premium-32.png",
    tag: typeof payload.tag === "string" ? payload.tag.slice(0, 100) : "business-alert",
    data: { url: "/" }
  }));
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const existing = windows.find(client => new URL(client.url).origin === self.location.origin);
    if (existing) return existing.focus();
    return self.clients.openWindow("/");
  })());
});
