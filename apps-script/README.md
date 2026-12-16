# ระบบแนบใบรับรองแพทย์ — Apps Script

- `Upload.gs` — โค้ดจริง (อยู่บน GitHub) ระบบใช้ฉบับในสาขา **`upload-live`** — แก้บน main แล้วยังไม่มีผล จนกว่าจะปล่อยใช้งาน (ดูหัวข้อ "ปล่อยโค้ด Upload.gs ใช้งานจริง")
- `Loader.gs` — ตัวโหลด วางใน Apps Script ครั้งเดียว แล้วไม่ต้องแตะอีก (ยกเว้นเมื่อ `Loader.gs` เองมีการแก้ ดูหัวข้อด้านล่าง)

## ติดตั้ง / ย้ายมาใช้ตัวโหลด (ทำครั้งเดียว)
1. เปิดโปรเจกต์ "แนบใบรับรองแพทย์ 2570" ใน https://script.google.com
2. ลบโค้ดเดิมทั้งหมด → วางโค้ดจาก `Loader.gs` → บันทึก
3. เลือกฟังก์ชัน **setup** → **Run** → อนุญาตสิทธิ์ (จะถามสิทธิ์ "เชื่อมต่อบริการภายนอก" เพิ่ม)
4. **Deploy → Manage deployments → ✏️ → Version: New version → Deploy** (URL เดิม)

## อัปเดตตัวโหลด (เมื่อ `Loader.gs` บน GitHub เปลี่ยน)
`Loader.gs` ไม่อัปเดตเอง ต้องวางใหม่ด้วยมือ:
1. เปิดโปรเจกต์ใน https://script.google.com → เปิดไฟล์ตัวโหลด → ลบของเดิม → วางโค้ดใหม่จาก `Loader.gs` → บันทึก
2. เลือกฟังก์ชัน **setup** → **Run** (ตรวจว่าโหลดโค้ดได้ และเก็บ "สำเนาที่ใช้ได้ล่าสุด" ไว้ครั้งแรก)
3. **Deploy → Manage deployments → ✏️ → Version: New version → Deploy** (URL เดิม — ถ้าไม่ทำข้อนี้ เว็บยังใช้ตัวโหลดเก่า)

## กันระบบล่มเมื่อโค้ดบน GitHub มีปัญหา
ตัวโหลดตรวจโค้ด `Upload.gs` ที่ดึงมาทุกครั้งก่อนใช้:
- ต้องคอมไพล์ผ่าน และมีฟังก์ชันหลักครบ (`doPost`, `doGet`, `handle_`, `setup`)
- ถ้าผ่าน จะเก็บเป็น **สำเนาที่ใช้ได้ล่าสุด** ไว้ใน Script Properties (แบ่งเป็นชิ้น ชิ้นละไม่เกิน 8KB ชื่อขึ้นต้นด้วย `upload_good_`) — ห้ามลบค่าเหล่านี้
- ถ้าดึงจาก GitHub ไม่ได้ หรือโค้ดใหม่พัง ระบบจะใช้สำเนาที่ใช้ได้ล่าสุดแทน งานไม่สะดุด (ดูเหตุผลได้ใน Executions ของ Apps Script)
- ข้อจำกัด: ถ้าโค้ดใหม่คอมไพล์ผ่านแต่ทำงานผิด (บั๊กในตรรกะ) ตัวโหลดจับไม่ได้ ให้แก้บน GitHub แล้วปล่อยใช้งานใหม่ (หรือย้อน `upload-live` กลับไปรุ่นก่อน) แล้วรอ ~10 นาที

## ปล่อยโค้ด Upload.gs ใช้งานจริง (สาขา `upload-live`)
ตัวโหลดรุ่นนี้ดึง `Upload.gs` จากสาขา `upload-live` แทน main — การ push หรือรวมโค้ดเข้า main โดยไม่ตั้งใจจะ**ไม่**มีผลกับระบบจริง

