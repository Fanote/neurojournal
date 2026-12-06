/* НейроЖурнал — service worker: офлайн-работа и кеш оболочки */
// При изменении файлов приложения увеличивайте версию — старый кеш удалится
const CACHE_VERSION = "nj-v1.5.0";
const SHELL = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./assets/app.css",
  "./assets/brand/logo.png",
  "./assets/icons/icon-32.png",
  "./assets/icons/icon-180.png",
  "./assets/icons/icon-192.png",
  "./assets/icons/icon-512.png",
  "./js/domain.js",
  "./js/store.js",
  "./js/drive.js",
  "./js/data/schedule.js",
  "./js/seed.js",
  "./js/ui.js",
  "./js/app.js",
  "./js/views/forms.js",
  "./js/views/home.js",
  "./js/views/calendar.js",
  "./js/views/children.js",
  "./js/views/subscriptions.js",
  "./js/views/finance.js",
  "./js/views/journal.js",
  "./js/views/settings.js",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_VERSION)
      .then((cache) => cache.addAll(SHELL).catch(() => undefined))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_VERSION).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Навигация: сеть, при отсутствии — кеш
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE_VERSION).then((cache) => cache.put(request, copy));
          return response;
        })
        .catch(() => caches.match(request).then((cached) => cached || caches.match("./index.html"))),
    );
    return;
  }

  // Остальное: сначала сеть (чтобы обновления доходили сразу), при офлайне — кеш
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response && response.status === 200) {
          const copy = response.clone();
          caches.open(CACHE_VERSION).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(() => caches.match(request)),
  );
});
