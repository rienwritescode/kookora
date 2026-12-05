// Network first, cached copy when offline (e.g. in the supermarket).
const CACHE = 'kookora-v5';
const FILES = ['.', 'index.html', 'styles.css', 'config.js', 'manifest.webmanifest', 'js/app.js', 'js/core.js', 'js/season.js', 'js/store.js', 'js/recipes.js', 'js/ingredients.js', 'icons/icon.svg'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES))));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
    return res;
  }).catch(() => caches.match(e.request)));
});
