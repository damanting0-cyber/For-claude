const PREFIX = 'networth-';
const CACHE = PREFIX + 'f7c984eb96ba';
const FILES = ["./apple-touch-icon.png", "./assets/index-CN-crPIj.js", "./assets/index-hznKF3Vi.css", "./icon-192.png", "./icon-512.png", "./index.html", "./manifest.webmanifest"];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((ks) => Promise.all(ks.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  // 화면은 새 버전을 우선하고, 연결이 없거나 느리면 저장된 버전을 쓴다.
  if (request.mode === 'navigate') {
    const cached = () => caches.open(CACHE).then((c) => c.match('./index.html', { ignoreVary: true }));
    e.respondWith(
      Promise.race([
        fetch(request).then((r) => (r.ok ? r : cached().then((c) => c || r))),
        new Promise((_, reject) => setTimeout(reject, 3000)),
      ]).catch(async () => (await cached()) || fetch(request)),
    );
    return;
  }
  e.respondWith(caches.open(CACHE).then((c) => c.match(request, { ignoreVary: true })).then((r) => r || fetch(request)));
});
