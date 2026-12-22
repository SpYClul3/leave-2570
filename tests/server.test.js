/* ทดสอบระบบใบลาหลายปีใน Upload.gs (จำลองบริการของ Google · นาฬิกาจำลอง 15 พ.ย. 2570) — รัน: node tests/server.test.js */
const fs=require('fs'),vm=require('vm'),crypto=require('crypto');
const H=['เลขที่ใบลา','รหัสพนักงาน','ชื่อ-นามสกุล','แผนก','ประเภทการลา','วันที่ลา (ค.ศ.)','ช่วงเวลา','จำนวนวัน','เหตุผล','ติดต่อระหว่างลา','สถานะ','ยื่นเมื่อ','หมายเหตุผู้ดูแล','แก้ไขล่าสุด','รหัสอ้างอิง (ห้ามแก้)'];
const S={'ตั้งค่า':[['รายการ','ค่า'],['ชื่อบริษัท','บริษัท ศิวภัทรไฟฟ้า'],['รหัสผู้ดูแลระบบ (ห้ามเผยแพร่)','ADMINKEY00000000000000000']],
'พนักงาน':[['รหัสพนักงาน','ชื่อ-นามสกุล','แผนก','ตำแหน่ง','วันเริ่มงาน','เบอร์โทร','สิทธิพักร้อน (วัน)','สถานะพนักงาน','รหัสลิงก์ (ห้ามแก้)'],['007','นางสาวศรัณรัตน์','ธุรการ','พนักงาน','2568-01-01','','6','ทำงาน','EMP7KEY000000000000000000'],['012','นายอภิชัย','ไฟใหม่','พนักงาน','2568-01-01','','6','ทำงาน','EMP12KEY00000000000000000']],
'วันหยุด':[['วันที่','ชื่อ'],['2027-01-01','ปีใหม่'],['2028-01-03','ชดเชยปีใหม่']],
'ใบลา':[H,['007-01/2570','007','นางสาวศรัณรัตน์','ตัดต่อ','ลากิจธุระอันจำเป็น','2027-01-11','เต็มวัน',1,'ไปธุระ',620267956,'รออนุมัติ',new Date('2026-12-08T08:47:00Z'),'','','L-OLD']],
'ประวัติการแก้ไข':[['เวลา','ผู้แก้ไข','เลขที่ใบลา','รายละเอียด']],'ใบรับรองแพทย์':[['h']]};
const disp=v=>v instanceof Date?v.toISOString():String(v);
const mk=n=>({getDataRange:()=>({getValues:()=>S[n].map(r=>r.slice()),getDisplayValues:()=>S[n].map(r=>r.map(disp))}),
 getLastRow:()=>S[n].length,appendRow:r=>S[n].push(r),deleteRow:i=>S[n].splice(i-1,1),
 getRange:(r,c,nr,nc)=>({getNumberFormats:()=>[new Array(nc||1).fill('General')],setNumberFormats(){return this},setValues:v=>{S[n][r-1]=S[n][r-1]||[];v[0].forEach((x,j)=>S[n][r-1][c-1+j]=x)},setValue:x=>{S[n][r-1][c-1]=x}}),
 insertSheet(){}});
