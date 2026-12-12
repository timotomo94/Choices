// Service worker: lets the installed app open without a connection, and keeps each page load to
// one deploy's files. The page is always checked with the server (a quick "has it changed?" when
// it hasn't), so a page saved in the browser can't load a newer deploy's files. Each deploy gives
// its files their own addresses (scripts/stamp-version.mjs), so a new page can't load old ones.
// Saved copies are only used offline. Requests to other sites (Google) are not touched.
const CACHE = 'choices-v1'; // renamed on each deploy, which drops the previous deploy's copies

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((n) => n !== CACHE).map((n) => caches.delete(n)));
    await self.clients.claim();
  })());
});

/** The page itself, checked with the server rather than taken from the browser's cache. */
async function fetchPage(request) {
  const response = await fetch(request.url, { cache: 'no-cache' });
  // A page load can't be answered with a redirect that was already followed: send the browser there.
  return response.redirected ? Response.redirect(response.url, 302) : response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const response = request.mode === 'navigate' ? await fetchPage(request) : await fetch(request);
      if (response.ok) cache.put(request, response.clone());
      return response;
    } catch (err) {
      const cached = await cache.match(request, { ignoreSearch: request.mode === 'navigate' });
      if (cached) return cached;
      throw err;
    }
  })());
});
