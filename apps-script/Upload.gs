/**
 * ระบบแนบใบรับรองแพทย์ (ลาป่วย) — บริษัท ศิวภัทรไฟฟ้า ปี 2570
 *
 * สคริปต์นี้แยกจาก Code.gs เดิม ไม่แก้ไขข้อมูลใบลาใด ๆ
 * - อ่านแท็บ "พนักงาน", "ตั้งค่า", "ใบลา" เพื่อตรวจสิทธิ์
 * - เก็บไฟล์ในโฟลเดอร์ Google Drive "ใบรับรองแพทย์ 2570" (ส่วนตัวของเจ้าของสคริปต์)
 * - บันทึกรายการในแท็บใหม่ "ใบรับรองแพทย์" และลงแท็บ "ประวัติการแก้ไข"
 *
 * วิธีติดตั้ง: ดูไฟล์ README ในโฟลเดอร์ apps-script
 */

const SHEET_ID = '1B-o1QG77wqdAVo4LhaQIhezS9JwVI3b-V3KT8yWScyo';
const FOLDER_NAME = 'ใบรับรองแพทย์ 2570';
const TAB = 'ใบรับรองแพทย์';
const HEAD = ['เวลา', 'เลขที่ใบลา', 'รหัสพนักงาน', 'ชื่อ-นามสกุล', 'ชื่อไฟล์', 'ลิงก์ไฟล์', 'รหัสอ้างอิงใบลา (ห้ามแก้)', 'รหัสไฟล์ (ห้ามแก้)'];
const MAX_BYTES = 8 * 1024 * 1024;
const MAX_FILES_PER_LEAVE = 5;
const OK_MIME = /^(image\/(jpeg|png|webp|heic|heif)|application\/pdf)$/;

function doPost(e) {
  let out;
  try {
    const req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    out = { ok: true, data: handle_(String(req.k || ''), String(req.action || ''), req.p || {}) };
  } catch (err) {
    out = { ok: false, error: (err && err.message) || String(err) };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  return ContentService.createTextOutput(JSON.stringify({ ok: true, data: 'upload service ready' }))
    .setMimeType(ContentService.MimeType.JSON);
}

/* ---------- helpers ---------- */
/* ล็อกของสคริปต์ (กันคำขอพร้อมกันเขียนทับกัน) — ถ้าถือล็อกอยู่แล้วในคำขอเดียวกัน ทำต่อได้เลย ไม่ล็อกซ้ำ */
let lockDepth_ = 0;
function withLock_(fn, ms) {
  if (lockDepth_) return fn();
  const lock = LockService.getScriptLock();
  try { lock.waitLock(ms || 10000); } catch (e) { throw new Error('ระบบกำลังทำงานอื่นอยู่ กรุณาลองใหม่อีกครั้ง'); }
  lockDepth_++;
  try { return fn(); } finally { lockDepth_--; lock.releaseLock(); }
}
/* แบบไม่รอนาน: ถ้าไม่ได้ล็อกภายในเวลาที่กำหนด ข้ามไป (คืน undefined) */
function tryWithLock_(fn, ms) {
  if (lockDepth_) return fn();
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(ms || 5000)) return undefined;
  lockDepth_++;
  try { return fn(); } finally { lockDepth_--; lock.releaseLock(); }
}

const empId_ = v => {
  const s = String(v == null ? '' : v).trim();
  return /^\d+$/.test(s) ? s.padStart(3, '0') : s;
};

function who_(ss, k) {
  k = k.replace(/[^A-Za-z0-9]/g, '');
  if (k.length < 20) throw new Error('ลิงก์ไม่ถูกต้อง');
  const set = ss.getSheetByName('ตั้งค่า').getDataRange().getDisplayValues();
  for (const r of set) if (String(r[0]).indexOf('รหัสผู้ดูแลระบบ') === 0 && String(r[1]).trim() === k) return { role: 'admin' };
  const emp = ss.getSheetByName('พนักงาน').getDataRange().getDisplayValues();
  const h = emp[0], ci = h.findIndex(x => String(x).indexOf('รหัสลิงก์') === 0);
  for (let i = 1; i < emp.length; i++) {
    if (String(emp[i][ci]).trim() === k) {
      if (String(emp[i][7]).trim() && String(emp[i][7]).trim() !== 'ทำงาน') throw new Error('ลิงก์นี้ถูกปิดใช้งานแล้ว');
      return { role: 'employee', emp: empId_(emp[i][0]), name: String(emp[i][1]).trim() };
    }
  }
  throw new Error('ไม่พบลิงก์นี้ในระบบ กรุณาติดต่อฝ่ายบุคคล');
}

