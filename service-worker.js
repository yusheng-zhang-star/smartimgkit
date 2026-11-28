/*
 * SmartImgKit - Service Worker retired (2026-11-28)
 *
 * Why: the old stale-while-revalidate worker cached whole-site scripts and
 * froze returning visitors on an August build (8-language dropdown, deleted
 * language pages). This is a browser-based image tool — no offline PWA needed.
 *
 * This version purges every cache and unregisters itself. No fetch handler:
 * all requests go straight to the network, so content updates are instant.
 */

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.map((key) => caches.delete(key))))
      .then(() => self.registration.unregister())
      .then(() => self.clients.claim())
  );
});
