// The browser version offline. SHELL, FILES, SOUND and SAMPLES are written above by web-app.mjs.
// All apps of one github.io account share an origin, so only caches with this prefix are touched.
const MINE = 'gehoerbildung-';
const url = (f) => new URL(f, self.registration.scope).href;

self.addEventListener('install', (e) => e.waitUntil((async () => {
  // past the browser cache: old and new files must not be mixed
  await (await caches.open(MINE + SHELL)).addAll(FILES.map((f) => new Request(url(f), { cache: 'reload' })));
  await self.skipWaiting();
})()));

self.addEventListener('activate', (e) => e.waitUntil((async () => {
  const mine = (await caches.keys()).filter((k) => k.startsWith(MINE));
  // a page that is still open may need files of the version before
  const shells = mine.filter((k) => k.startsWith(`${MINE}shell-`)).sort().slice(-2);
  await Promise.all(mine.filter((k) => !shells.includes(k) && k !== MINE + SHELL && k !== MINE + SOUND).map((k) => caches.delete(k)));
  await self.clients.claim();
})()));

/** All instruments, one after the other, so that every one sounds without a connection. */
async function keepSamples() {
  const cache = await caches.open(MINE + SOUND);
  for (const f of SAMPLES) if (!(await cache.match(url(f)))) await cache.add(url(f));
}
self.addEventListener('message', (e) => { if (e.data === 'samples') e.waitUntil(keepSamples().catch(() => {})); });

async function page(request) {
  const cache = await caches.open(MINE + SHELL), have = await cache.match(url('index.html'));
  if (!have) return fetch(request);
  // the newest version, but nobody waits for a bad connection
  const fresh = fetch(request).then((r) => (r.ok ? r : have), () => have);
  return Promise.race([fresh, new Promise((done) => setTimeout(() => done(have), 3000))]).then((r) => r.clone());
}
async function file(request) {
  const names = (await caches.keys()).filter((k) => k.startsWith(MINE)).sort();
  // the current version first: names without a hash can occur in two versions
  for (const k of [MINE + SHELL, MINE + SOUND, ...names]) {
    const have = names.includes(k) && (await (await caches.open(k)).match(request));
    if (have) return have;
  }
  const r = await fetch(request);
  if (r.status === 200 && SAMPLES.some((f) => url(f) === request.url)) await (await caches.open(MINE + SOUND)).put(request, r.clone()).catch(() => {});
  return r;
}
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(e.request.mode === 'navigate' ? page(e.request) : file(e.request));
});