function tab_(ss) {
  let sh = ss.getSheetByName(TAB);
  if (!sh) {
    sh = ss.insertSheet(TAB);
    sh.getRange(1, 1, 1, HEAD.length).setValues([HEAD]).setFontWeight('bold');
    sh.setFrozenRows(1);
    sh.getRange('B:C').setNumberFormat('@');
  }
  return sh;
}

function rows_(ss) {
  const v = tab_(ss).getDataRange().getDisplayValues().slice(1);
  return v.filter(r => r[6]).map(r => ({ at: r[0], no: r[1], emp: empId_(r[2]), name: r[3], file: r[4], url: r[5], leave: r[6], fid: r[7] }));
}

function leave_(ss, id) {
  const v = ss.getSheetByName('ใบลา').getDataRange().getDisplayValues();
  const h = v[0], c = n => h.findIndex(x => String(x).indexOf(n) === 0);
  const cId = c('รหัสอ้างอิง'), cNo = c('เลขที่ใบลา'), cEmp = c('รหัสพนักงาน'), cName = c('ชื่อ-นามสกุล'), cType = c('ประเภทการลา'), cSt = c('สถานะ');
  for (let i = 1; i < v.length; i++) if (String(v[i][cId]).trim() === id)
    return { id, no: v[i][cNo], emp: empId_(v[i][cEmp]), name: v[i][cName], type: v[i][cType], status: v[i][cSt] };
  return null;
}

function folder_() {
  const it = DriveApp.getFoldersByName(FOLDER_NAME);
  return it.hasNext() ? it.next() : DriveApp.createFolder(FOLDER_NAME);
}

/* ---------- actions ---------- */
function handle_(k, action, p) {
  const ss = SpreadsheetApp.openById(SHEET_ID);
  if (action === 'init') return fastInit_(ss, k);
  if (action === 'vapid') return { key: vapid_().pub };
  if (action === 'notify') { checkNew_(ss); return { ok: true }; }
  const me = who_(ss, k);
  if (action === 'list') return list_(ss, me);
  if (action === 'attach') return attach_(ss, me, p);
  if (action === 'remove') return remove_(ss, me, p);
  if (action === 'subscribe') return subscribe_(me, p);
  if (action === 'unsubscribe') {
    if (me.role !== 'admin') throw new Error('เฉพาะผู้ดูแลระบบ');
    withLock_(() => saveSubs_(subs_().filter(x => x.endpoint !== String(p.endpoint || ''))));
    return { ok: true };
  }
  if (action === 'inbox') { if (me.role !== 'admin') throw new Error('เฉพาะผู้ดูแลระบบ'); return JSON.parse(PropertiesService.getScriptProperties().getProperty('push_events') || '[]'); }
  if (action === 'testpush') { if (me.role !== 'admin') throw new Error('เฉพาะผู้ดูแลระบบ'); event_('🔔 ทดสอบการแจ้งเตือน ระบบลางานพร้อมใช้งาน'); return { ok: true, devices: subs_().length }; }
  throw new Error('คำสั่งไม่ถูกต้อง');
}

