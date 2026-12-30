/* Opens the app without internet, and on weak internet.
 *
 * With internet nothing changes: the page always comes from the website first, so a new version shows at the next
 * start, as before. Only without an answer the page that was saved last is shown. It is saved together with every
 * file it needs or not at all, so that a half loaded version can never open.
 *
 * To switch this off for everybody, replace this whole file with the next lines and publish. Phones fetch this file
 * again when the app opens. Do not just delete it: then the old one stays on phones that have it.
 *   self.addEventListener('install', () => self.skipWaiting());
 *   self.addEventListener('activate', (event) => event.waitUntil(
 *     caches.delete('app').then(() => self.registration.unregister())));
 */
const CACHE = 'app';
const PAGE = '/';
const FILES = '/asset-manifest.json';
const PAGE_SECONDS = 4;

const isFile = (path) => /^\/static\/.+\.(js|css|woff2?|png|jpe?g|svg)$/.test(path);
// These are no pages of the app.
const isOther = (path) => /^\/(download|api|\.netlify|static)\//.test(path);

/** The website answers with the page also for files that no longer exist. That must never be kept as a script. */
const isRealFile = (response) => response.ok && response.type === 'basic' && !/text\/html/.test(response.headers.get('content-type') || 'text/html');

const keepFile = async (cache, path) => {
  if (await cache.match(path)) return;
  const response = await fetch(path);
  if (!isRealFile(response)) throw new Error(`Not a file of the app: ${path}`);
  await cache.put(path, response);
};

/** Removes files of old versions. The version before stays, because it can still be open somewhere. */
const tidy = async (cache) => {
  const response = await fetch(FILES, { cache: 'no-store' });
  const text = await response.text();
  const now = Object.values(JSON.parse(text).files);
  const saved = await cache.match(FILES);
  const before = saved ? Object.values((await saved.json()).files) : [];
  const wanted = new Set([PAGE, FILES, ...now, ...before]);
  for (const request of await cache.keys()) {
    if (!wanted.has(new URL(request.url).pathname)) await cache.delete(request);
  }
  await cache.put(FILES, new Response(text, { headers: { 'content-type': 'application/json' } }));
};

let saving = Promise.resolve();

const savePage = async (response) => {
  const text = await response.text();
  if (!text.includes('id="root"')) return; // such as the login page of a hotel's Wi-Fi
  const cache = await caches.open(CACHE);
  const saved = await cache.match(PAGE);
  if (saved && (await saved.text()) === text) return;
  const needed = [...text.matchAll(/(?:src|href)="(\/static\/[^"]+)"/g)].map((match) => match[1]);
  await Promise.all([...new Set(needed)].filter(isFile).map((path) => keepFile(cache, path)));
  const headers = new Headers(response.headers);
  ['content-encoding', 'content-length'].forEach((name) => headers.delete(name));
  await cache.put(PAGE, new Response(text, { headers }));
  await tidy(cache).catch(() => {}); // next time
};

const keepPage = (response) => {
  saving = saving.then(() => savePage(response)).catch(() => {}); // the page saved before stays
  return saving;
};

const page = (event) => {
  const online = (async () => (await event.preloadResponse) || fetch(event.request))();
  // On weak internet the new version still arrives behind the old one, and shows at the next start.
  event.waitUntil(online.then((response) => (response.ok ? keepPage(response.clone()) : undefined)).catch(() => {}));
  const saved = async () => (await (await caches.open(CACHE)).match(PAGE)) || null;
  const late = new Promise((resolve) => { setTimeout(resolve, PAGE_SECONDS * 1000); }).then(saved);
  return (async () => {
    try {
      const first = await Promise.race([online, late]);
      const response = first || (await online); // nothing saved yet: go on waiting
      return response.status >= 500 ? (await saved()) || response : response;
    } catch (error) {
      const last = await saved();
      if (last) return last;
      throw error;
    }
  })();
};

// The name of a file changes with its content, so a saved one is always right.
const file = async (event, path) => {
  const cache = await caches.open(CACHE).catch(() => null);
  const saved = cache && (await cache.match(path));
  if (saved) return saved;
  const response = await fetch(event.request);
  if (cache && isRealFile(response)) event.waitUntil(cache.put(path, response.clone()).catch(() => {}));
  return response;
};

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(fetch(PAGE, { cache: 'no-cache' }).then(keepPage).catch(() => {}));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    if (self.registration.navigationPreload) await self.registration.navigationPreload.enable().catch(() => {});
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const { origin, pathname } = new URL(request.url);
  // Everything else, such as the database, the login and the assistant, does not pass through here.
  if (origin !== self.location.origin || request.method !== 'GET') return;
  if (request.mode === 'navigate') {
    if (!isOther(pathname)) event.respondWith(page(event));
  } else if (isFile(pathname) && !request.headers.has('range')) {
    event.respondWith(file(event, pathname));
  }
});

// The app names the files it has loaded: at the first visit they came before this file was at work.
self.addEventListener('message', (event) => {
  const paths = Array.isArray(event.data?.loaded) ? event.data.loaded.filter((path) => typeof path === 'string' && isFile(path)) : [];
  if (!paths.length) return;
  event.waitUntil(caches.open(CACHE).then((cache) => Promise.all(paths.map((path) => keepFile(cache, path).catch(() => {})))).catch(() => {}));
});
