// 📱 تطبيق لوحة التحكم (PWA) + 🔔 إشعارات Push حتى واللوحة مقفولة
// مابنخزّنش بيانات الموقع — بس توكن الأدمن (في Cache) علشان نسأل السيرفر عن آخر حدث
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});

async function adminToken() {
  try { const c = await caches.open('fixit-admin'); const r = await c.match('/__adm_token'); return r ? await r.text() : ''; } catch { return ''; }
}

self.addEventListener('push', (e) => {
  e.waitUntil((async () => {
    let ev = null;
    try {
      const tok = await adminToken();
      const r = await fetch('/api/staff?latest=1', { headers: { Authorization: 'Bearer ' + tok }, cache: 'no-store' });
      if (r.ok) ev = await r.json();
    } catch {}
    const title = (ev && ev.title) || '🛒 فيه جديد في FixIt';
    await self.registration.showNotification(title, {
      body: (ev && ev.body) || 'افتح لوحة التحكم علشان تشوف التفاصيل',
      icon: '/assets/fixit-logo-square.png',
      badge: '/assets/fixit-logo-square.png',
      tag: (ev && ev.id) || 'fixit-' + Date.now(),
      renotify: true,
      requireInteraction: true,
      vibrate: [200, 100, 200, 100, 300],
      data: { url: (ev && ev.url) || '/admin.html#orders' },
    });
  })());
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || '/admin.html#orders';
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const c = all.find((w) => w.url.includes('/admin'));
    if (c) { await c.focus(); c.navigate(url); } else await self.clients.openWindow(url);
  })());
});