function attach_(ss, me, p) {
  const id = String(p.id || '').trim();
  const lv = id && leave_(ss, id);
  if (!lv) throw new Error('ไม่พบใบลานี้');
  if (me.role !== 'admin' && lv.emp !== me.emp) throw new Error('แนบเอกสารได้เฉพาะใบลาของตนเอง');
  if (String(lv.type).trim() !== 'ลาป่วย') throw new Error('แนบใบรับรองแพทย์ได้เฉพาะใบลาป่วย');
  if (/ยกเลิก|ไม่อนุมัติ/.test(lv.status)) throw new Error('ใบลานี้ถูกยกเลิกหรือไม่อนุมัติแล้ว');
  const mime = String(p.mime || '').toLowerCase();
  if (!OK_MIME.test(mime)) throw new Error('รองรับเฉพาะไฟล์รูปภาพ (JPG, PNG) หรือ PDF');
  const bytes = Utilities.base64Decode(String(p.data || ''));
  if (!bytes.length) throw new Error('ไฟล์ว่างเปล่า');
  if (bytes.length > MAX_BYTES) throw new Error('ไฟล์ใหญ่เกิน 8 MB');

  withLock_(() => {
    if (rows_(ss).filter(r => r.leave === id).length >= MAX_FILES_PER_LEAVE)
      throw new Error('แนบได้ไม่เกิน ' + MAX_FILES_PER_LEAVE + ' ไฟล์ต่อใบลา');
    const ext = mime === 'application/pdf' ? '.pdf' : '.' + mime.split('/')[1].replace('jpeg', 'jpg');
    const now = new Date();
    const stamp = Utilities.formatDate(now, 'Asia/Bangkok', 'yyyyMMdd-HHmmss');
    const fname = String(lv.no).replace(/\//g, '-') + '_' + lv.emp + '_ใบรับรองแพทย์_' + stamp + ext;
    const f = folder_().createFile(Utilities.newBlob(bytes, mime, fname));
    f.setDescription('ใบรับรองแพทย์ ใบลาเลขที่ ' + lv.no + ' · ' + lv.name + ' · ต้นฉบับ: ' + String(p.name || '').slice(0, 120));
    const at = Utilities.formatDate(now, 'Asia/Bangkok', 'yyyy-MM-dd HH:mm');
    tab_(ss).appendRow([at, lv.no, lv.emp, lv.name, fname, f.getUrl(), id, f.getId()]);
    try { if (PropertiesService.getScriptProperties().getProperty('push_subs')) event_('📎 แนบใบรับรองแพทย์ ' + lv.no + ' · ' + lv.name); } catch (e) {}
    const log = ss.getSheetByName('ประวัติการแก้ไข');
    if (log) log.appendRow([Utilities.formatDate(now, 'Asia/Bangkok', 'd/M/yyyy, HH:mm:ss'),
      me.role === 'admin' ? 'ผู้ดูแลระบบ' : 'พนักงาน ' + me.emp, lv.no, 'แนบใบรับรองแพทย์ ' + fname]);
    SpreadsheetApp.flush();
  }, 20000);
  return list_(ss, me);
}

/* ---------- โหลดข้อมูลเริ่มต้นแบบเร็ว (อ่านอย่างเดียว) ----------
 * หน้าเว็บแสดงข้อมูลนี้ก่อน แล้วแทนที่ด้วยข้อมูลจาก Code.gs เดิมเสมอ
 * การยื่นลา/อนุมัติ/แก้ไข ยังทำผ่าน Code.gs เท่านั้น */
const TYPE_KEY_ = { 'ลาป่วย': 'sick', 'ลากิจธุระอันจำเป็น': 'personal', 'ลาพักผ่อนประจำปี': 'annual', 'ลาคลอดบุตร': 'maternity',
  'ลาดูแลบุตรแรกเกิด (บุตรเจ็บป่วย/พิการ)': 'childcare', 'ลาช่วยภริยาดูแลบุตรแรกเกิด': 'paternity', 'ลาเพื่อทำหมัน': 'sterile',
  'ลารับราชการทหาร': 'military', 'ลาฝึกอบรม/พัฒนาความรู้': 'training' };
const HALF_KEY_ = { 'เต็มวัน': 'full', 'ครึ่งวันเช้า': 'am', 'ครึ่งวันบ่าย': 'pm' };
const ST_KEY_ = { 'รออนุมัติ': 'pending', 'อนุมัติแล้ว': 'approved', 'ไม่อนุมัติ': 'rejected', 'ยกเลิก': 'cancelled' };
const ce_ = v => { const m = String(v).trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/); if (!m) return String(v).trim();
  const y = +m[1] > 2400 ? +m[1] - 543 : +m[1]; return y + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2); };