**ครั้งแรก (หลังรวมโค้ดรอบนี้):**
1. วาง `Loader.gs` ใหม่ตามหัวข้อ "อัปเดตตัวโหลด" ด้านบน (ข้อ 1–3) — จนกว่าจะทำข้อนี้ Apps Script ยังใช้ตัวโหลดเก่าที่ดึงจาก main เหมือนเดิม
2. สร้างสาขา `upload-live` จาก main: GitHub → repo leave-2570 → ปุ่มเลือกสาขา (main ▾) → พิมพ์ `upload-live` → **Create branch upload-live from main**
3. (แนะนำ) เมื่อสร้างสาขาแล้ว แก้บรรทัด `const FALLBACK_TO_MAIN_ = true;` ใน `Loader.gs` ที่วางใน Apps Script เป็น `false` → บันทึก → Deploy → New version เพื่อไม่ให้กลับไปใช้ main อีกแม้สาขาหายไป (ถ้าสาขาหาย จะใช้สำเนาที่ใช้ได้ล่าสุดแทน)

**ระหว่างที่ยังไม่ได้สร้างสาขา:** GitHub ตอบ 404 → ตัวโหลดใช้ main ไปก่อน (ทำงานเหมือนเดิมทุกอย่าง ไม่ล่ม) · ถ้าตั้ง `FALLBACK_TO_MAIN_ = false` ไว้ จะใช้สำเนาที่ใช้ได้ล่าสุดแทน

**ทุกครั้งที่ต้องการปล่อยโค้ดใหม่:** แก้ `Upload.gs` บน main ให้เรียบร้อยก่อน → GitHub → Pull requests → New pull request → base: `upload-live` ← compare: `main` → Create → Merge (หรือ Compare & pull request) → มีผลภายใน ~10 นาที
**ย้อนกลับ:** เปิด pull request จากรุ่นก่อนหน้าเข้า `upload-live` หรือ Revert การรวมล่าสุดในสาขา `upload-live`

## ความปลอดภัย (สำคัญ)
- โค้ดใน repo นี้ทำงานด้วยสิทธิ์เข้าถึง Google Drive และ Google Sheets ของเจ้าของสคริปต์ ใครที่แก้ repo นี้ได้ ก็แก้โค้ดที่ทำงานกับไฟล์ของเจ้าของได้
- **เปิดการยืนยันตัวตนสองขั้นตอน (Two-factor authentication) ในบัญชี GitHub ของเจ้าของ** ที่ GitHub → Settings → Password and authentication → Two-factor authentication เพื่อไม่ให้คนที่ได้รหัสผ่านไปเข้ามาแก้โค้ดได้
- อย่าให้สิทธิ์เขียน repo กับคนอื่น และอย่าเก็บรหัสผ่าน GitHub ไว้ในที่ที่คนอื่นเห็น

## สิ่งที่ต้องเพิ่มใน Code.gs (ระบบหลัก — ไม่อยู่ใน repo นี้)

### 1) พนักงานยกเลิกใบลาที่ยังรออนุมัติเอง
หน้าเว็บรุ่นนี้มีปุ่ม **"ยกเลิกใบลานี้"** ในรายละเอียดใบลาที่สถานะ "รออนุมัติ" แต่**จะซ่อนไว้** จนกว่า Code.gs จะบอกว่ารองรับ
(ข้อมูลที่ส่งกลับมีค่า `caps: { cancel: true }`) — ระหว่างที่ยังไม่แก้ Code.gs ทุกอย่างทำงานเหมือนเดิม ไม่มีอะไรพัง

หน้าเว็บเรียก Code.gs ด้วยคำสั่งใหม่ `cancel` และค่า `{ id: '<รหัสอ้างอิงใบลา>' }` (ผ่าน `api(k, 'cancel', {id})` หรือ POST `{k, action:'cancel', p:{id}}`)
และต้องได้ข้อมูลชุดเดียวกับคำสั่ง `init` กลับมา (เหมือนคำสั่ง `submit` / `update`)

