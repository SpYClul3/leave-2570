#!/usr/bin/env node
/* ทดสอบแอปลา 2570 โดยไม่ต้องติดตั้งอะไรเพิ่ม: node tests/test.js
 * - ส่วนคำนวณใน index.html (ระหว่าง @logic-start ... @logic-end)
 * - เปิดหน้าแอปทั้งหน้าด้วย DOM จำลองแบบง่าย (ตรวจว่าโหลด/แสดงผล/ออฟไลน์/ปุ่มย้อนกลับ ไม่พัง)
 * - sw.js (แคชหน้าแอปสำหรับออฟไลน์ + ชื่อแคชใหม่)
 * - apps-script/Loader.gs (โหลดจากสาขา upload-live, 404 → main, สำเนาสำรอง)
 * - โค้ด Code.gs ใน apps-script/README.md (ยกเลิกใบลาเอง) กับชีตจำลอง */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), crypto = require('crypto');
const ROOT = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
let pass = 0, fail = 0;
const tests = [];
const test = (name, fn) => tests.push([name, fn]);
function eq(a, b, msg) { const A = JSON.stringify(a), B = JSON.stringify(b); if (A !== B) throw new Error((msg || '') + ' ต้องได้ ' + B + ' แต่ได้ ' + A); }
function ok(v, msg) { if (!v) throw new Error(msg || 'ต้องเป็นจริง'); }

/* ---------- ส่วนคำนวณ ---------- */
const html = read('index.html');
const mainScript = html.match(/<script>([\s\S]*?)<\/script>/)[1];
const logic = mainScript.slice(mainScript.indexOf('/* @logic-start'), mainScript.indexOf('/* @logic-end */'));
ok(logic.length > 1000, 'หา @logic-start/@logic-end ไม่เจอ');
const L = vm.createContext({ console });
vm.runInContext(logic + '\n;var X={T,count,takenHalves,fullTaken,freeHalf,selProblem,halfAllowed,cacheOk,canCancel,rejectNote,overInfo,fd};', L);
const X = L.X;
const setD = d => vm.runInContext('D=' + JSON.stringify(d), L);
setD({ holidays: [{ d: '2027-01-01', n: 'วันขึ้นปีใหม่' }], items: [] });
const it = (o) => Object.assign({ id: 'x' + Math.random(), type: 'personal', status: 'pending', half: 'full', dates: [] }, o);

