/**
 * ตัวโหลดระบบแนบใบรับรองแพทย์ — วางไฟล์นี้ใน Apps Script ครั้งเดียว
 * โค้ดจริงอยู่บน GitHub (apps-script/Upload.gs) แก้บน GitHub แล้วมีผลเองภายใน ~10 นาที
 * ไม่ต้องกด Deploy ใหม่อีก
 */
const CODE_URL = 'https://raw.githubusercontent.com/spyclul3/leave-2570/main/apps-script/Upload.gs';

function load_() {
  const cache = CacheService.getScriptCache();
  let src = cache.get('upload_src');
  if (!src) {
    const r = UrlFetchApp.fetch(CODE_URL, { muteHttpExceptions: true });
    if (r.getResponseCode() !== 200) throw new Error('โหลดโค้ดจาก GitHub ไม่ได้ (' + r.getResponseCode() + ')');
    src = r.getContentText();
    cache.put('upload_src', src, 300);
  }
  return src;
}

function run_(fn, e) {
  return new Function('e', load_() + '\nreturn ' + fn + '(e);')(e);
}

function doPost(e) {
  try { return run_('doPost', e); }
  catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ ok: false, error: (err && err.message) || String(err) }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

function doGet(e) { return run_('doGet', e); }

/** กด Run ครั้งเดียวเพื่ออนุญาตสิทธิ์ (Sheets, Drive, ดึงโค้ดจาก GitHub) */
function setup() {
  SpreadsheetApp.openById('1B-o1QG77wqdAVo4LhaQIhezS9JwVI3b-V3KT8yWScyo').getName();
  DriveApp.getFoldersByName('ใบรับรองแพทย์ 2570').hasNext();
  LockService.getScriptLock();
  CacheService.getScriptCache().remove('upload_src');
  run_('setup');
  Logger.log('พร้อมใช้งาน: โหลดโค้ดจาก GitHub สำเร็จ');
}
