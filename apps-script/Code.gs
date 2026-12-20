/**
 * ห้องเรียนเด็กRex — หลังบ้าน (Google Apps Script)
 * วางโค้ดนี้ใน Apps Script ของ Google Sheet (ส่วนขยาย > Apps Script)
 * แล้ว Deploy เป็น Web App: Execute as = Me, Who has access = Anyone
 *
 * ตั้งรหัสครู: เปิดชีต > เมนู "ห้องพักครู" > "ตั้งรหัสครู"
 * (รหัสเก็บใน Script Properties ไม่อยู่ในโค้ดบน GitHub)
 */
var SHEET_NAME = 'Scores';
var OFFICE_SHEET = 'Office';
var HEADERS = ['เวลาส่ง', 'ระดับชั้น', 'ชื่อเล่น', 'ชุดข้อสอบ', 'พาร์ต', 'คะแนน', 'เต็ม', 'เวลาที่ใช้', 'คำตอบรายข้อ', 'รหัสการส่ง', 'ข้อที่ผิด (คำตอบเด็ก → เฉลย)', 'ซ่อน'];
var ID_COL = 10, HIDE_COL = 12, NICK_COL = 3, PART_COL = 5;
// ข้อมูลห้องพักครูที่บันทึกได้ (เก็บเป็น JSON ในแท็บ Office แถวละ 1 หัวข้อ)
var OFFICE_KEYS = ['students', 'classes', 'todos', 'notes', 'topics', 'attendance', 'lessonNotes', 'settings', 'edits', 'wb'];
// รหัสการส่งที่ครูลบไปแล้ว (เก็บแค่รหัส) กันคะแนนที่ลบแล้วถูกส่งซ้ำกลับมาจากคิวในเครื่องนักเรียน
var DELETED_KEY = 'deletedIds', DELETED_MAX = 2000;
var CHUNK = 45000; // ช่องหนึ่งรับได้ 50,000 ตัวอักษร จึงแบ่งข้อมูลยาวเป็นหลายช่อง

/* ---------------- เมนูในชีต ---------------- */
function onOpen() {
  SpreadsheetApp.getUi().createMenu('ห้องพักครู')
    .addItem('ตั้งรหัสครู', 'setTeacherPin')
    .addToUi();
}
function setTeacherPin() {
  var ui = SpreadsheetApp.getUi();
  var r = ui.prompt('ตั้งรหัสครู', 'ใส่รหัสใหม่ (อย่างน้อย 4 ตัว) ใช้เข้าห้องพักครูบนเว็บ', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  var pin = String(r.getResponseText() || '').trim();
  if (pin.length < 4) { ui.alert('รหัสต้องมีอย่างน้อย 4 ตัว'); return; }
  PropertiesService.getScriptProperties().setProperty('TEACHER_PIN', pin);
  ui.alert('ตั้งรหัสครูเรียบร้อยแล้ว');
}

/* ---------------- รับข้อมูลจากเว็บ ---------------- */
function doPost(e) {
  var d;
  try { d = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, error: 'bad json' }); }
  if (d && d.action === 'office') return office_(d);
  return saveScore_(d);
}

// ข้อมูลสาธารณะสำหรับหน้าเด็ก: รายชื่อนักเรียน (ชื่อเล่น+ชั้น) และโจทย์ที่ครูแก้/ซ่อน/เพิ่ม
function doGet(e) {
  var action = e && e.parameter && e.parameter.action;
  if (action === 'public') {
    var students = readKey_('students') || [];
    return json_({ ok: true,
      roster: students.map(function (s) { return { nick: s.nick, grade: s.grade }; }),
      edits: readKey_('edits') || {},
      announce: ((readKey_('settings') || {}).announce) || '',
      extraLimit: ((readKey_('settings') || {}).extraLimit) || 'ไม่จำกัด' });
  }
  return json_({ ok: true, message: 'exam-site score API is running' });
}

/* ---------------- ส่งคะแนน (นักเรียน) ---------------- */
function saveScore_(d) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    if (!d || !d.exam || !Array.isArray(d.parts) || !d.parts.length) throw new Error('bad payload');
    var sh = getSheet_();
    // กันส่งซ้ำ: ถ้ารหัสการส่งนี้มีแล้ว ไม่ต้องเขียนอีก
    if (d.id && sh.getLastRow() > 1) {
      var ids = sh.getRange(2, ID_COL, sh.getLastRow() - 1, 1).getValues();
      for (var i = 0; i < ids.length; i++) if (ids[i][0] === d.id) return json_({ ok: true, duplicate: true });
    }
    if (d.id && (readKey_(DELETED_KEY) || []).indexOf(String(d.id)) >= 0) return json_({ ok: true, duplicate: true });
    var when = d.sentAt ? new Date(d.sentAt) : new Date();
    if (isNaN(when)) when = new Date();
    var rows = d.parts.map(function (p) {
      return [when, clean_(d.grade), clean_(d.nick), clean_(d.exam),
              clean_(p.part), Number(p.score) || 0, Number(p.total) || 0,
              "'" + clean_(d.timeUsed).replace(/^'/, ''), // เก็บเป็นข้อความ ไม่ให้ Sheet แปลงเป็นเวลา
              clean_(p.answers), clean_(d.id), clean_(p.wrong || ''), ''];
    });
    ensureRows_(sh, sh.getLastRow() + rows.length);
    sh.getRange(sh.getLastRow() + 1, 1, rows.length, HEADERS.length).setValues(rows);
    return json_({ ok: true });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    unlock_(lock);
  }
}