**วิธีเพิ่ม (ไม่ต้องแก้ข้างในฟังก์ชันเดิม):**
1. เปิดโปรเจกต์ Code.gs → หาฟังก์ชันที่รับคำสั่งจากหน้าเว็บ (ชื่อ `api` — ฟังก์ชันที่ `doPost` เรียก) → **เปลี่ยนชื่อ** `function api(` เป็น `function apiCore_(`
   - ถ้า `doPost` เรียกฟังก์ชันอื่นที่ไม่ใช่ `api` ให้เปลี่ยนให้ `doPost` เรียก `api(...)` แทน (ส่ง k, action, p เหมือนเดิม)
2. วางโค้ดด้านล่างต่อท้ายไฟล์ → บันทึก → **Deploy → Manage deployments → ✏️ → Version: New version → Deploy** (URL เดิม)

```javascript
/** ตัวรับคำสั่งจากหน้าเว็บ — เพิ่มคำสั่ง cancel แล้วส่งต่อให้ apiCore_ (ฟังก์ชัน api เดิมที่เปลี่ยนชื่อ) */
function api(k, action, p) {
  if (action === 'cancel') { cancelOwnLeave_(String(k || ''), p || {}); action = 'init'; p = null; }
  const out = apiCore_(k, action, p);
  if (out && typeof out === 'object' && out.role) out.caps = Object.assign({}, out.caps, { cancel: true });
  return out;
}

/** พนักงานยกเลิกใบลาของตนเองได้เฉพาะใบที่ยัง "รออนุมัติ" — ผู้ดูแลใช้หน้าจัดการใบลาตามเดิม */
function cancelOwnLeave_(k, p) {
  const ss = SpreadsheetApp.openById('1B-o1QG77wqdAVo4LhaQIhezS9JwVI3b-V3KT8yWScyo');
  k = k.replace(/[^A-Za-z0-9]/g, '');
  if (k.length < 20) throw new Error('ลิงก์ไม่ถูกต้อง');
  const head = (row, names, fb) => { for (const n of names) { const i = row.findIndex(x => String(x).trim().indexOf(n) === 0); if (i >= 0) return i; } return fb; };
  const empId = v => { const s = String(v == null ? '' : v).trim(); return /^\d+$/.test(s) ? s.padStart(3, '0') : s; };
  // หาพนักงานจากรหัสลิงก์ (ต้องยังทำงานอยู่)
  const ev = ss.getSheetByName('พนักงาน').getDataRange().getDisplayValues();
  const cK = head(ev[0], ['รหัสลิงก์'], 8), cE = head(ev[0], ['รหัสพนักงาน'], 0), cS = head(ev[0], ['สถานะ'], 7);
  const er = ev.slice(1).find(r => String(r[cK]).trim() === k);
  if (!er) throw new Error('ไม่พบลิงก์นี้ในระบบ กรุณาติดต่อฝ่ายบุคคล');
  if (String(er[cS]).trim() && String(er[cS]).trim() !== 'ทำงาน') throw new Error('ลิงก์นี้ถูกปิดใช้งานแล้ว');
  const emp = empId(er[cE]);
  const id = String(p.id || '').trim();
  if (!id) throw new Error('ไม่พบใบลานี้');
  const lock = LockService.getScriptLock();
  try { lock.waitLock(10000); } catch (e) { throw new Error('ระบบกำลังทำงานอื่นอยู่ กรุณาลองใหม่อีกครั้ง'); }
  try {
    const sh = ss.getSheetByName('ใบลา'), v = sh.getDataRange().getDisplayValues(), h = v[0];
    const cId = head(h, ['รหัสอ้างอิง'], 14), cEmp = head(h, ['รหัสพนักงาน'], 1), cSt = head(h, ['สถานะ'], 10),
      cNo = head(h, ['เลขที่ใบลา'], 0), cEd = head(h, ['แก้ไขล่าสุด', 'แก้ไขเมื่อ', 'วันที่แก้ไข', 'เวลาแก้ไข'], 13);
    const i = v.findIndex((r, j) => j > 0 && String(r[cId]).trim() === id);
    if (i < 1) throw new Error('ไม่พบใบลานี้');
    if (empId(v[i][cEmp]) !== emp) throw new Error('ยกเลิกได้เฉพาะใบลาของตนเอง');
    if (String(v[i][cSt]).trim() !== 'รออนุมัติ') throw new Error('ยกเลิกเองได้เฉพาะใบลาที่ยังรออนุมัติ — ใบลานี้ ' + v[i][cSt] + ' แล้ว กรุณาติดต่อผู้ดูแลระบบ');
    const now = new Date();
    sh.getRange(i + 1, cSt + 1).setValue('ยกเลิก');
    sh.getRange(i + 1, cEd + 1).setValue(Utilities.formatDate(now, 'Asia/Bangkok', 'd/M/yyyy, HH:mm:ss'));
    const log = ss.getSheetByName('ประวัติการแก้ไข');
    if (log) log.appendRow([Utilities.formatDate(now, 'Asia/Bangkok', 'd/M/yyyy, HH:mm:ss'), 'พนักงาน ' + emp, v[i][cNo], 'ยกเลิกใบลาเอง (ขณะรออนุมัติ)']);
    SpreadsheetApp.flush();
  } finally { lock.releaseLock(); }
}
```
หมายเหตุ: ถ้า Code.gs เก็บข้อมูลไว้ในแคช (CacheService) ให้ล้างแคชนั้นหลัง `SpreadsheetApp.flush()` ด้วยวิธีเดียวกับที่คำสั่ง `update` ของ Code.gs ทำ
· ถ้าคอลัมน์ "แก้ไขล่าสุด" ของชีตเก็บเป็นวันที่ (ไม่ใช่ข้อความ) ให้เปลี่ยนเป็น `setValue(now)`
· ทดสอบ: เปิดลิงก์พนักงานทดสอบ → ยื่นใบลา → แตะใบลาในประวัติ → ต้องเห็นปุ่ม "ยกเลิกใบลานี้" → กด 2 ครั้ง → สถานะเป็น "ยกเลิก" และวันนั้นยื่นใหม่ได้