test('takenHalves: ครึ่งเช้า → เหลือครึ่งบ่าย', () => {
  const th = X.takenHalves([it({ half: 'am', dates: ['2027-01-11'] })]);
  eq(X.freeHalf(th.get('2027-01-11')), 'pm'); eq(X.fullTaken(th.get('2027-01-11')), false);
});
test('takenHalves: ครึ่งบ่าย → เหลือครึ่งเช้า', () => {
  const th = X.takenHalves([it({ half: 'pm', dates: ['2027-01-11'] })]);
  eq(X.freeHalf(th.get('2027-01-11')), 'am');
});
test('takenHalves: เช้า + บ่าย = เต็มวัน', () => {
  const th = X.takenHalves([it({ half: 'am', dates: ['2027-01-11'] }), it({ half: 'pm', dates: ['2027-01-11'] })]);
  eq(X.fullTaken(th.get('2027-01-11')), true); eq(X.freeHalf(th.get('2027-01-11')), null);
});
test('takenHalves: เต็มวัน = ล็อกทั้งวัน · ไม่นับใบที่ยกเลิก/ไม่อนุมัติ', () => {
  const th = X.takenHalves([it({ dates: ['2027-01-11'] }), it({ status: 'cancelled', dates: ['2027-01-12'] }), it({ status: 'rejected', half: 'am', dates: ['2027-01-13'] })]);
  eq(X.fullTaken(th.get('2027-01-11')), true); eq(th.has('2027-01-12'), false); eq(th.has('2027-01-13'), false);
});
test('selProblem: ลาเช้าแล้ว ยื่นบ่ายวันเดียว = ยื่นได้', () => {
  const th = X.takenHalves([it({ half: 'am', dates: ['2027-01-11'] })]);
  eq(X.selProblem('personal', ['2027-01-11'], 'pm', th), '');
});
test('selProblem: ลาบ่ายแล้ว ยื่นเช้าวันเดียว = ยื่นได้', () => {
  const th = X.takenHalves([it({ half: 'pm', dates: ['2027-01-11'] })]);
  eq(X.selProblem('sick', ['2027-01-11'], 'am', th), '');
});
test('selProblem: ซ้อนครึ่งเดิม / เต็มวันทับครึ่งวัน = ห้าม', () => {
  const th = X.takenHalves([it({ half: 'am', dates: ['2027-01-11'] })]);
  ok(/ครึ่งบ่าย/.test(X.selProblem('personal', ['2027-01-11'], 'am', th)));
  ok(/ครึ่งบ่าย/.test(X.selProblem('personal', ['2027-01-11'], 'full', th)));
});
test('selProblem: วันที่ลาเต็มวันแล้ว = ห้าม', () => {
  const th = X.takenHalves([it({ dates: ['2027-01-11'] })]);
  ok(/เต็มวัน/.test(X.selProblem('personal', ['2027-01-11'], 'pm', th)));
  const th2 = X.takenHalves([it({ half: 'am', dates: ['2027-01-11'] }), it({ half: 'pm', dates: ['2027-01-11'] })]);
  ok(X.selProblem('personal', ['2027-01-11'], 'pm', th2));
});
test('selProblem: หลายวันรวมวันที่ลาครึ่งวันไปแล้ว = ห้าม', () => {
  const th = X.takenHalves([it({ half: 'am', dates: ['2027-01-11'] })]);
  ok(X.selProblem('personal', ['2027-01-11', '2027-01-12'], 'full', th));
});
test('selProblem: ครึ่งวันหลายวัน = ห้าม · เต็มวันหลายวัน = ได้', () => {
  const th = X.takenHalves([]);
  ok(/ครั้งละ 1 วัน/.test(X.selProblem('personal', ['2027-01-11', '2027-01-12'], 'am', th)));
  eq(X.selProblem('personal', ['2027-01-11', '2027-01-12'], 'full', th), '');
  eq(X.selProblem('personal', ['2027-01-11'], 'am', th), '');
});
test('selProblem: ลาคลอด (นับวันหยุด) ทับวันที่มีลาครึ่งวัน = ห้าม', () => {
  const th = X.takenHalves([it({ half: 'pm', dates: ['2027-01-11'] })]);
  ok(X.selProblem('maternity', ['2027-01-10', '2027-01-11'], 'full', th));
});
test('halfAllowed: เลือกหลายวัน → เต็มวันเท่านั้น พร้อมข้อความ', () => {
  const a = X.halfAllowed('personal', ['2027-01-11', '2027-01-12'], X.takenHalves([]));
  eq([a.full, a.am, a.pm, a.only], [true, false, false, 'full']); ok(/ครั้งละ 1 วัน/.test(a.why));
});
test('halfAllowed: วันเดียวที่ลาเช้าแล้ว → บ่ายเท่านั้น', () => {
  const a = X.halfAllowed('personal', ['2027-01-11'], X.takenHalves([it({ half: 'am', dates: ['2027-01-11'] })]));
  eq([a.full, a.am, a.pm, a.only], [false, false, true, 'pm']);
});
test('halfAllowed: วันเดียวว่าง → เลือกได้ทุกแบบ · ลาคลอด → เต็มวัน', () => {
  const a = X.halfAllowed('personal', ['2027-01-11'], X.takenHalves([]));
  eq([a.full, a.am, a.pm, a.only], [true, true, true, null]);
  eq(X.halfAllowed('maternity', ['2027-01-11'], X.takenHalves([])).only, 'full');
});
test('count: ครึ่งวัน 1 วัน = 0.5 · เต็มวันข้ามเสาร์-อาทิตย์และวันหยุด', () => {
  eq(X.count('personal', ['2027-01-11'], 'am'), 0.5);
  // 1 ม.ค. 2570 วันหยุด, 2–3 เสาร์อาทิตย์, 4 จันทร์
  eq(X.count('personal', ['2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04'], 'full'), 1);
  eq(X.count('maternity', ['2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04'], 'full'), 4);
});
test('overInfo: ลากิจครึ่งวันนับครึ่ง ไม่เกินสิทธิ', () => {
  setD({ holidays: [], items: [it({ type: 'personal', dates: ['2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08', '2027-01-11', '2027-01-12', '2027-01-13', '2027-01-14'], days: 9 })] });
  const o = X.overInfo({ k: 'personal', q: 10 }, ['2027-01-15'], 'am', {});
  eq([o.u, o.n, o.ov], [9, 0.5, 0]);
  eq(X.overInfo({ k: 'personal', q: 10 }, ['2027-01-15', '2027-01-18'], 'full', {}).ov, 1);
  setD({ holidays: [{ d: '2027-01-01', n: 'วันขึ้นปีใหม่' }], items: [] });
});
test('cacheOk: ข้อมูลผู้ดูแลเก็บไม่เกิน 7 วัน · ของพนักงานไม่หมดอายุ', () => {
  const now = Date.UTC(2027, 0, 20);
  eq(X.cacheOk({ D: { role: 'admin' }, at: now - 864e5 }, now), true);
  eq(X.cacheOk({ D: { role: 'admin' }, at: now - 8 * 864e5 }, now), false);
  eq(X.cacheOk({ D: { role: 'admin' } }, now), false, 'แคชผู้ดูแลแบบเก่า (ไม่มีเวลา) ต้องทิ้ง');
  eq(X.cacheOk({ D: { role: 'employee' }, at: now - 60 * 864e5 }, now), true);
  eq(X.cacheOk({ D: { role: 'employee' } }, now), true);
  eq(X.cacheOk(null, now), false); eq(X.cacheOk({ D: {} }, now), false);
});
test('canCancel: แสดงปุ่มยกเลิกเฉพาะเมื่อ Code.gs ส่ง caps.cancel และใบยังรออนุมัติ', () => {
  const p = it({ status: 'pending' });
  eq(X.canCancel({ role: 'employee' }, p), false, 'Code.gs เดิม (ไม่มี caps)');
  eq(X.canCancel({ role: 'employee', caps: {} }, p), false);
  eq(X.canCancel({ role: 'employee', caps: { cancel: 'yes' } }, p), false);
  eq(X.canCancel({ role: 'employee', caps: { cancel: true } }, p), true);
  eq(X.canCancel({ role: 'employee', caps: { cancel: true } }, it({ status: 'approved' })), false);
  eq(X.canCancel({ role: 'admin', caps: { cancel: true } }, p), false);
});
test('rejectNote: ต่อท้ายหมายเหตุเดิม · เหตุผลว่าง = หมายเหตุเดิม', () => {
  eq(X.rejectNote('', 'คนไม่พอ'), 'เหตุผลที่ไม่อนุมัติ: คนไม่พอ');
  eq(X.rejectNote('โทรแจ้งแล้ว', ' คนไม่พอ '), 'โทรแจ้งแล้ว · เหตุผลที่ไม่อนุมัติ: คนไม่พอ');
  eq(X.rejectNote('โทรแจ้งแล้ว', '  '), 'โทรแจ้งแล้ว'); eq(X.rejectNote(null, ''), '');
});