const props={},cache={};
const RD=Date;class FD extends RD{constructor(...a){super(...(a.length?a:[RD.parse('2027-11-15T03:00:00Z')]))}static now(){return RD.parse('2027-11-15T03:00:00Z')}};const ctx={JSON,String,Date:FD,Error,Number,Math,BigInt,isNaN,Array,Set,Object,RegExp,
SpreadsheetApp:{openById:()=>({getSheetByName:n=>S[n]?mk(n):null}),flush(){}},
CacheService:{getScriptCache:()=>({get:()=>null,put(){}})},PropertiesService:{getScriptProperties:()=>({getProperty:k=>props[k]??null,setProperty:(k,v)=>props[k]=v})},
LockService:{getScriptLock:()=>({waitLock(){},tryLock:()=>true,releaseLock(){}})},
Utilities:{formatDate:(d,z,f)=>{const t=new Date(d.getTime()+7*3600e3);const p=n=>String(n).padStart(2,'0');return f.replace('yyyy',t.getUTCFullYear()).replace('MM',p(t.getUTCMonth()+1)).replace('dd',p(t.getUTCDate())).replace(/\bd\b/,t.getUTCDate()).replace(/\bM\b/,t.getUTCMonth()+1).replace('HH',p(t.getUTCHours())).replace(/\bH\b/,t.getUTCHours()).replace('mm',p(t.getUTCMinutes())).replace('ss',p(t.getUTCSeconds()))},getUuid:()=>crypto.randomUUID()},
ContentService:{MimeType:{JSON:1},createTextOutput:t=>({setMimeType:()=>t})}};
vm.createContext(ctx);vm.runInContext(fs.readFileSync(process.argv[2]||require('path').join(__dirname,'../apps-script/Upload.gs'),'utf8'),ctx);
const call=(k,action,p)=>JSON.parse(ctx.doPost({postData:{contents:JSON.stringify({k,action,p})}}));
const E7='EMP7KEY000000000000000000',E12='EMP12KEY00000000000000000',AD='ADMINKEY00000000000000000';
let pass=0,fail=0;const ok=(name,c,extra)=>{if(c){pass++;console.log('✓',name)}else{fail++;console.log('✗',name,extra??'')}};
let r=call(E7,'init');ok('init caps years',r.data.caps.years.min===2026&&r.data.caps.years.max===2028,JSON.stringify(r.data.caps));
// emulate today=2027-06 for year range: override Date? use admin instead for 2028 checks; employee max = now(2026)+1 = 2027
r=call(E7,'submit',{type:'sick',dates:['2027-01-12','2027-01-13'],half:'full',reason:'ไข้',contact:'0812345678'});
ok('submit ok',r.ok,r.error);const row=S['ใบลา'][2];
ok('number 007-02/2570',row[0]==='007-02/2570',row[0]);ok('dept from emp sheet',row[3]==='ธุรการ');ok('days 2',row[7]===2);ok('contact kept 0',row[9]==='0812345678');ok('status pending',row[10]==='รออนุมัติ');
ok('log written',S['ประวัติการแก้ไข'].at(-1)[3]==='ยื่นใบลา ลาป่วย 2 วัน'&&S['ประวัติการแก้ไข'].at(-1)[1]==='พนักงาน 007',JSON.stringify(S['ประวัติการแก้ไข'].at(-1)));
ok('init returns new item',r.data.items.some(i=>i.no==='007-02/2570'&&i.dates.join()==='2027-01-12,2027-01-13'));
r=call(E7,'submit',{type:'personal',dates:['2027-01-12'],half:'am',reason:'x'});ok('overlap blocked',!r.ok&&/มีใบลาอยู่แล้ว/.test(r.error),r.error);
r=call(E7,'submit',{type:'personal',dates:['2027-01-11'],half:'pm',reason:'x'});ok('overlap full old blocked',!r.ok,r.error);
r=call(E7,'submit',{type:'personal',dates:['2027-01-14'],half:'am',reason:'x'});ok('half am ok',r.ok,r.error);
r=call(E7,'submit',{type:'personal',dates:['2027-01-14'],half:'pm',reason:'x'});ok('other half pm ok',r.ok,r.error);
r=call(E7,'submit',{type:'personal',dates:['2027-01-15','2027-01-18'],half:'am',reason:'x'});ok('multi-day half rejected',!r.ok,r.error);
r=call(E7,'submit',{type:'personal',dates:['2027-01-16'],half:'full',reason:'x'});ok('weekend rejected',!r.ok&&/วันหยุด/.test(r.error),r.error);
r=call(E7,'submit',{type:'personal',dates:['2027-01-01'],half:'full',reason:'x'});ok('holiday rejected',!r.ok,r.error);
r=call(E7,'submit',{type:'maternity',dates:['2027-03-06','2027-03-07'],half:'am',reason:'x'});ok('maternity counts weekend, full',r.ok&&S['ใบลา'].at(-1)[7]===2&&S['ใบลา'].at(-1)[6]==='เต็มวัน',r.error);
r=call(E7,'submit',{type:'personal',dates:['2027-12-30','2028-01-04'],half:'full',reason:'x'});ok('cross-year rejected',!r.ok&&/ปีเดียวกัน/.test(r.error),r.error);
r=call(E7,'submit',{type:'personal',dates:['2028-02-01'],half:'full',reason:'x'});ok('employee 2571 allowed',r.ok&&S['ใบลา'].at(-1)[0]==='007-01/2571',S['ใบลา'].at(-1)[0]);ok('employee 2029 blocked',(r=call(E7,'submit',{type:'personal',dates:['2029-01-04'],reason:'x'}),!r.ok&&/2569–2571/.test(r.error)),r.error);
r=call(E7,'submit',{type:'personal',dates:['2027-02-30'],reason:'x'});ok('bad date rejected',!r.ok,r.error);
r=call(E7,'submit',{type:'personal',dates:['2027-02-01'],reason:''});ok('reason required',!r.ok,r.error);
r=call(AD,'submit',{type:'personal',dates:['2027-02-01'],reason:'x'});ok('admin cannot submit',!r.ok,r.error);
r=call(E12,'submit',{type:'sick',dates:['2027-01-12'],reason:'x'});ok('other emp same day ok + own numbering',r.ok&&S['ใบลา'].at(-1)[0]==='012-01/2570',S['ใบลา'].at(-1)[0]);
// admin update: move leave 007-02 into 2028 -> renumber
const id2=S['ใบลา'][2][14];
r=call(AD,'update',{id:id2,type:'sick',status:'approved',half:'full',dates:['2028-01-04','2028-01-05'],reason:'ไข้',note:'ok'});
ok('admin update ok',r.ok,r.error);const u=S['ใบลา'][2];ok('renumbered 007-02/2571',u[0]==='007-02/2571',u[0]);ok('status approved',u[10]==='อนุมัติแล้ว');ok('editedAt set',u[13] instanceof Date);
const lg=S['ประวัติการแก้ไข'].slice(-2).map(x=>x[3]);ok('logs detail+status',/แก้ไขรายละเอียด/.test(lg[0])&&lg[1]==='สถานะเป็น อนุมัติแล้ว',JSON.stringify(lg));
r=call(AD,'update',{id:id2,type:'sick',status:'approved',half:'full',dates:['2028-01-03'],reason:'ไข้',note:'ok'});ok('admin update onto holiday -> 0 days allowed?',r.ok&&S['ใบลา'][2][7]===0,JSON.stringify([r.error,S['ใบลา'][2][7]]));
r=call(AD,'update',{id:id2,type:'sick',status:'approved',half:'full',dates:['2028-01-04'],reason:'ไข้',note:'ok'});
r=call(AD,'update',{id:'L-OLD',type:'personal',status:'pending',half:'full',dates:['2027-01-14'],reason:'x'});ok('admin update overlap blocked',!r.ok,r.error);
// cancel
const idHalf=S['ใบลา'][3][14];r=call(E12,'cancel',{id:idHalf});ok('cancel others blocked',!r.ok,r.error);
r=call(E7,'cancel',{id:idHalf});ok('cancel own pending',r.ok&&S['ใบลา'][3][10]==='ยกเลิก',r.error);
r=call(E7,'cancel',{id:id2});ok('cancel approved blocked',!r.ok,r.error);
r=call(E7,'submit',{type:'personal',dates:['2027-01-14'],half:'am',reason:'x'});ok('after cancel half free again',r.ok,r.error);
// delete
const before=S['ใบลา'].length;r=call(E7,'remove',{id:'L-OLD'});ok('employee delete blocked',!r.ok,r.error);
r=call(AD,'remove',{id:'L-OLD'});ok('admin delete',r.ok&&S['ใบลา'].length===before-1,r.error);ok('delete log',/^ลบใบลา \(ลากิจธุระอันจำเป็น 2027-01-11\)$/.test(S['ประวัติการแก้ไข'].at(-1)[3]),S['ประวัติการแก้ไข'].at(-1)[3]);
r=call(E7,'submit',{type:'personal',dates:['2027-01-19'],reason:'x'});ok('numbering continues after delete (max+1)',S['ใบลา'].at(-1)[0]==='007-07/2570',S['ใบลา'].at(-1)[0]);
r=call(E7,'init');ok('employee sees only own',r.data.items.every(i=>i.emp==='007'));ok('items span years',new Set(r.data.items.map(i=>i.no.slice(-4))).size===2);
console.log(`\n${pass} ผ่าน · ${fail} ไม่ผ่าน`);
/* เดือนมิถุนายน: ยังไม่เปิดปีหน้า (เปิดตั้งแต่ 1 พ.ย.) แต่ผู้ดูแลแก้วันที่เป็นปีหน้าได้ */
{ const RD2=Date;class JD extends RD2{constructor(...a){super(...(a.length?a:[RD2.parse('2027-06-10T03:00:00Z')]))}static now(){return RD2.parse('2027-06-10T03:00:00Z')}}
  ctx.Date=JD;vm.runInContext('Date=globalThis.Date',ctx);
  let r2=call(E7,'init');ok('มิ.ย.: ปีที่ยื่นได้ 2569–2570',r2.data.caps.years.min===2026&&r2.data.caps.years.max===2027,JSON.stringify(r2.data.caps.years));
  r2=call(E7,'submit',{type:'personal',dates:['2028-03-01'],reason:'x'});ok('มิ.ย.: พนักงานยื่นปีหน้าไม่ได้',!r2.ok&&/2569–2570/.test(r2.error),r2.error);
  r2=call(AD,'init');ok('มิ.ย.: ผู้ดูแลเห็นปุ่มถึงปีนี้',r2.data.caps.years.max===2027);
  console.log(`\n${pass} ผ่าน · ${fail} ไม่ผ่าน (รวมช่วงเดือนมิถุนายน)`); }
