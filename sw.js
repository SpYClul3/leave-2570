// ทำให้ติดตั้งเป็นแอปได้ และรับแจ้งเตือนสำหรับผู้ดูแล (ข้อมูลทั้งหมดยังดึงสดจากเซิร์ฟเวอร์ทุกครั้ง)
self.addEventListener('install', () => self.skipWaiting());
// แคชของแอปนี้ขึ้นต้นด้วย 'leave2570-' เท่านั้น — แอปอื่นบนโดเมนเดียวกันใช้ Cache Storage ร่วมกัน ห้ามลบของเขา
const KEEP = ['leave2570-cfg'];
self.addEventListener('activate', e => e.waitUntil(
  caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('leave2570-') && !KEEP.includes(k)).map(k => caches.delete(k))))
    .catch(() => {})
    .then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).catch(() => new Response(
      '<meta charset="utf-8"><body style="font-family:sans-serif;padding:2em">ไม่มีอินเทอร์เน็ต กรุณาเชื่อมต่อแล้วลองใหม่</body>',
      {headers: {'Content-Type': 'text/html; charset=utf-8'}})));
  }
});

// ลิงก์ที่เปิดจากการแจ้งเตือนไม่ใส่รหัส (แอปอ่านรหัสจากที่เก็บในเครื่องเอง)
function noKey(u) {
  try { const x = new URL(u, self.registration.scope); x.searchParams.delete('k'); return x.href; } catch (e) { return './'; }
}

async function cfg() {
  try { const r = await (await caches.open('leave2570-cfg')).match('cfg'); return r ? await r.json() : null; } catch (e) { return null; }
}

self.addEventListener('push', e => e.waitUntil((async () => {
  const c = await cfg();
  let title = 'ระบบลางาน 2570', body = 'มีรายการใหม่ แตะเพื่อดู', count = 0;
  if (c && c.att && c.k) {
    try {
      const r = await fetch(c.att, {method: 'POST', body: JSON.stringify({k: c.k, action: 'inbox'})});
      const j = await r.json();
      const ev = (j.ok && j.data) || [];
      const fresh = ev.filter(x => x.at > (c.seen || 0));
      const list = fresh.length ? fresh : ev.slice(0, 1);
      if (list.length) { body = list.map(x => x.text).join('\n'); count = list.length; }
      if (ev.length) { c.seen = ev[0].at; await (await caches.open('leave2570-cfg')).put('cfg', new Response(JSON.stringify(c))); }
    } catch (x) {}
  }
  if (count > 1) title += ' · ' + count + ' รายการ';
  await self.registration.showNotification(title, {
    body, tag: 'leave2570', renotify: true, icon: 'icon-192.png', badge: 'icon-192.png',
    data: {url: noKey(c && c.url ? c.url : './')}
  });
})()));

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = noKey((e.notification.data && e.notification.data.url) || './');
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({type: 'window', includeUncontrolled: true});
    for (const w of all) if (w.url.startsWith(self.registration.scope)) { await w.focus(); try { w.navigate(url); } catch (x) {} return; }
    await self.clients.openWindow(url);
  })());
});