/* ---------- เปิดหน้าแอปทั้งหน้าด้วย DOM จำลอง ---------- */
function makePage(opts) {
  const els = new Map(), win = {}, timers = [];
  const radios = ['full', 'am', 'pm'].map(v => { let c = v === 'full'; // กลุ่มปุ่มตัวเลือก: เลือกอันหนึ่ง อันอื่นหลุดเหมือนเบราว์เซอร์จริง
    const r = { value: v, disabled: false, onchange: null, get checked() { return c; }, set checked(x) { if (x) radios.forEach(o => { if (o !== r) o._off(); }); c = !!x; }, _off() { c = false; } }; return r; });
  function el(sel) {
    if (els.has(sel)) return els.get(sel);
    const cls = new Set(), l = {};
    const e = {
      sel, hidden: false, textContent: '', innerHTML: '', value: '', checked: false, disabled: false, dataset: {}, style: {}, files: [], outerHTML: '',
      classList: { add: c => cls.add(c), remove: c => cls.delete(c), contains: c => cls.has(c), toggle: (c, f) => { if (f === undefined ? !cls.has(c) : f) cls.add(c); else cls.delete(c); } },
      addEventListener: (t, f) => { (l[t] = l[t] || []).push(f); }, _l: l,
      querySelector: s => el(sel + ' ' + s), querySelectorAll: () => [],
      focus() {}, scrollIntoView() {}, setAttribute() {}, removeAttribute() {}, closest: () => null, appendChild() {}, remove() {}, click() {}
    };
    els.set(sel, e); return e;
  }
  const document = {
    querySelector(s) {
      if (s === 'input[name=half]:checked') return radios.find(r => r.checked) || null;
      const m = s.match(/^input\[name=half\]\[value=(\w+)\]$/); if (m) return radios.find(r => r.value === m[1]);
      return el(s);
    },
    querySelectorAll(s) { return s === 'input[name=half]' ? radios : []; },
    addEventListener() {}, createElement: () => el('new' + Math.random()), body: { appendChild() {} }, visibilityState: 'visible'
  };
  const store = new Map(Object.entries(opts.storage || {}));
  const localStorage = { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
  const hist = { stack: [null], i: 0, pushes: 0 };
  const history = {
    get state() { return hist.stack[hist.i]; },
    pushState(st) { hist.stack.splice(hist.i + 1); hist.stack.push(st); hist.i++; hist.pushes++; },
    replaceState(st) { hist.stack[hist.i] = st; },
    back() { if (hist.i > 0) { hist.i--; setTimeout(() => fire('popstate', {}), 0); } }
  };
  const wl = {};
  function fire(t, ev) { (wl[t] || []).slice().forEach(f => f(ev)); if (t === 'online') wl.online = (wl.online || []).filter(f => !f._once); }
  const ctx = {
    console, document, localStorage, history, URL, URLSearchParams, JSON, Promise, Date, Math, Object, Array, Map, Set, String, Number, RegExp, Error,
    location: { search: '?k=' + opts.k, href: 'https://example.github.io/leave-2570/?k=' + opts.k, pathname: '/leave-2570/', hash: '', protocol: 'https:', hostname: 'example.github.io', reload() { ctx.reloaded = true; } },
    navigator: { userAgent: 'test' }, matchMedia: () => ({ matches: false }),
    addEventListener(t, f, o) { if (o && o.once) f._once = true; (wl[t] = wl[t] || []).push(f); },
    setTimeout, clearTimeout, setInterval: (f) => { timers.push(f); return timers.length; }, queueMicrotask,
    fetch: opts.fetch, Response: class {}, Blob: class {}, FileReader: class {}, Image: class {}
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  return { ctx, el, store, hist, radios, fire, timers, run: () => vm.runInContext(mainScript, ctx) };
}
const KEY = 'A'.repeat(24);
const flush = () => new Promise(r => setTimeout(r, 20));
const empData = (extra) => Object.assign({ role: 'employee', company: 'บริษัท ทดสอบ', holidays: [], me: { emp: '001', name: 'ทดสอบ', dept: 'มิเตอร์', start: '2020-01-01' },
  items: [{ id: 'L1', no: '1/2570', type: 'personal', status: 'pending', half: 'am', dates: ['2027-01-11'], days: 0.5, reason: 'ธุระ', createdAt: '2027-01-05T02:00:00Z' }] }, extra || {});
const okFetch = (data, calls) => (url, o) => { const b = JSON.parse(o.body); calls && calls.push([url, b.action, b.p]);
  /* ตั้งแต่รองรับหลายปี ทุกคำสั่งไปที่บริการเดียว (Upload.gs) — คำสั่งแนบไฟล์ตอบรายการว่าง */
  if (b.action === 'list') return Promise.resolve({ ok: true, json: () => Promise.resolve({ ok: true, data: [] }) });
  return Promise.resolve({ ok: true, json: () => Promise.resolve({ ok: true, data: typeof data === 'function' ? data(b) : data }) }); };

test('หน้าแอป: เปิดได้ แสดงปฏิทิน/ประวัติ และวันที่ลาครึ่งวันกดเลือกอีกครึ่งได้', async () => {
  const pg = makePage({ k: KEY, fetch: okFetch(empData()) }); pg.run(); await flush();
  ok(/ทดสอบ/.test(pg.el('#role').textContent), 'แสดงชื่อพนักงาน');
  ok(pg.el('#state').hidden, 'ซ่อนกล่องโหลด');
  ok(/1\/2570/.test(pg.el('#hist').innerHTML), 'แสดงประวัติ');
  eq(pg.store.has('leave2570k'), true, 'เก็บรหัสในเครื่อง');
  const c = JSON.parse(pg.store.get('leave2570d_' + KEY.slice(0, 12))); ok(c.at > 0, 'แคชมีเวลา');
});
test('หน้าแอป: ไม่มีเน็ต + มีข้อมูลในเครื่อง → แสดงข้อมูลเดิม (ดูอย่างเดียว) ไม่ลบแคช', async () => {
  const cache = JSON.stringify({ D: empData(), A: null, at: Date.now() - 3600e3 });
  const pg = makePage({ k: KEY, storage: { ['leave2570d_' + KEY.slice(0, 12)]: cache }, fetch: () => Promise.reject(new TypeError('Failed to fetch')) });
  pg.run(); await flush();
  ok(/ออฟไลน์/.test(pg.el('#sync').textContent), 'ป้ายออฟไลน์: ' + pg.el('#sync').textContent);
  eq(pg.el('#sync').hidden, false);
  ok(/1\/2570/.test(pg.el('#hist').innerHTML), 'ยังเห็นประวัติ');
  ok(pg.el('#state').hidden, 'ไม่แสดงกล่องข้อผิดพลาด');
  ok(pg.store.has('leave2570d_' + KEY.slice(0, 12)), 'ไม่ลบข้อมูลในเครื่อง');
  // เน็ตกลับมา → โหลดใหม่เอง
  pg.ctx.fetch = okFetch(empData({ items: [] })); pg.fire('online', {}); await flush();
  eq(pg.el('#sync').hidden, true, 'เน็ตกลับมาแล้วซ่อนป้าย');
  ok(/ยังไม่มีประวัติ/.test(pg.el('#hist').innerHTML), 'ใช้ข้อมูลใหม่');
});
test('หน้าแอป: เซิร์ฟเวอร์ปฏิเสธลิงก์ → ลบข้อมูลในเครื่องและแจ้งเหมือนเดิม', async () => {
  const cache = JSON.stringify({ D: empData(), A: null, at: Date.now() });
  const pg = makePage({ k: KEY, storage: { ['leave2570d_' + KEY.slice(0, 12)]: cache }, fetch: (u, o) => Promise.resolve({ ok: true, json: () => Promise.resolve({ ok: false, error: 'ลิงก์นี้ถูกปิดใช้งานแล้ว' }) }) });
  pg.run(); await flush();
  eq(pg.store.has('leave2570d_' + KEY.slice(0, 12)), false); eq(pg.el('#state').textContent, 'ลิงก์นี้ถูกปิดใช้งานแล้ว');
});
test('หน้าแอป: ไม่มีเน็ตและไม่มีข้อมูลในเครื่อง → แจ้งออฟไลน์', async () => {
  const pg = makePage({ k: KEY, fetch: () => Promise.reject(new TypeError('Failed')) }); pg.run(); await flush();
  eq(pg.el('#role').textContent, 'ออฟไลน์'); ok(/อินเทอร์เน็ต/.test(pg.el('#state').textContent));
});
test('หน้าแอป: ข้อมูลผู้ดูแลในเครื่องเก่าเกิน 7 วันถูกลบ ไม่นำมาแสดง', async () => {
  const ck = 'leave2570d_' + KEY.slice(0, 12);
  const cache = JSON.stringify({ D: { role: 'admin', items: [{ id: 'L9', no: '9/2570', type: 'sick', reason: 'ป่วยลับ', dates: ['2027-01-11'], status: 'pending' }], emps: [] }, A: null, at: Date.now() - 9 * 864e5 });
  const pg = makePage({ k: KEY, storage: { [ck]: cache }, fetch: () => Promise.reject(new TypeError('Failed')) }); pg.run(); await flush();
  eq(pg.store.has(ck), false, 'ลบแคชเก่า'); ok(!/9\/2570/.test(pg.el('#aList').innerHTML), 'ไม่แสดงข้อมูลเก่า');
});
function trFor(id) { return { closest: s => s === 'tr[data-id]' ? { dataset: { id } } : null }; }
test('หน้าแอป: ปุ่มย้อนกลับ (popstate) ปิดหน้าต่างรายละเอียด · ปิดเองแล้วถอยประวัติคืน', async () => {
  const pg = makePage({ k: KEY, fetch: okFetch(empData()) }); pg.run(); await flush();
  pg.el('#hist')._l.click[0]({ target: trFor('L1') });
  ok(pg.el('#ov').classList.contains('on'), 'เปิดหน้าต่าง'); eq(pg.hist.pushes, 1, 'เพิ่มประวัติ 1 ขั้น');
  pg.hist.i--; pg.fire('popstate', {}); // กดย้อนกลับของ Android
  eq(pg.el('#ov').classList.contains('on'), false, 'ปิดเมื่อกดย้อนกลับ');
  pg.el('#hist')._l.click[0]({ target: trFor('L1') }); eq(pg.hist.pushes, 2);
  pg.el('#ov')._l.click[0]({ target: { id: 'ov', dataset: {} } }); // แตะพื้นหลัง
  eq(pg.el('#ov').classList.contains('on'), false); await flush();
  eq(pg.hist.i, 0, 'ถอยประวัติกลับที่เดิม');
  pg.el('#hist')._l.click[0]({ target: trFor('L1') });
  ok(pg.el('#ov').classList.contains('on'), 'popstate จากการปิดเอง ต้องไม่ไปปิดหน้าต่างใหม่');
});
test('หน้าแอป: ปุ่มยกเลิกใบลา ซ่อนเมื่อ Code.gs ไม่รองรับ แสดงเมื่อมี caps.cancel', async () => {
  const pg = makePage({ k: KEY, fetch: okFetch(empData()) }); pg.run(); await flush();
  pg.el('#hist')._l.click[0]({ target: trFor('L1') });
  ok(!/dCancel/.test(pg.el('#ovBox').innerHTML), 'Code.gs เดิม: ไม่มีปุ่ม');
  const calls = [];
  const pg2 = makePage({ k: KEY, fetch: okFetch(b => b.action === 'cancel' ? empData({ caps: { cancel: true }, items: [Object.assign(empData().items[0], { status: 'cancelled' })] }) : empData({ caps: { cancel: true } }), calls) });
  pg2.run(); await flush();
  pg2.el('#hist')._l.click[0]({ target: trFor('L1') });
  ok(/dCancel/.test(pg2.el('#ovBox').innerHTML), 'มี caps: แสดงปุ่ม');
  const b = pg2.el('#dCancel'); await b.onclick(); ok(b.dataset.c, 'กดครั้งแรก = ถามยืนยัน');
  eq(calls.filter(c => c[1] === 'cancel').length, 0, 'ยังไม่ส่ง');
  await b.onclick(); await flush();
  const c = calls.find(c => c[1] === 'cancel'); ok(c, 'ส่งคำสั่ง cancel'); eq(c[2], { id: 'L1' });
  ok(/ยกเลิก/.test(pg2.el('#hist').innerHTML), 'ประวัติเป็นสถานะยกเลิก');
});
test('หน้าแอป: เลือก 2 วันแล้วปุ่มครึ่งวันถูกปิด · เลือกวันที่ลาเช้าแล้วบังคับครึ่งบ่าย', async () => {
  const pg = makePage({ k: KEY, fetch: okFetch(empData()) }); pg.run(); await flush();
  const day = k => ({ target: { closest: () => ({ disabled: false, dataset: { k } }) }, shiftKey: false });
  pg.radios[1].checked = true;
  pg.el('#cal')._l.click[0](day('2027-01-12')); pg.el('#cal')._l.click[0](day('2027-01-13'));
  eq(pg.radios.map(r => r.disabled), [false, true, true]); eq(pg.radios.find(r => r.checked).value, 'full');
  ok(/ครั้งละ 1 วัน/.test(pg.el('#fHalf').textContent));
  eq(pg.el('#sDays').innerHTML.slice(0, 1), '2', 'นับ 2 วันเต็ม');
  pg.el('#fClear').onclick();
  pg.el('#cal')._l.click[0](day('2027-01-11'));
  eq(pg.radios.map(r => r.disabled), [true, true, false]); eq(pg.radios.find(r => r.checked).value, 'pm');
  ok(/0\.5/.test(pg.el('#sDays').innerHTML), 'นับครึ่งวัน');
  ok(/part/.test(pg.el('#cal').innerHTML), 'วันที่ลาครึ่งวันแสดงเป็นครึ่ง');
  const btn = pg.el('#cal').innerHTML.match(/<button[^>]*data-k="2027-01-11"[^>]*>/)[0];
  ok(!/ disabled/.test(btn), 'วันที่ลาเช้าไปแล้วต้องกดได้: ' + btn); ok(/ยื่นครึ่งบ่ายได้/.test(btn), 'บอกว่ายื่นครึ่งบ่ายได้');
});
test('หน้าแอป (ผู้ดูแล): แตะ "รออนุมัติ" กรองเฉพาะใบรออนุมัติ · ไม่อนุมัติถามเหตุผลแล้วส่งในหมายเหตุ', async () => {
  const calls = [];
  const items = [{ id: 'P1', no: '1/2570', emp: '001', name: 'ก', type: 'sick', status: 'pending', half: 'full', dates: ['2027-01-11'], days: 1, reason: 'ไข้', note: 'โทรแล้ว', createdAt: '2027-01-05' },
    { id: 'P2', no: '2/2570', emp: '002', name: 'ข', type: 'personal', status: 'approved', half: 'full', dates: ['2027-01-12'], days: 1, reason: 'ธุระ', createdAt: '2027-01-06' }];
  const pg = makePage({ k: KEY, fetch: okFetch(b => ({ role: 'admin', company: 'x', holidays: [], emps: [], items }), calls) }); pg.run(); await flush();
  ok(/1\/2570/.test(pg.el('#aList').innerHTML) && /2\/2570/.test(pg.el('#aList').innerHTML));
  ok(/data-tf="pending"/.test(pg.el('#aTiles').innerHTML), 'มีปุ่มรออนุมัติ');
  pg.el('#aTiles')._l.click[0]({ target: { closest: () => ({ dataset: { tf: 'pending' } }) } });
  eq(pg.el('#aS').value, 'pending');
  ok(/1\/2570/.test(pg.el('#aList').innerHTML) && !/2\/2570/.test(pg.el('#aList').innerHTML), 'เหลือเฉพาะรออนุมัติ');
  pg.el('#aTiles')._l.click[0]({ target: { closest: () => ({ dataset: { tf: 'pending' } }) } });
  eq(pg.el('#aS').value, '', 'แตะซ้ำ = ดูทั้งหมด');
  pg.el('#aList')._l.click[0]({ target: trFor('P1') });
  pg.el('#eD').value = '11/01/2570'; pg.el('#eN').value = 'โทรแล้ว'; pg.el('#eT').value = 'sick'; pg.el('#eH').value = 'full';
  pg.el('#eRej').onclick(); eq(pg.el('#rejBox').hidden, false, 'แสดงช่องเหตุผล');
  pg.el('#rejWhy').value = 'คนไม่พอ';
  pg.el('#rejOk').onclick({ target: pg.el('#rejOk') }); await flush();
  const u = calls.find(c => c[1] === 'update'); ok(u, 'ส่ง update');
  eq([u[2].status, u[2].note, u[2].id], ['rejected', 'โทรแล้ว · เหตุผลที่ไม่อนุมัติ: คนไม่พอ', 'P1']);
});

/* ---------- sw.js ---------- */
function makeSW(fetchImpl, existing) {
  const caches = new Map(existing || []), L = {};
  const C = name => { if (!caches.has(name)) caches.set(name, new Map()); const m = caches.get(name);
    return { put: async (k, v) => m.set(typeof k === 'string' ? k : k.url, v), match: async k => m.get(typeof k === 'string' ? k : k.url), add: async k => m.set(k, { added: true }) }; };
  const self = { registration: { scope: 'https://example.github.io/leave-2570/' }, addEventListener: (t, f) => { L[t] = f; }, skipWaiting() {}, clients: { claim() {} } };
  class Resp { constructor(b, o) { this.body = b; this.headers = new Map(Object.entries((o && o.headers) || {})); this.ok = true; } }
  const ctx = vm.createContext({ self, caches: { open: async n => C(n), keys: async () => [...caches.keys()], delete: async n => caches.delete(n) }, fetch: fetchImpl, Response: Resp, URL, console, setTimeout });
  vm.runInContext(read('sw.js'), ctx);
  return { L, caches, ctx };
}
const navEv = url => { const ev = { request: { mode: 'navigate', url }, waits: [], respondWith(p) { ev.res = p; }, waitUntil(p) { ev.waits.push(p); } }; return ev; };
test('sw.js: ชื่อแคชใหม่ · activate ลบแคชเก่าของแอปนี้ แต่เก็บ leave2570-cfg และแคชของแอปอื่น', async () => {
  ok(/const VERSION = 'v3'/.test(read('sw.js')));
  const sw = makeSW(null, [['leave2570-old', new Map()], ['leave2570-cfg', new Map()], ['kharaeng-v2', new Map()], ['leave2570-shell-v3', new Map()]]);
  const ev = { waitUntil(p) { ev.p = p; } }; sw.L.activate(ev); await ev.p;
  eq([...sw.caches.keys()].sort(), ['kharaeng-v2', 'leave2570-cfg', 'leave2570-shell-v3']);
});
test('sw.js: มีเน็ตเก็บสำเนาหน้าแอป (ไม่มี ?k=) · ไม่มีเน็ตเปิดสำเนาได้', async () => {
  const page = { ok: true, type: 'basic', headers: { get: () => 'text/html; charset=utf-8' }, clone() { return { copy: true }; } };
  const sw = makeSW(async () => page);
  const ev = navEv('https://example.github.io/leave-2570/?k=SECRET'); sw.L.fetch(ev); eq(await ev.res, page); await Promise.all(ev.waits);
  const shell = sw.caches.get('leave2570-shell-v3');
  eq([...shell.keys()], ['https://example.github.io/leave-2570/index.html']);
  sw.ctx.fetch = async () => { throw new TypeError('offline'); };
  const ev2 = navEv('https://example.github.io/leave-2570/?k=SECRET'); sw.L.fetch(ev2); eq(await ev2.res, { copy: true });
  const ev3 = navEv('https://example.github.io/other/'); sw.L.fetch(ev3); ok(/ไม่มีอินเทอร์เน็ต/.test((await ev3.res).body), 'หน้าอื่น: ข้อความออฟไลน์');
});

/* ---------- Loader.gs ---------- */
function makeGAS(routes, src, props0) {
  const props = new Map(Object.entries(props0 || {})), cache = new Map(), fetched = [], logs = [];
  const ctx = vm.createContext({
    console: { warn: m => logs.push(m), log() {} }, Logger: { log: m => logs.push(m) },
    UrlFetchApp: { fetch: u => { fetched.push(u); const r = routes[u] || [404, '']; return { getResponseCode: () => r[0], getContentText: () => r[1] }; } },
    CacheService: { getScriptCache: () => ({ get: k => cache.get(k) || null, put: (k, v) => cache.set(k, v), remove: k => cache.delete(k) }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props.has(k) ? props.get(k) : null, setProperty: (k, v) => props.set(k, v), setProperties: o => Object.entries(o).forEach(([k, v]) => props.set(k, v)), getKeys: () => [...props.keys()], deleteProperty: k => props.delete(k) }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, waitLock() {}, releaseLock() {} }) },
    Utilities: { DigestAlgorithm: { SHA_256: 1 }, Charset: { UTF_8: 1 }, computeDigest: (a, s) => [...crypto.createHash('sha256').update(s, 'utf8').digest()].map(b => b > 127 ? b - 256 : b) },
    ContentService: { createTextOutput: t => ({ t, setMimeType() { return this; } }), MimeType: { JSON: 1 } }
  });
  vm.runInContext(src, ctx);
  return { ctx, fetched, logs, props, cache };
}
const RAW = b => 'https://raw.githubusercontent.com/spyclul3/leave-2570/' + b + '/apps-script/Upload.gs';
const goodUpload = tag => `function doPost(e){return '${tag}'}\nfunction doGet(e){return '${tag}'}\nfunction handle_(){}\nfunction setup(){}`;
const loader = read('apps-script/Loader.gs');
test('Loader.gs: ใช้สาขา upload-live เมื่อมี (ไม่แตะ main)', () => {
  const g = makeGAS({ [RAW('upload-live')]: [200, goodUpload('live')], [RAW('main')]: [200, goodUpload('main')] }, loader);
  eq(g.ctx.doPost({}), 'live'); eq(g.fetched, [RAW('upload-live')]);
});
test('Loader.gs: ยังไม่มีสาขา (404) → ใช้ main ไปก่อน (วันรวมโค้ดไม่ล่ม)', () => {
  const g = makeGAS({ [RAW('main')]: [200, goodUpload('main')] }, loader);
  eq(g.ctx.doPost({}), 'main'); eq(g.fetched, [RAW('upload-live'), RAW('main')]);
  ok(g.props.get('upload_good_meta'), 'เก็บสำเนาที่ใช้ได้');
});
test('Loader.gs: FALLBACK_TO_MAIN_=false + ไม่มีสาขา → ใช้สำเนาที่ใช้ได้ล่าสุด ไม่ดึง main', () => {
  const g0 = makeGAS({ [RAW('upload-live')]: [200, goodUpload('old')] }, loader); g0.ctx.doPost({});
  const props = Object.fromEntries(g0.props);
  const g = makeGAS({ [RAW('main')]: [200, goodUpload('main')] }, loader.replace('const FALLBACK_TO_MAIN_ = true;', 'const FALLBACK_TO_MAIN_ = false;'), props);
  eq(g.ctx.doPost({}), 'old'); eq(g.fetched, [RAW('upload-live')]);
});
test('Loader.gs: GitHub ล่ม (500) หรือโค้ดในสาขาพัง → ใช้สำเนาที่ใช้ได้ล่าสุด ไม่ fallback ไป main', () => {
  const g0 = makeGAS({ [RAW('upload-live')]: [200, goodUpload('old')] }, loader); g0.ctx.doPost({});
  const props = Object.fromEntries(g0.props);
  const g1 = makeGAS({ [RAW('upload-live')]: [500, ''], [RAW('main')]: [200, goodUpload('main')] }, loader, props);
  eq(g1.ctx.doPost({}), 'old'); eq(g1.fetched, [RAW('upload-live')]);
  const g2 = makeGAS({ [RAW('upload-live')]: [200, 'function doPost(){ syntax error'] }, loader, props);
  eq(g2.ctx.doPost({}), 'old');
});

