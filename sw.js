// عامل الخدمة: يجعل التطبيق يعمل بدون إنترنت (عدا الفيديوهات)
const CACHE = 'lamy-v10';
const CORE = ['./', './index.html', './style.css', './app.js', './content.json', './manifest.webmanifest', './logo.png', './icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // المحتوى: الشبكة أولاً ليظهر الجديد فوراً، ثم النسخة المحفوظة
  if (url.pathname.endsWith('content.json')) {
    e.respondWith(fetch(e.request).then(r => { const cp = r.clone(); caches.open(CACHE).then(c => c.put(e.request, cp)); return r; }).catch(() => caches.match(e.request)));
    return;
  }
  e.respondWith(caches.match(e.request).then(r => r || fetch(e.request)));
});
