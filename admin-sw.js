// 📱 تطبيق لوحة التحكم (PWA): بيخلّي الأدمن يتنزّل على الموبايل ويعرض إشعارات الطلبات
// مابنخزّنش بيانات — كل الطلبات بتروح للسيرفر على طول (البيانات لازم تبقى لحظية)
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const c = all.find((w) => w.url.includes('/admin'));
    if (c) { c.focus(); c.navigate('/admin.html#orders'); } else self.clients.openWindow('/admin.html#orders');
  })());
});