const iso_ = v => v instanceof Date && !isNaN(v) ? v.toISOString() : String(v || '');
const num_ = v => v === '' || v == null || isNaN(v) ? null : Number(v);

function fastInit_(ss, k) {
  k = k.replace(/[^A-Za-z0-9]/g, '');
  const cache = CacheService.getScriptCache();
  let base = cache.get('fast_base');
  if (base) base = JSON.parse(base);
  else {
    const set = ss.getSheetByName('ตั้งค่า').getDataRange().getDisplayValues();
    const val = n => (set.find(r => String(r[0]).indexOf(n) === 0) || [])[1] || '';
    const emp = ss.getSheetByName('พนักงาน').getDataRange().getDisplayValues();
    const hol = ss.getSheetByName('วันหยุด').getDataRange().getDisplayValues().slice(1).filter(r => r[0]);
    base = {
      company: val('ชื่อบริษัท') || 'บริษัท ศิวภัทรไฟฟ้า', admin: String(val('รหัสผู้ดูแลระบบ')).trim(),
      holidays: hol.map(r => ({ d: ce_(r[0]), n: String(r[1]).trim() })),
      emps: emp.slice(1).filter(r => String(r[0]).trim()).map(r => ({ emp: empId_(r[0]), name: String(r[1]).trim(), dept: String(r[2]).trim(),
        pos: String(r[3]).trim(), start: ce_(r[4]), tel: String(r[5]).trim(), annual: num_(r[6]), active: !String(r[7]).trim() || String(r[7]).trim() === 'ทำงาน',
        k: String(r[8]).trim() }))
    };
    cache.put('fast_base', JSON.stringify(base), 60);
  }
  let me = null, role = '';
  if (k.length >= 20 && k === base.admin) role = 'admin';
  else { me = base.emps.find(e => e.k && e.k === k && e.active); if (me) role = 'employee'; }
  if (!role) throw new Error('ลิงก์นี้ไม่ถูกต้องหรือถูกยกเลิกแล้ว กรุณาติดต่อฝ่ายบุคคล');
  const lv = ss.getSheetByName('ใบลา').getDataRange().getValues();
  const deptOf = {}; base.emps.forEach(e => { deptOf[e.emp] = e.dept; });
  let items = lv.slice(1).filter(r => r[14]).map(r => ({
    no: String(r[0]), emp: empId_(r[1]), name: String(r[2]), dept: String(r[3] || deptOf[empId_(r[1])] || ''),
    type: TYPE_KEY_[String(r[4]).trim()] || 'personal', typeName: String(r[4]).trim(),
    dates: String(r[5] instanceof Date ? Utilities.formatDate(r[5], 'Asia/Bangkok', 'yyyy-MM-dd') : r[5]).split(/[\s,]+/).filter(Boolean).map(ce_),
    half: HALF_KEY_[String(r[6]).trim()] || 'full', days: Number(r[7]) || 0, reason: String(r[8]), contact: String(r[9]),
    status: ST_KEY_[String(r[10]).trim()] || 'pending', createdAt: iso_(r[11]), note: String(r[12]), editedAt: iso_(r[13]), id: String(r[14])
  }));
  const out = { company: base.company, holidays: base.holidays, role: role };
  if (role === 'admin') {
    out.items = items;
    out.emps = base.emps.map(e => ({ emp: e.emp, name: e.name, dept: e.dept, pos: e.pos, start: e.start, annual: e.annual, active: e.active }));
  } else {
    out.me = { emp: me.emp, name: me.name, dept: me.dept, pos: me.pos, start: me.start, tel: me.tel, annual: me.annual };
    out.items = items.filter(i => i.emp === me.emp);
  }
  try { checkNew_(ss, lv.slice(1)); } catch (e) {}
  out.att = list_(ss, role === 'admin' ? { role: 'admin' } : { role: 'employee', emp: me.emp });
  return out;
}

