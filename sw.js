const VERSION = '94a8e01347c917e2';
const FILES = ["assets/Astrolabe-BQUTjSNq.ttf","assets/AstrolabeSingleLine-oBRPyY5u.ttf","assets/Mada-C2WRbiVX.ttf","assets/NimbusRoman-Regular-BRNvUVVO.otf","assets/NotoSansSymbols-Regular-B2HKv6uB.ttf","assets/__vite-browser-external-dHOYXvWo.js","assets/advanced-class-arabic-LwqMdXDD.js","assets/advanced-class-english-ukz6wdEL.js","assets/app-192-DVUA5F-_.png","assets/app-512-CNH8gP4E.png","assets/app-BHiDFfNT.svg","assets/app-maskable-512-LyR80PWJ.png","assets/astrolabe-DGPVV9io.svg","assets/basic-class-arabic-Bq-M2FSu.js","assets/basic-class-english-tR8pBj3o.js","assets/bidi_bg-0adBGdSm.wasm","assets/cities-CVJOAfHu.json","assets/default-D3BuvmiO.js","assets/export-worker-DaVT1u7f.js","assets/graphics-context-BS62AMuj.js","assets/harfbuzz-CODTKW78.wasm","assets/index-CbZCFbBo.css","assets/index-ukE46EvM.js","assets/kashida_bg-B3lvPzja.wasm","assets/logo-DVfnclrM.svg","assets/model-DGknOFrx.js","assets/modern-arabic-_RNIVE-y.js","assets/modern-english-YpeIa45C.js","assets/pathops-Csjoeouk.js","assets/pathops-Cy35c4n7.js","assets/pathops_bg-BMw8axOm.wasm","assets/rolldown-runtime-Dl_DZoUm.js","assets/simplified-arabic-CTq6UBaL.js","assets/simplified-english-BC1RgOmt.js","english.html","english.webmanifest","index.html","index.webmanifest"];
/* global VERSION, FILES */
const PREFIX = 'astrolabe-maker-';
const CACHE = PREFIX + VERSION;

self.addEventListener('install', (event) => {
  // Only assets have hashed names. Old HTML can point to scripts that no longer exist.
  const files = FILES.map((file) => (file.startsWith('assets/') ? file : new Request(file, { cache: 'reload' })));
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
  event.respondWith(cache.then(async (store) => (await store.match(file)) ?? fetch(request)));
});
