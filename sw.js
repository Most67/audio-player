const CACHE = 'audio-player-v3';
const FILES = ['./', 'index.html', 'style.css', 'app.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES).then(() => c.add('audio.mp3').catch(() => {}))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => e.waitUntil(clients.claim()));

// الشبكة أولًا، والنسخة المخزنة عند انقطاع الاتصال
self.addEventListener('fetch', e => {
  e.respondWith(fetch(e.request).catch(async () => {
    const cached = await caches.match(e.request, { ignoreSearch: true });
    if (!cached) return Response.error();
    const range = /bytes=(\d+)-(\d*)/.exec(e.request.headers.get('range') || '');
    if (!range) return cached;
    // بعض المتصفحات تطلب الصوت على أجزاء
    const blob = await cached.blob();
    const start = Number(range[1]);
    const end = range[2] ? Math.min(Number(range[2]), blob.size - 1) : blob.size - 1;
    return new Response(blob.slice(start, end + 1), {
      status: 206,
      headers: {
        'Content-Type': 'audio/mpeg',
        'Content-Range': `bytes ${start}-${end}/${blob.size}`,
        'Content-Length': String(end - start + 1)
      }
    });
  }));
});