/** ผู้ดูแลเท่านั้น: ย้ายไฟล์ไปถังขยะ (กู้คืนได้ 30 วัน) และลบรายการออกจากแท็บ */
function remove_(ss, me, p) {
  if (me.role !== 'admin') throw new Error('ลบไฟล์ได้เฉพาะผู้ดูแลระบบ');
  const fid = String(p.fid || '').trim();
  if (!fid) throw new Error('ไม่ได้ระบุไฟล์');
  withLock_(() => {
    let f = null;
    try { f = DriveApp.getFileById(fid); } catch (e) { f = null; }
    if (f) {
      const folder = folder_().getId(), ps = f.getParents();
      let inside = false;
      while (ps.hasNext()) if (ps.next().getId() === folder) inside = true;
      if (!inside) throw new Error('ไฟล์นี้ไม่ได้อยู่ในโฟลเดอร์ใบรับรองแพทย์');
      f.setTrashed(true);
    }
    const sh = tab_(ss), v = sh.getDataRange().getDisplayValues();
    let no = '';
    for (let i = v.length - 1; i >= 1; i--) if (v[i][7] === fid) { no = v[i][1]; sh.deleteRow(i + 1); }
    const log = ss.getSheetByName('ประวัติการแก้ไข');
    if (log && (f || no)) log.appendRow([Utilities.formatDate(new Date(), 'Asia/Bangkok', 'd/M/yyyy, HH:mm:ss'), 'ผู้ดูแลระบบ', no, 'ลบใบรับรองแพทย์ ' + (f ? f.getName() : fid)]);
    SpreadsheetApp.flush();
  }, 20000);
  return list_(ss, me);
}

function list_(ss, me) {
  const all = rows_(ss);
  return me.role === 'admin' ? all : all.filter(r => r.emp === me.emp).map(r => ({ at: r.at, no: r.no, file: r.file, leave: r.leave }));
}

/** กด Run ฟังก์ชันนี้ครั้งแรกเพื่ออนุญาตสิทธิ์และสร้างแท็บ/โฟลเดอร์ */
function setup() {
  const ss = SpreadsheetApp.openById(SHEET_ID);
  tab_(ss);
  folder_();
  Logger.log('พร้อมใช้งาน: สร้างแท็บ "' + TAB + '" และโฟลเดอร์ "' + FOLDER_NAME + '" แล้ว');
}

/* ======================= แจ้งเตือนบนมือถือผู้ดูแล (Web Push) =======================
 * ส่งแบบไม่มีเนื้อหา (empty push) แล้วแอปบนมือถือดึงรายละเอียดเอง จึงไม่ต้องเข้ารหัสข้อความ
 * กุญแจ VAPID สร้างครั้งแรกแล้วเก็บใน Script Properties (ไม่อยู่บน GitHub) */
