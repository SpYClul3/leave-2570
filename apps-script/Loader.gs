/**
 * ตัวโหลดระบบแนบใบรับรองแพทย์ — วางไฟล์นี้ใน Apps Script ครั้งเดียว
 * โค้ดจริงอยู่บน GitHub (apps-script/Upload.gs) ในสาขาปล่อยใช้งาน 'upload-live' (ไม่ใช่ main)
 * แก้บน main ได้ตามสบาย ยังไม่มีผล — จะใช้งานจริงเมื่อนำไปไว้ในสาขา upload-live แล้ว (มีผลภายใน ~10 นาที)
 * ไม่ต้องกด Deploy ใหม่อีก (ดูขั้นตอนใน apps-script/README.md)
 *
 * ถ้ายังไม่ได้สร้างสาขา upload-live (GitHub ตอบ 404) จะใช้ main ไปก่อนเหมือนเดิม จนกว่าจะสร้าง
 * เมื่อสร้างสาขาแล้ว แนะนำให้แก้ FALLBACK_TO_MAIN_ เป็น false เพื่อล็อกให้ใช้เฉพาะสาขาปล่อยใช้งาน
 *
 * กันระบบล่ม: โค้ดที่โหลดมาต้องคอมไพล์ผ่านและมีฟังก์ชันหลักครบก่อนจึงจะใช้
 * ถ้าโหลดจาก GitHub ไม่ได้ หรือโค้ดใหม่เสีย จะใช้ "สำเนาที่ใช้ได้ล่าสุด" ที่เก็บไว้ใน Script Properties แทน
 */
const REPO_ = 'spyclul3/leave-2570';
const RELEASE_BRANCH_ = 'upload-live';  // สาขาที่ใช้งานจริง — push เข้า main จะไม่มีผลกับระบบ
const FALLBACK_TO_MAIN_ = true;         // true = ถ้ายังไม่มีสาขา upload-live (404) ใช้ main ไปก่อน · false = ไม่ใช้ main เลย (ใช้สำเนาที่ใช้ได้ล่าสุดแทน)
const codeUrl_ = branch => 'https://raw.githubusercontent.com/' + REPO_ + '/' + branch + '/apps-script/Upload.gs';
const MARKERS_ = ['function doPost', 'function doGet', 'function handle_', 'function setup'];
const GOOD_ = 'upload_good';        // Script Properties: upload_good_meta + upload_good_<ช่อง a/b>_<ลำดับ>
const CHUNK_BYTES_ = 8000;          // Script Properties เก็บได้ ~9KB ต่อค่า จึงแบ่งเป็นชิ้น

/** ตรวจโค้ด: มีฟังก์ชันหลักครบ + คอมไพล์และรันส่วนบนสุดได้ — คืนข้อความปัญหา หรือ '' ถ้าใช้ได้ */
function check_(src) {
  if (!src || typeof src !== 'string') return 'โค้ดว่าง';
  for (const m of MARKERS_) if (src.indexOf(m) < 0) return 'ไม่พบ ' + m;
  try {
    const t = new Function(src + '\nreturn [typeof doPost, typeof doGet, typeof handle_, typeof setup].join();')();
    if (t !== 'function,function,function,function') return 'ฟังก์ชันหลักไม่ครบ';
  } catch (err) {
    return 'คอมไพล์ไม่ผ่าน: ' + ((err && err.message) || err);
  }
  return '';
}

function hash_(s) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8)
    .map(b => ('0' + (b & 255).toString(16)).slice(-2)).join('');
}

/** แบ่งข้อความเป็นชิ้น ชิ้นละไม่เกิน CHUNK_BYTES_ ไบต์ (UTF-8 — อักษรไทยใช้ 3 ไบต์) */
function chunks_(s) {
  const out = [];
  let cur = '', bytes = 0;
  for (let i = 0; i < s.length; i++) {
    let ch = s[i];
    const c = s.charCodeAt(i);
    if (c >= 0xD800 && c <= 0xDBFF && i + 1 < s.length) ch += s[++i]; // ตัวอักษรคู่ (เช่น อีโมจิ) ห้ามแยก
    const b = ch.length === 2 ? 4 : c < 0x80 ? 1 : c < 0x800 ? 2 : 3;
    if (bytes + b > CHUNK_BYTES_) { out.push(cur); cur = ''; bytes = 0; }
    cur += ch; bytes += b;
  }
  if (cur || !out.length) out.push(cur);
  return out;
}

/** อ่านสำเนาที่ใช้ได้ล่าสุด (ตรวจ hash ด้วย) — ไม่มีหรือเสีย คืน null */
function lastGood_() {
  try {
    const props = PropertiesService.getScriptProperties();
    const meta = JSON.parse(props.getProperty(GOOD_ + '_meta') || 'null');
    if (!meta || !meta.slot || !(meta.n > 0)) return null;
    let src = '';
    for (let i = 0; i < meta.n; i++) {
      const part = props.getProperty(GOOD_ + '_' + meta.slot + '_' + i);
      if (part == null) return null;
      src += part;
    }
    return hash_(src) === meta.hash ? src : null;
  } catch (err) {
    return null;
  }
}

