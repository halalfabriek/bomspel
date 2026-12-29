// Verhoog dit nummer bij elke wijziging, anders blijven telefoons de oude versie tonen.
const VERSIE = 2;
const VOORVOEGSEL = 'digitale-bom-v';
const CACHE = `${VOORVOEGSEL}${VERSIE}`;

const BESTANDEN = [
  './',
  './index.html',
  './stijl.css',
  './app.js',
  './logica.js',
  './geluid.js',
  './manifest.webmanifest',
  './icoon.svg',
  './icoon-192.png',
  './icoon-512.png',
  './apple-touch-icon.png',
].map((pad) => new URL(pad, self.registration.scope).href);

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(BESTANDEN.map((url) => new Request(url, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    // Alleen eigen oude versies weg: andere sites op hetzelfde github.io-adres delen deze opslag.
    const namen = await caches.keys();
    await Promise.all(namen
      .filter((naam) => naam.startsWith(VOORVOEGSEL) && naam !== CACHE)
      .map((naam) => caches.delete(naam)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  const adres = url.origin + url.pathname;
  if (!BESTANDEN.includes(adres)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    return (await cache.match(adres)) || fetch(e.request);
  })());
});