### 2) ลาครึ่งวันเช้า + ครึ่งวันบ่ายในวันเดียวกัน
หน้าเว็บรุ่นนี้ให้ยื่น**อีกครึ่ง**ของวันที่ลาครึ่งวันไปแล้วได้ (ลาเช้าแล้ว ยื่นบ่ายได้ และกลับกัน) โดยต้องเลือกวันนั้นวันเดียว
และ**ห้าม**ยื่นซ้อนครึ่งเดิมหรือเต็มวัน — ถ้า Code.gs ตรวจวันซ้ำแบบ "วันนี้มีใบลาแล้ว = ห้าม" อยู่ ระบบจะแจ้งข้อผิดพลาดตอนยื่น
ให้แก้การตรวจใน `submit` ของ Code.gs ให้ถือว่า **ชนกัน** เฉพาะเมื่อ: ใบเดิมหรือใบใหม่เป็นเต็มวัน หรือเป็นครึ่งเดียวกัน (เช้า+เช้า / บ่าย+บ่าย)
(นับเฉพาะใบลาที่สถานะ รออนุมัติ / อนุมัติแล้ว) และให้ปฏิเสธใบลาครึ่งวันที่มีมากกว่า 1 วัน

```javascript
/** ใบลาสองใบชนกันไหม (h = 'เต็มวัน' | 'ครึ่งวันเช้า' | 'ครึ่งวันบ่าย') */
function halfClash_(h1, h2) {
  const a = String(h1 || 'เต็มวัน').trim(), b = String(h2 || 'เต็มวัน').trim();
  return a === 'เต็มวัน' || b === 'เต็มวัน' || a === b;
}
```

### 3) ไม่อนุมัติพร้อมเหตุผล — ไม่ต้องแก้ Code.gs
ปุ่ม "ไม่อนุมัติ" ในหน้าผู้ดูแลจะถามเหตุผล (ไม่บังคับ) แล้วส่งไปกับคำสั่ง `update` เดิม โดยต่อท้ายช่อง **หมายเหตุผู้ดูแล**
เป็น `เหตุผลที่ไม่อนุมัติ: …` (พนักงานเห็นในรายละเอียดใบลา) — Code.gs เดิมรับได้อยู่แล้ว
