// ทำให้ติดตั้งเป็นแอปได้ ข้อมูลทั้งหมดยังดึงสดจากเซิร์ฟเวอร์ทุกครั้ง
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).catch(() => new Response(
      '<meta charset="utf-8"><body style="font-family:sans-serif;padding:2em">ไม่มีอินเทอร์เน็ต กรุณาเชื่อมต่อแล้วลองใหม่</body>',
      {headers: {'Content-Type': 'text/html; charset=utf-8'}})));
  }
});