/** เก็บเป็นสำเนาที่ใช้ได้ล่าสุด (เรียกเฉพาะโค้ดที่ผ่าน check_ แล้ว) — เขียนลงอีกช่องก่อน แล้วค่อยสลับ meta */
function saveGood_(src) {
  const props = PropertiesService.getScriptProperties();
  const h = hash_(src);
  let meta = null;
  try { meta = JSON.parse(props.getProperty(GOOD_ + '_meta') || 'null'); } catch (err) { meta = null; }
  if (meta && meta.hash === h) return false; // เหมือนเดิม ไม่ต้องเขียน
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(3000)) return false;      // มีคำขออื่นกำลังเขียน ครั้งหน้าค่อยเก็บ
  try {
    const slot = meta && meta.slot === 'a' ? 'b' : 'a';
    const parts = chunks_(src), batch = {}, pre = GOOD_ + '_' + slot + '_';
    parts.forEach((p, i) => { batch[pre + i] = p; });
    props.getKeys().forEach(k => { if (k.indexOf(pre) === 0 && !(k in batch)) props.deleteProperty(k); });
    props.setProperties(batch);
    props.setProperty(GOOD_ + '_meta', JSON.stringify({ slot: slot, n: parts.length, hash: h, at: new Date().toISOString() }));
    return true;
  } finally {
    lock.releaseLock();
  }
}

function load_() {
  const cache = CacheService.getScriptCache();
  let src = cache.get('upload_src');
  if (src) return src; // ที่อยู่ในแคชผ่านการตรวจมาแล้ว
  let why = '';
  try {
    let r = UrlFetchApp.fetch(codeUrl_(RELEASE_BRANCH_), { muteHttpExceptions: true });
    if (r.getResponseCode() === 404 && FALLBACK_TO_MAIN_) {
      console.warn('ยังไม่มีสาขา ' + RELEASE_BRANCH_ + ' บน GitHub — ใช้ main ไปก่อน');
      r = UrlFetchApp.fetch(codeUrl_('main'), { muteHttpExceptions: true });
    }
    if (r.getResponseCode() !== 200) why = 'GitHub ตอบ ' + r.getResponseCode();
    else {
      const fresh = r.getContentText();
      why = check_(fresh);
      if (!why) {
        src = fresh;
        try { saveGood_(fresh); } catch (err) { console.warn('เก็บสำเนาโค้ดไม่ได้: ' + ((err && err.message) || err)); }
      }
    }
  } catch (err) {
    why = 'โหลดจาก GitHub ไม่ได้: ' + ((err && err.message) || err);
  }
  if (!src) {
    src = lastGood_();
    if (!src) throw new Error('โหลดโค้ดจาก GitHub ไม่ได้ และยังไม่มีสำเนาที่ใช้ได้ (' + why + ')');
    console.warn('ใช้สำเนาโค้ดที่ใช้ได้ล่าสุดแทน เพราะ: ' + why);
  }
  try { cache.put('upload_src', src, 300); } catch (err) {}
  return src;
}

function run_(fn, e) {
  return new Function('e', load_() + '\nreturn ' + fn + '(e);')(e);
}

function fail_(err) {
  return ContentService.createTextOutput(JSON.stringify({ ok: false, error: (err && err.message) || String(err) }))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  try { return run_('doPost', e); } catch (err) { return fail_(err); }
}

function doGet(e) {
  try { return run_('doGet', e); } catch (err) { return fail_(err); }
}

/** กด Run ครั้งเดียวเพื่ออนุญาตสิทธิ์ (Sheets, Drive, ดึงโค้ดจาก GitHub) */
function setup() {
  SpreadsheetApp.openById('1B-o1QG77wqdAVo4LhaQIhezS9JwVI3b-V3KT8yWScyo').getName();
  DriveApp.getFoldersByName('ใบรับรองแพทย์ 2570').hasNext();
  LockService.getScriptLock();
  CacheService.getScriptCache().remove('upload_src');
  run_('setup');
  let src = RELEASE_BRANCH_;
  try { if (UrlFetchApp.fetch(codeUrl_(RELEASE_BRANCH_), { muteHttpExceptions: true }).getResponseCode() === 404) src = FALLBACK_TO_MAIN_ ? 'main (ยังไม่มีสาขา ' + RELEASE_BRANCH_ + ')' : 'สำเนาที่ใช้ได้ล่าสุด (ยังไม่มีสาขา ' + RELEASE_BRANCH_ + ')'; } catch (err) {}
  Logger.log('พร้อมใช้งาน: โหลดโค้ดจาก ' + src + ' สำเร็จ' + (lastGood_() ? ' · เก็บสำเนาที่ใช้ได้ล่าสุดไว้แล้ว' : ''));
}