const EC_ = (() => {
  const B = s => BigInt('0x' + s);
  const P = B('FFFFFFFF00000001000000000000000000000000FFFFFFFFFFFFFFFFFFFFFFFF');
  const N = B('FFFFFFFF00000000FFFFFFFFFFFFFFFFBCE6FAADA7179E84F3B9CAC2FC632551');
  const G = [B('6B17D1F2E12C4247F8BCE6E563A440F277037D812DEB33A0F4A13945D898C296'), B('4FE342E2FE1A7F9B8EE7EB4A7C0F9E162BCE33576B315ECECBB6406837BF51F5'), BigInt(1)];
  const Z = BigInt(0), ONE = BigInt(1), TWO = BigInt(2), THREE = BigInt(3), FOUR = BigInt(4), EIGHT = BigInt(8);
  const mod = (a, m) => { const r = a % m; return r < Z ? r + m : r; };
  const pow = (b, e, m) => { let r = ONE; b = mod(b, m); while (e > Z) { if (e & ONE) r = r * b % m; b = b * b % m; e >>= ONE; } return r; };
  const inv = (a, m) => pow(a, m - TWO, m);
  const dbl = ([X, Y, Zc]) => {
    if (Y === Z || Zc === Z) return [Z, ONE, Z];
    const YY = Y * Y % P, S = FOUR * X * YY % P, ZZ = Zc * Zc % P;
    const M = THREE * mod(X - ZZ, P) * (X + ZZ) % P;
    const X3 = mod(M * M - TWO * S, P), Y3 = mod(M * (S - X3) - EIGHT * YY * YY, P), Z3 = TWO * Y * Zc % P;
    return [X3, Y3, Z3];
  };
  const add = (p1, p2) => {
    if (p1[2] === Z) return p2; if (p2[2] === Z) return p1;
    const Z1Z1 = p1[2] * p1[2] % P, Z2Z2 = p2[2] * p2[2] % P;
    const U1 = p1[0] * Z2Z2 % P, U2 = p2[0] * Z1Z1 % P;
    const S1 = p1[1] * p2[2] % P * Z2Z2 % P, S2 = p2[1] * p1[2] % P * Z1Z1 % P;
    if (U1 === U2) return S1 === S2 ? dbl(p1) : [Z, ONE, Z];
    const H = mod(U2 - U1, P), R = mod(S2 - S1, P), HH = H * H % P, HHH = H * HH % P, V = U1 * HH % P;
    const X3 = mod(R * R - HHH - TWO * V, P), Y3 = mod(R * (V - X3) - S1 * HHH, P), Z3 = H * p1[2] % P * p2[2] % P;
    return [X3, Y3, Z3];
  };
  const mul = (k, pt) => { let r = [Z, ONE, Z]; for (let i = 255; i >= 0; i--) { r = dbl(r); if ((k >> BigInt(i)) & ONE) r = add(r, pt); } return r; };
  const affine = pt => { const zi = inv(pt[2], P), zi2 = zi * zi % P; return [pt[0] * zi2 % P, pt[1] * zi2 % P * zi % P]; };
  const toBytes = (v, len) => { const out = []; for (let i = 0; i < len; i++) { out.unshift(Number(v & BigInt(255))); v >>= BigInt(8); } return out; };
  const fromBytes = bs => bs.reduce((a, b) => (a << BigInt(8)) + BigInt(b & 255), Z);
  return { N, G, mod, inv, mul, affine, toBytes, fromBytes };
})();

const b64u_ = bytes => Utilities.base64EncodeWebSafe(bytes).replace(/=+$/, '');
const sha256_ = bytes => Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, bytes).map(b => b & 255);
const utf8_ = s => Utilities.newBlob(s).getBytes().map(b => b & 255);
const rand32_ = () => sha256_(utf8_(Utilities.getUuid() + Utilities.getUuid() + Date.now()));

function vapid_() {
  const props = PropertiesService.getScriptProperties();
  const have = props.getProperty('vapid');
  if (have) return JSON.parse(have);
  return withLock_(() => {
    const again = props.getProperty('vapid'); // อ่านซ้ำในล็อก — คำขออื่นอาจสร้างไว้แล้ว ห้ามสร้างทับ
    if (again) return JSON.parse(again);
    let d; do { d = EC_.mod(EC_.fromBytes(rand32_()), EC_.N); } while (d === BigInt(0));
    const Q = EC_.affine(EC_.mul(d, EC_.G));
    const v = { d: d.toString(16), pub: b64u_([4].concat(EC_.toBytes(Q[0], 32), EC_.toBytes(Q[1], 32))) };
    props.setProperty('vapid', JSON.stringify(v));
    return v;
  });
}

function es256_(input, dHex) {
  const d = BigInt('0x' + dHex), N = EC_.N;
  const e = EC_.mod(EC_.fromBytes(sha256_(utf8_(input))), N);
  for (;;) {
    const k = EC_.mod(EC_.fromBytes(sha256_(rand32_().concat(EC_.toBytes(d, 32), EC_.toBytes(e, 32)))), N);
    if (k === BigInt(0)) continue;
    const r = EC_.mod(EC_.affine(EC_.mul(k, EC_.G))[0], N);
    if (r === BigInt(0)) continue;
    const s = EC_.mod(EC_.inv(k, N) * (e + r * d), N);
    if (s === BigInt(0)) continue;
    return b64u_(EC_.toBytes(r, 32).concat(EC_.toBytes(s, 32)));
  }
}

