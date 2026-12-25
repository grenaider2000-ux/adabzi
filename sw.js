'use strict';

const CACHE_NAME = 'adabazi-cache-v1';
const PRECACHE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './words.json'
];

// نصب Service Worker و کش کردن دقیق فایل‌های اصلی
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_ASSETS))
      .then(() => self.skipWaiting())
  );
});

// فعال‌سازی و پاکسازی کش‌های قدیمی‌تر
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((oldKey) => caches.delete(oldKey))
        )
      )
      .then(() => self.clients.claim())
  );
});

// استراتژی هوشمند دریافت درخواست‌ها برای عملکرد ۱۰۰٪ آفلاین در Safari آیفون
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // استراتژی Network-First با Fallback کش برای words.json
  if (url.pathname.endsWith('/words.json') || url.pathname === 'words.json') {
    event.respondWith(
      fetch(request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.ok) {
            const copy = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('./words.json', copy));
          }
          return networkResponse;
        })
        .catch(() =>
          caches.match(request).then((cached) => cached || caches.match('./words.json'))
        )
    );
    return;
  }

  // استراتژی Cache-First با آپدیت پس‌زمینه و Fallback شبکه برای فایل‌های اصلی
  event.respondWith(
    caches.match(request).then((cachedResponse) => {
      const networkFetch = fetch(request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.ok) {
            const copy = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return networkResponse;
        })
        .catch(() => null);

      if (cachedResponse) {
        event.waitUntil(networkFetch);
        return cachedResponse;
      }

      return networkFetch.then((networkResponse) => {
        if (networkResponse) return networkResponse;
        // در حالت Airplane Mode هنگام باز کردن مستقیم اپ، همیشه index.html کش‌شده برگردد
        if (request.mode === 'navigate') {
          return caches.match('./index.html').then((fallback) => fallback || caches.match('./'));
        }
        return Response.error();
      });
    })
  );
});