/* ---------- Code.gs ใน README (ยกเลิกใบลาเอง) ---------- */
const readme = read('apps-script/README.md');
const snippet = [...readme.matchAll(/```javascript\n([\s\S]*?)```/g)].map(m => m[1]).join('\n');
function makeSS() {
  const sheets = {
    'พนักงาน': [['รหัสพนักงาน', 'ชื่อ-นามสกุล', 'แผนก', 'ตำแหน่ง', 'วันเริ่มงาน', 'เบอร์', 'สิทธิลาพักผ่อน', 'สถานะ', 'รหัสลิงก์'],
      ['1', 'ก', '', '', '', '', '', 'ทำงาน', 'K'.repeat(24)], ['2', 'ข', '', '', '', '', '', 'ทำงาน', 'J'.repeat(24)], ['3', 'ค', '', '', '', '', '', 'ลาออก', 'Q'.repeat(24)]],
    'ใบลา': [['เลขที่ใบลา', 'รหัสพนักงาน', 'ชื่อ-นามสกุล', 'แผนก', 'ประเภทการลา', 'วันที่ลา', 'ช่วงเวลา', 'จำนวนวัน', 'เหตุผล', 'ติดต่อ', 'สถานะ', 'วันที่ยื่น', 'หมายเหตุ', 'แก้ไขล่าสุด', 'รหัสอ้างอิง'],
      ['1/2570', '001', 'ก', '', 'ลากิจธุระอันจำเป็น', '2027-01-11', 'เต็มวัน', '1', '', '', 'รออนุมัติ', '', '', '', 'ID1'],
      ['2/2570', '001', 'ก', '', 'ลากิจธุระอันจำเป็น', '2027-01-12', 'เต็มวัน', '1', '', '', 'อนุมัติแล้ว', '', '', '', 'ID2']],
    'ประวัติการแก้ไข': [['เวลา', 'ผู้แก้', 'เลขที่', 'รายการ']]
  };
  const sh = name => ({ getDataRange: () => ({ getDisplayValues: () => sheets[name].map(r => r.slice()) }),
    getRange: (r, c) => ({ setValue: v => { sheets[name][r - 1][c - 1] = v; } }), appendRow: row => sheets[name].push(row) });
  return { sheets, ss: { getSheetByName: n => sheets[n] ? sh(n) : null } };
}
function codeGs(apiCore) {
  const m = makeSS();
  const ctx = vm.createContext({ SpreadsheetApp: { openById: () => m.ss, flush() {} }, LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    Utilities: { formatDate: () => '20/1/2027, 10:00:00' }, apiCore_: apiCore || ((k, a, p) => ({ role: 'employee', action: a, items: [] })), Object, String, Error });
  vm.runInContext(snippet, ctx); return { ctx, m };
}
test('Code.gs (README): ยกเลิกใบลาที่รออนุมัติของตนเอง แล้วส่งข้อมูล init กลับพร้อม caps.cancel', () => {
  const g = codeGs(); const out = g.ctx.api('K'.repeat(24), 'cancel', { id: 'ID1' });
  eq(g.m.sheets['ใบลา'][1][10], 'ยกเลิก'); eq(out.action, 'init'); eq(out.caps, { cancel: true });
  eq(g.m.sheets['ประวัติการแก้ไข'].length, 2);
});
test('Code.gs (README): ห้ามยกเลิกใบที่อนุมัติแล้ว / ของคนอื่น / ลิงก์ที่ปิดแล้ว', () => {
  let g = codeGs();
  try { g.ctx.api('K'.repeat(24), 'cancel', { id: 'ID2' }); throw 0; } catch (e) { ok(e && /รออนุมัติ/.test(e.message), 'ใบที่อนุมัติแล้ว'); }
  eq(g.m.sheets['ใบลา'][2][10], 'อนุมัติแล้ว');
  try { g.ctx.api('J'.repeat(24), 'cancel', { id: 'ID1' }); throw 0; } catch (e) { ok(e && /ของตนเอง/.test(e.message), 'ของคนอื่น'); }
  try { g.ctx.api('Q'.repeat(24), 'cancel', { id: 'ID1' }); throw 0; } catch (e) { ok(e && /ปิดใช้งาน/.test(e.message), 'ลิงก์ปิด'); }
  eq(g.m.sheets['ใบลา'][1][10], 'รออนุมัติ');
});
test('Code.gs (README): คำสั่งอื่นส่งต่อ apiCore_ เดิม และใส่ caps', () => {
  const seen = []; const g = codeGs((k, a, p) => { seen.push(a); return { role: 'admin' }; });
  eq(g.ctx.api('x', 'update', { id: 1 }).caps, { cancel: true }); eq(seen, ['update']);
  eq(g.ctx.halfClash_('ครึ่งวันเช้า', 'ครึ่งวันบ่าย'), false); eq(g.ctx.halfClash_('ครึ่งวันเช้า', 'ครึ่งวันเช้า'), true); eq(g.ctx.halfClash_('เต็มวัน', 'ครึ่งวันบ่าย'), true);
});

(async () => {
  for (const [name, fn] of tests) {
    try { await fn(); pass++; console.log('✓ ' + name); } catch (e) { fail++; console.log('✗ ' + name + '\n    ' + (e && e.stack || e)); }
  }
  console.log(`\n${pass} ผ่าน · ${fail} ไม่ผ่าน`);
  process.exit(fail ? 1 : 0);
})();