/* ---------------- ห้องพักครู (ต้องมีรหัสครู) ---------------- */
function office_(d) {
  var pin = PropertiesService.getScriptProperties().getProperty('TEACHER_PIN');
  if (!pin) return json_({ ok: false, error: 'no-pin' });
  // กันเดารหัส: ผิดเกิน 10 ครั้งใน 15 นาที ล็อกชั่วคราว
  var cache = CacheService.getScriptCache(), fails = Number(cache.get('pinFails') || 0);
  if (fails >= 10) return json_({ ok: false, error: 'locked' });
  if (String(d.pin || '') !== pin) { cache.put('pinFails', String(fails + 1), 900); return json_({ ok: false, error: 'bad-pin' }); }

  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    if (d.op === 'load') {
      var out = { ok: true, scores: readScores_() };
      OFFICE_KEYS.forEach(function (k) { out[k] = readKey_(k); });
      return json_(out);
    }
    if (d.op === 'save') {
      var data = d.data || {};
      Object.keys(data).forEach(function (k) { if (OFFICE_KEYS.indexOf(k) >= 0) writeKey_(k, data[k]); });
      return json_({ ok: true });
    }
    if (d.op === 'score') return json_(updateScore_(d));
    if (d.op === 'deleteScores') return json_(deleteScores_(d.items));
    if (d.op === 'ping') return json_({ ok: true });
    return json_({ ok: false, error: 'unknown op' });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    unlock_(lock);
  }
}

