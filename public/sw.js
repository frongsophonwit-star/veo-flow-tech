// Minimal, safe pass-through Service Worker for PWA installability (v4.4b).
// NEVER intercepts or caches localhost, non-GET, /api/*, /_next/*, /ffmpeg/*, blob:, or data:.

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
  try {
    const req = event.request;
    if (req.method !== "GET") return;

    const url = new URL(req.url);
    if (url.protocol !== "http:" && url.protocol !== "https:") return;

    // Never intercept localhost dev traffic or dynamic/WASM routes
    if (
      url.hostname === "localhost" ||
      url.hostname === "127.0.0.1" ||
      url.hostname === "::1" ||
      url.pathname.startsWith("/api/") ||
      url.pathname.startsWith("/_next/") ||
      url.pathname.startsWith("/ffmpeg/")
    ) {
      return;
    }

    event.respondWith(
      (async () => {
        try {
          return await fetch(req);
        } catch {
          return new Response("Offline", {
            status: 503,
            statusText: "Service Unavailable",
          });
        }
      })()
    );
  } catch {
    // Ignore malformed URLs cleanly without throwing
  }
});
