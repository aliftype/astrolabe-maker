/* global VERSION, FILES */
const PREFIX = 'astrolabe-maker-';
const CACHE = PREFIX + VERSION;
const LOGO = FILES.find((file) => file.startsWith('assets/logo-'));
const ICON = FILES.find((file) => file.startsWith('assets/app-192-'));

self.addEventListener('install', (event) => {
  // Only assets have hashed names. Old HTML can point to scripts that no longer exist.
  const files = FILES.filter((file) => file !== LOGO).map((file) =>
    file.startsWith('assets/') ? file : new Request(file, { cache: 'reload' }),
  );
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(files)));
});

async function activate() {
  const names = await caches.keys();
  const old = names.filter((name) => name.startsWith(PREFIX) && name !== CACHE);
  await Promise.all(old.map((name) => caches.delete(name)));
  // The first tab should work offline without a reload.
  await self.clients.claim();
}

self.addEventListener('activate', (event) => event.waitUntil(activate()));

/** The site adds metadata after the build. Refresh it without mixing files from different releases. */
async function refreshPage(cache, file) {
  const response = await fetch(file, { cache: 'no-cache' }).catch(() => null);
  if (!response?.ok) return;
  const html = await response.clone().text();
  if (html.includes(`data-build="${VERSION}"`)) await cache.put(file, response);
}

/** Cache the About logo on first use. Use the app icon if the first visit is offline. */
async function loadLogo(cache, request) {
  const response = await fetch(request).catch(() => null);
  if (!response?.ok) {
    const icon = await cache.match(ICON);
    // Let the browser retry the SVG when the connection returns.
    return new Response(icon.body, { headers: { 'Content-Type': 'image/png', 'Cache-Control': 'no-store' } });
  }
  await cache.put(request, response.clone());
  return response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const { scope } = self.registration;
  if (request.method !== 'GET' || !request.url.startsWith(scope)) return;

  const cache = caches.open(CACHE);
  let file = request.url.slice(scope.length);
  if (request.mode === 'navigate') {
    // The site serves index.html at the directory URL and english.html at /english.
    file = file.split('?')[0] || 'index.html';
    if (!file.endsWith('.html')) file += '.html';
    if (FILES.includes(file)) event.waitUntil(cache.then((store) => refreshPage(store, file)));
  }
  event.respondWith(
    cache.then(async (store) => {
      const cached = await store.match(file);
      if (cached) return cached;
      return file === LOGO ? loadLogo(store, request) : fetch(request);
    }),
  );
});
