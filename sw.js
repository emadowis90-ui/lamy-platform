// عامل الخدمة: يجعل التطبيق يعمل بدون إنترنت (عدا الفيديوهات)
// الشبكة أولاً لكل ملفات المنصة حتى تظهر التحديثات فوراً، والنسخة المحفوظة عند انقطاع الإنترنت
const CACHE = 'lamy-v35';
const CORE = ['./', './index.html', './style.css', './app.js', './content.json', './manifest.webmanifest', './logo.png', './icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (/\.mp4$/i.test(url.pathname)) return; // المتصفح يتعامل مع الفيديو مباشرة
  const isImg = /\.(png|jpe?g|webp|svg|gif)$/i.test(url.pathname);
  if (isImg) { e.respondWith(caches.match(e.request).then(r => r || fetch(e.request))); return; }
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok) { const cp = r.clone(); caches.open(CACHE).then(c => c.put(e.request, cp)); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
