// 🔔 إشعارات «فكّرني أول ما المهرجان يبدأ» لعملاء FixIt
// مابنخزّنش أي صفحات — بس بنعرض الإشعار ونفتح العروض لما العميل يدوس
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('push', (e) => {
  e.waitUntil((async () => {
    let ev = null;
    try { const r = await fetch('/api/flash?pushEvent=1', { cache: 'no-store' }); if (r.ok) ev = await r.json(); } catch {}
    await self.registration.showNotification((ev && ev.title) || '⚡ المهرجان بدأ في FixIt', {
      body: (ev && ev.body) || 'الحق القطع بالخصم قبل ما تخلص',
      icon: '/assets/fixit-logo-square.png', badge: '/assets/fixit-logo-square.png',
      tag: (ev && ev.id) || 'fixit-flash', renotify: true, vibrate: [200, 100, 200],
      data: { url: (ev && ev.url) || '/sale.html' },
    });
  })());
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || '/sale.html';
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const c = all.find((w) => !w.url.includes('/admin'));
    if (c) { await c.focus(); c.navigate(url); } else await self.clients.openWindow(url);
  })());
});