function subs_() { return JSON.parse(PropertiesService.getScriptProperties().getProperty('push_subs') || '[]'); }
function saveSubs_(a) { PropertiesService.getScriptProperties().setProperty('push_subs', JSON.stringify(a)); }

function pushAll_() {
  const subs = subs_();
  if (!subs.length) return 0;
  const v = vapid_(), dead = {};
  let sent = 0;
  const reqs = subs.map(s => {
    const aud = s.endpoint.match(/^https:\/\/[^/]+/)[0];
    const head = b64u_(utf8_(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
    const body = b64u_(utf8_(JSON.stringify({ aud: aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: 'https://spyclul3.github.io/leave-2570/' })));
    const jwt = head + '.' + body + '.' + es256_(head + '.' + body, v.d);
    return { url: s.endpoint, method: 'post', muteHttpExceptions: true, payload: '',
      headers: { TTL: '86400', Urgency: 'high', Authorization: 'vapid t=' + jwt + ', k=' + v.pub } };
  });
  const res = UrlFetchApp.fetchAll(reqs);
  res.forEach((r, i) => { const c = r.getResponseCode(); if (c === 404 || c === 410) dead[subs[i].endpoint] = 1; else if (c >= 200 && c < 300) sent++; });
  if (Object.keys(dead).length) withLock_(() => saveSubs_(subs_().filter(x => !dead[x.endpoint])));
  return sent;
}

/* เก็บเหตุการณ์ล่าสุดให้แอปบนมือถือดึงไปแสดง และส่งแจ้งเตือน */
function event_(text) {
  const props = PropertiesService.getScriptProperties();
  withLock_(() => {
    const ev = JSON.parse(props.getProperty('push_events') || '[]');
    ev.unshift({ at: Date.now(), text: text });
    props.setProperty('push_events', JSON.stringify(ev.slice(0, 10)));
  });
  try { pushAll_(); } catch (e) { /* ไม่ให้การแจ้งเตือนทำให้งานหลักล้ม */ }
}

/* ตรวจใบลาใหม่ที่ยังไม่ได้แจ้ง (เรียกหลังพนักงานยื่นลา และทุกครั้งที่มีคนเปิดระบบ) */
function checkNew_(ss, rows) {
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('push_subs')) return;
  tryWithLock_(() => {
    const last = Number(props.getProperty('push_last') || 0); // อ่านในล็อก
    if (!rows) rows = ss.getSheetByName('ใบลา').getDataRange().getValues().slice(1);
    let max = last;
    const fresh = rows.filter(r => r[14] && r[11] instanceof Date && r[11].getTime() > last);
    fresh.forEach(r => { max = Math.max(max, r[11].getTime()); });
    if (!last) { props.setProperty('push_last', String(max || Date.now())); return; }
    if (!fresh.length) return;
    props.setProperty('push_last', String(max));
    fresh.forEach(r => event_('📝 ใบลาใหม่ ' + r[0] + ' · ' + String(r[2]).trim() + ' · ' + String(r[4]).trim() + ' ' + r[7] + ' วัน'));
  }, 5000);
}

function subscribe_(me, p) {
  if (me.role !== 'admin') throw new Error('เปิดการแจ้งเตือนได้เฉพาะผู้ดูแลระบบ');
  const s = p && p.sub;
  if (!s || !/^https:\/\//.test(String(s.endpoint || ''))) throw new Error('ข้อมูลการแจ้งเตือนไม่ถูกต้อง');
  const n = withLock_(() => {
    const all = subs_().filter(x => x.endpoint !== s.endpoint); // อ่านรายการล่าสุดในล็อก
    all.push({ endpoint: String(s.endpoint), at: Date.now() });
    const keep = all.slice(-10);
    saveSubs_(keep);
    const props = PropertiesService.getScriptProperties();
    if (!props.getProperty('push_last')) props.setProperty('push_last', String(Date.now()));
    return keep.length;
  });
  return { ok: true, devices: n };
}
