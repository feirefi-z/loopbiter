// Offline support: cache the page and everything it loads, serve from cache
// when the network is gone. Hashed asset names make stale entries harmless.
const CACHE = 'loopbiter-v1';

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      const page = await fetch('./', { cache: 'no-cache' });
      const html = await page.clone().text();
      await cache.put('./', page);
      const assets = new Set([...html.matchAll(/(?:src|href)="([^"#]+\.(?:js|css|png|webmanifest))"/g)].map((m) => m[1]));
      // addAll rejects duplicate URLs, and the icon is linked twice.
      await cache.addAll([...assets, 'icon-512.png']);
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) if (key !== CACHE) await caches.delete(key);
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      try {
        const fresh = await fetch(req);
        if (fresh.ok) await cache.put(req, fresh.clone());
        return fresh;
      } catch {
        return (await cache.match(req, { ignoreSearch: true })) ?? (await cache.match('./')) ?? Response.error();
      }
    })(),
  );
});