function readScores_() {
  var sh = getSheet_(), n = sh.getLastRow() - 1;
  if (n < 1) return [];
  var v = sh.getRange(2, 1, n, HEADERS.length).getValues();
  return v.map(function (r) {
    return { sentAt: r[0] instanceof Date ? r[0].toISOString() : String(r[0]), grade: String(r[1]), nick: String(r[2]),
      exam: String(r[3]), part: String(r[4]), score: Number(r[5]) || 0, total: Number(r[6]) || 0,
      timeUsed: String(r[7]).replace(/^'/, ''), answers: String(r[8]), id: String(r[9]), wrong: String(r[10] || ''), hidden: !!r[11] };
  }).filter(function (s) { return s.id; });
}

// ซ่อน/เลิกซ่อน หรือแก้ชื่อเล่น (all = แก้ทุกแถวที่ชื่อและชั้นตรงกัน)
function updateScore_(d) {
  var sh = getSheet_(), n = sh.getLastRow() - 1;
  if (n < 1) return { ok: false, error: 'empty' };
  var v = sh.getRange(2, 1, n, HEADERS.length).getValues(), target = null;
  for (var i = 0; i < v.length; i++) if (String(v[i][ID_COL - 1]) === String(d.id)) { target = i; break; }
  if (target === null) return { ok: false, error: 'not found' };
  if (typeof d.hidden === 'boolean') sh.getRange(target + 2, HIDE_COL).setValue(d.hidden ? 'ซ่อน' : '');
  if (d.nick) {
    var oldNick = String(v[target][NICK_COL - 1]), grade = String(v[target][1]), nick = clean_(d.nick);
    for (var j = 0; j < v.length; j++) {
      if (j === target || (d.all && String(v[j][NICK_COL - 1]) === oldNick && String(v[j][1]) === grade)) sh.getRange(j + 2, NICK_COL).setValue(nick);
    }
  }
  return { ok: true };
}

// ลบแถวคะแนนออกจากชีตจริง (กู้จากเว็บไม่ได้) items = [{ id, part }] ต้องตรงทั้งรหัสการส่งและพาร์ต
// เพราะการส่ง 1 ครั้งอาจมีหลายพาร์ต ใช้รหัสเดียวกันแต่คนละแถว
function deleteScores_(items) {
  if (!Array.isArray(items) || !items.length) return { ok: false, error: 'bad request' };
  var want = {}, gone = readKey_(DELETED_KEY) || [], rows = [];
  for (var k = 0; k < items.length; k++) {
    var it = items[k] || {}, id = String(it.id || ''), part = String(it.part == null ? '' : it.part);
    if (!id || !part) return { ok: false, error: 'bad request' }; // ข้อมูลไม่ครบแม้แถวเดียว ไม่ลบอะไรเลย
    want[JSON.stringify([id, part])] = true;
  }
  var sh = getSheet_(), n = sh.getLastRow() - 1;
  if (n < 1) return { ok: true, deleted: 0 };
  var v = sh.getRange(2, 1, n, HEADERS.length).getValues();
  for (var i = 0; i < v.length; i++) {
    var rowId = String(v[i][ID_COL - 1]);
    if (!want[JSON.stringify([rowId, String(v[i][PART_COL - 1])])]) continue;
    rows.push(i + 2);
    if (gone.indexOf(rowId) < 0) gone.push(rowId);
  }
  if (!rows.length) return { ok: true, deleted: 0 }; // ลบไปแล้วจากอีกหน้าจอ
  writeKey_(DELETED_KEY, gone.slice(-DELETED_MAX));
  ensureRows_(sh, sh.getLastRow() + 1); // ชีตไม่ยอมให้ลบแถวข้อมูลจนหมด ต้องมีแถวว่างเหลือ
  // ลบจากล่างขึ้นบน เลขแถวจะได้ไม่เลื่อน แถวที่ติดกันลบทีเดียวเพื่อความเร็ว
  for (var end = rows.length - 1; end >= 0;) {
    var start = end;
    while (start > 0 && rows[start - 1] === rows[start] - 1) start--;
    sh.deleteRows(rows[start], end - start + 1);
    end = start - 1;
  }
  return { ok: true, deleted: rows.length };
}

/* ---------------- เก็บ JSON ในแท็บ Office ---------------- */
function officeSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(OFFICE_SHEET);
  if (!sh) {
    sh = ss.insertSheet(OFFICE_SHEET);
    sh.appendRow(['หัวข้อ', 'ข้อมูล (JSON — ห้องพักครูเป็นคนเขียน ไม่ต้องแก้เอง)']);
    sh.setFrozenRows(1);
  }
  return sh;
}
function findRow_(sh, key) {
  var n = sh.getLastRow() - 1;
  if (n < 1) return 0;
  var keys = sh.getRange(2, 1, n, 1).getValues();
  for (var i = 0; i < keys.length; i++) if (keys[i][0] === key) return i + 2;
  return 0;
}
function readKey_(key) {
  var sh = officeSheet_(), row = findRow_(sh, key);
  if (!row) return null;
  var w = sh.getLastColumn();
  if (w < 2) return null;
  var text = sh.getRange(row, 2, 1, w - 1).getValues()[0].join('');
  try { return text ? JSON.parse(text) : null; } catch (e) { return null; }
}
function writeKey_(key, value) {
  var sh = officeSheet_(), row = findRow_(sh, key) || sh.getLastRow() + 1;
  var text = JSON.stringify(value == null ? null : value), parts = [];
  for (var i = 0; i < text.length; i += CHUNK) parts.push("'" + text.slice(i, i + CHUNK));
  if (!parts.length) parts.push("'null");
  var old = sh.getLastColumn();
  if (old > 1) sh.getRange(row, 2, 1, old - 1).clearContent();
  sh.getRange(row, 1).setValue(key);
  var cells = parts.map(function (p) { return p; });
  sh.getRange(row, 2, 1, cells.length).setValues([cells]);
}

/* ---------------- เครื่องมือ ---------------- */
// เขียนลงชีตให้เสร็จก่อนปล่อย lock ไม่เช่นนั้นคำขอถัดไปอาจอ่านเลขแถวเก่าแล้วลบผิดแถว
// ถ้าเขียนไม่สำเร็จจะ throw ออกไป เว็บจะถือว่าบันทึกไม่สำเร็จและลองใหม่ได้
function unlock_(lock) {
  try { SpreadsheetApp.flush(); } finally { lock.releaseLock(); }
}
function getSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
  if (sh.getLastRow() === 0) { sh.appendRow(HEADERS); sh.setFrozenRows(1); }
  // ชีตเก่าที่มีคอลัมน์น้อยกว่า: เติมหัวคอลัมน์ใหม่ให้อัตโนมัติ
  if (sh.getLastColumn() < HEADERS.length) sh.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
  sh.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold');
  return sh;
}

// เพิ่มแถวว่างท้ายชีตเมื่อไม่พอ (การลบแถวทำให้ชีตสั้นลงเรื่อยๆ)
function ensureRows_(sh, need) {
  var max = sh.getMaxRows();
  if (need > max) sh.insertRowsAfter(max, need - max + 200);
}

// ตัดความยาว และกันข้อความที่ขึ้นต้นด้วย = + - @ ไม่ให้กลายเป็นสูตร
function clean_(v) {
  var s = String(v == null ? '' : v).slice(0, 45000);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
