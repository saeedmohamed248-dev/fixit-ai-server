// 🔔 إشعارات «فكّرني أول ما المهرجان يبدأ» لعملاء FixIt
// مابنخزّنش أي صفحات — بس بنعرض الإشعار ونفتح العروض لما العميل يدوس
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('push', (e) => {
  e.waitUntil((async () => {
    let ev = null;
    // 1) حملة من لوحة التحكم مخصوصة للجهاز ده؟
    try {
      const sub = await self.registration.pushManager.getSubscription();
      if (sub) { const r = await fetch('/api/push', { method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'inbox', ep: sub.endpoint }) }); if (r.ok) ev = await r.json(); }
    } catch {}
    // 2) وإلا: إشعار المهرجان
    if (!ev) try { const r = await fetch('/api/flash?pushEvent=1', { cache: 'no-store' }); if (r.ok) ev = await r.json(); } catch {}
    await self.registration.showNotification((ev && ev.title) || '⚡ المهرجان بدأ في FixIt', {
      body: (ev && ev.body) || 'الحق القطع بالخصم قبل ما تخلص',
      icon: '/assets/fixit-logo-square.png', badge: '/assets/fixit-logo-square.png',
      tag: (ev && ev.id) || 'fixit-flash', renotify: true, vibrate: [200, 100, 200],
      image: (ev && ev.image) || undefined,
      data: { url: (ev && ev.url) || '/sale.html', cid: (ev && /^p[ca]\w+$/.test(ev.id || '') && ev.id) || '' },
    });
  })());
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || '/sale.html';
  const cid = e.notification.data && e.notification.data.cid;
  if (cid) e.waitUntil(fetch('/api/push', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'click', cid }) }).catch(() => {}));
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const c = all.find((w) => !w.url.includes('/admin'));
    if (c) { await c.focus(); c.navigate(url); } else await self.clients.openWindow(url);
  })());
});

// 📱 تطبيق العملاء (PWA): لازم يكون فيه fetch handler علشان المتصفح يعرض «تثبيت التطبيق».
// مابنخزّنش صفحات (الأسعار والمخزون بيتغيّروا) — بس لو النت قاطع بنعرض رسالة بدل صفحة الديناصور.
self.addEventListener('fetch', (e) => {
  if (e.request.mode !== 'navigate') return;
  e.respondWith(fetch(e.request).catch(() => new Response(
    '<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>FixIt</title>' +
    '<body style="font-family:system-ui;text-align:center;padding:60px 20px;background:#f4f5f7;color:#101828">' +
    '<img src="/assets/app-icon-192.png" width="96" style="border-radius:22px"><h2>مفيش إنترنت دلوقتي</h2>' +
    '<p>اتأكد من النت وجرّب تاني.</p><button onclick="location.reload()" style="padding:12px 24px;border:0;border-radius:10px;background:#2b4bd4;color:#fff;font-size:16px">جرّب تاني</button></body></html>',
    { headers: { 'Content-Type': 'text/html; charset=utf-8' } })));
});
