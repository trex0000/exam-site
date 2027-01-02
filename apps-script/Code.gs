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
// แท็บรายชื่อนักเรียน: ครูแก้ในชีตหรือวางจาก Excel ได้เลย (ช่อง "รหัส" ระบบเติมให้เอง)
// ถ้าแท็บนี้ยังไม่มีชื่อ เว็บจะให้พิมพ์ชื่อเองแบบเดิม มีชื่อแรกเมื่อไรเด็กต้องเลือกจากรายการ
var ROSTER_SHEET = 'รายชื่อ';
var ROSTER_HEADERS = ['ระดับชั้น', 'ชื่อเล่น', 'ชื่ออังกฤษ', 'อีโมจิ', 'รหัส (ระบบเติมเอง)'];
var ROSTER_GRADES = ['ป.6', 'ม.1', 'ม.2', 'ม.3', 'ม.4', 'ม.5', 'ม.6'];
var ROSTER_IDS = 'rosterIds';
var UNLISTED = 'ซ่อน (ชื่อไม่อยู่ในรายชื่อ)'; // ค่าในช่อง "ซ่อน" ของคะแนนที่ส่งมาด้วยชื่อนอกรายการ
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
    .addItem('เปิดแท็บรายชื่อนักเรียน', 'openRoster')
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

function openRoster() { SpreadsheetApp.getActiveSpreadsheet().setActiveSheet(rosterSheet_()); }

/* ---------------- รับข้อมูลจากเว็บ ---------------- */
function doPost(e) {
  var d;
  try { d = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, error: 'bad json' }); }
  if (d && d.action === 'office') return office_(d);
  if (d && d.action === 'live') return json_(saveLive_(d));
  if (d && d.action === 'rex') return json_(rex_(d)); // กล่อง Rex อยู่ในไฟล์ RexBox
  return saveScore_(d);
}

// ข้อมูลสาธารณะสำหรับหน้าเด็ก: รายชื่อนักเรียน (ชั้น ชื่อเล่น ชื่ออังกฤษ อีโมจิ) และโจทย์ที่ครูแก้/ซ่อน/เพิ่ม
// strict = true: เด็กต้องเลือกชื่อจากรายการเท่านั้น
function doGet(e) {
  var action = e && e.parameter && e.parameter.action;
  if (action === 'public') {
    var list = readRoster_().list, strict = list.length > 0, students = strict ? list : readKey_('students') || [];
    return json_({ ok: true,
      roster: students.map(function (s) { return { nick: s.nick, grade: s.grade, en: s.en || '', emoji: s.emoji || '' }; }),
      strict: strict,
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
    // ชื่อที่ไม่อยู่ในแท็บรายชื่อ: เก็บคะแนนไว้แต่ซ่อน ครูกดเลิกซ่อนหรือย้ายไปให้นักเรียนที่ถูกคนได้
    var roster = readRoster_().list, who = rosterKey_(d.grade, d.nick);
    var listed = !roster.length || roster.some(function (s) { return rosterKey_(s.grade, s.nick) === who; });
    var rows = d.parts.map(function (p) {
      return [when, clean_(d.grade), clean_(d.nick), clean_(d.exam),
              clean_(p.part), Number(p.score) || 0, Number(p.total) || 0,
              "'" + clean_(d.timeUsed).replace(/^'/, ''), // เก็บเป็นข้อความ ไม่ให้ Sheet แปลงเป็นเวลา
              clean_(p.answers), clean_(d.id), clean_(p.wrong || ''), listed ? '' : UNLISTED];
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
  if (d.op === 'live') return json_(readLive_()); // ไม่แตะชีตคะแนน จึงไม่ต้องรอคิวกับการส่งคะแนน

  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    if (d.op === 'load') {
      var out = { ok: true, scores: readScores_() };
      OFFICE_KEYS.forEach(function (k) { out[k] = readKey_(k); });
      var ro = fillIds_();
      out.rosterTab = true; out.rosterOn = ro.list.length > 0; out.rosterSkipped = ro.skipped;
      if (out.rosterOn) out.students = plainRoster_(ro.list);
      return json_(out);
    }
    if (d.op === 'save') {
      var data = d.data || {};
      if (data.students && readRoster_().list.length) delete data.students; // รายชื่อจริงอยู่ในแท็บรายชื่อแล้ว ไม่ให้หน้าเว็บรุ่นเก่าเขียนทับ
      Object.keys(data).forEach(function (k) { if (OFFICE_KEYS.indexOf(k) >= 0) writeKey_(k, data[k]); });
      return json_({ ok: true });
    }
    if (d.op === 'score') return json_(updateScore_(d));
    if (d.op === 'student') return json_(editStudent_(d));
    if (d.op === 'deleteScores') return json_(deleteScores_(d.items));
    if (d.op === 'rex') return json_(rexTeacher_());
    if (d.op === 'ping') return json_({ ok: true });
    return json_({ ok: false, error: 'unknown op' });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    unlock_(lock);
  }
}

/* ---------------- ดูสด: ความคืบหน้าระหว่างสอบ ----------------
 * เก็บชั่วคราวใน CacheService คนละช่องต่อนักเรียน 1 คน ไม่เขียนลงชีต ไม่ใช้ lock จึงไม่กวนการส่งคะแนน
 * ข้อมูลอาจหายก่อนเวลาได้ (ข้อจำกัดของ CacheService) คะแนนจริงมาจาก saveScore_ เท่านั้น */
var LIVE_KEEP = 3600, LIVE_DONE_KEEP = 1800, LIVE_NAMES = 'live.names'; // วินาที
function liveKey_(who) {
  return 'live.' + Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, who, Utilities.Charset.UTF_8));
}
// รายชื่อที่ดูสดได้ จำไว้ 2 นาที ไม่ต้องเปิดชีตทุกครั้งที่เด็กส่งความคืบหน้า
function liveNames_(cache) {
  var saved = cache.get(LIVE_NAMES);
  if (saved) return JSON.parse(saved);
  var names = readRoster_().list.map(function (s) { return rosterKey_(s.grade, s.nick); });
  cache.put(LIVE_NAMES, JSON.stringify(names), 120);
  return names;
}
function liveNum_(v, max) { v = Math.floor(Number(v)); return v > 0 ? Math.min(v, max) : 0; }
function saveLive_(d) {
  try {
    var cache = CacheService.getScriptCache(), who = rosterKey_(d.grade, d.nick);
    if (liveNames_(cache).indexOf(who) < 0) return { ok: true, live: false }; // รับเฉพาะคนในรายชื่อ
    var key = liveKey_(who), run = String(d.run || '').slice(0, 40), seq = liveNum_(d.seq, 1e9);
    var old = JSON.parse(cache.get(key) || 'null');
    if (old && old.run === run && old.seq >= seq) return { ok: true, live: true }; // มาถึงช้ากว่าอันใหม่ ไม่เขียนทับ
    cache.put(key, JSON.stringify({
      run: run, seq: seq, at: Date.now(), grade: rosterGrade_(d.grade), nick: rosterText_(d.nick).slice(0, 30),
      exam: String(d.exam || '').slice(0, 200), part: String(d.part || '').slice(0, 100),
      total: liveNum_(d.total, 1000), cur: liveNum_(d.cur, 1000), secs: liveNum_(d.secs, 1e6), limit: liveNum_(d.limit, 1e6), extra: liveNum_(d.extra, 1e4),
      words: d.words == null ? null : liveNum_(d.words, 1e4), answers: String(d.answers || '').slice(0, 20000), done: d.done === true,
      curId: String(d.curId || '').slice(0, 60), away: d.away === true // ข้อที่เปิดอยู่ · เด็กออกจากหน้าสอบ
    }), d.done === true ? LIVE_DONE_KEEP : LIVE_KEEP);
    return { ok: true, live: true };
  } catch (err) { return { ok: false, error: String(err) }; }
}
function readLive_() {
  try {
    var cache = CacheService.getScriptCache(), names = liveNames_(cache), list = [];
    var got = names.length ? cache.getAll(names.map(liveKey_)) : {}, now = Date.now();
    Object.keys(got).forEach(function (k) {
      try { var s = JSON.parse(got[k]); s.age = Math.max(0, Math.round((now - s.at) / 1000)); list.push(s); } catch (e) { /* ข้ามช่องที่เสีย */ }
    });
    return { ok: true, list: list, rosterOn: names.length > 0 };
  } catch (err) { return { ok: false, error: String(err) }; }
}

function readScores_() {
  var sh = getSheet_(), n = sh.getLastRow() - 1;
  if (n < 1) return [];
  var v = sh.getRange(2, 1, n, HEADERS.length).getValues();
  return v.map(function (r) {
    return { sentAt: r[0] instanceof Date ? r[0].toISOString() : String(r[0]), grade: String(r[1]), nick: String(r[2]),
      exam: String(r[3]), part: String(r[4]), score: Number(r[5]) || 0, total: Number(r[6]) || 0,
      timeUsed: String(r[7]).replace(/^'/, ''), answers: String(r[8]), id: String(r[9]), wrong: String(r[10] || ''), hidden: !!r[11], unlisted: r[11] === UNLISTED };
  }).filter(function (s) { return s.id; });
}

// ซ่อน/เลิกซ่อน หรือแก้ชื่อเล่น (all = แก้ทุกแถวที่ชื่อและชั้นตรงกัน)
// ส่ง grade มาด้วย = ย้ายคะแนนไปให้นักเรียนในรายชื่อ และเลิกซ่อนแถวที่ซ่อนเพราะชื่อไม่อยู่ในรายชื่อ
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
      if (j === target || (d.all && String(v[j][NICK_COL - 1]) === oldNick && String(v[j][1]) === grade)) {
        sh.getRange(j + 2, NICK_COL).setValue(nick);
        if (d.grade) {
          sh.getRange(j + 2, NICK_COL - 1).setValue(clean_(d.grade));
          if (v[j][HIDE_COL - 1] === UNLISTED) sh.getRange(j + 2, HIDE_COL).setValue('');
        }
      }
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

/* ---------------- รายชื่อนักเรียน (แท็บ "รายชื่อ") ---------------- */
function rosterSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), sh = ss.getSheetByName(ROSTER_SHEET);
  if (!sh) {
    sh = ss.insertSheet(ROSTER_SHEET);
    sh.getRange(1, 1, 1, ROSTER_HEADERS.length).setValues([ROSTER_HEADERS]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  if (sh.getMaxColumns() < ROSTER_HEADERS.length) sh.insertColumnsAfter(sh.getMaxColumns(), ROSTER_HEADERS.length - sh.getMaxColumns());
  return sh;
}
function rosterText_(v) { return String(v == null ? '' : v).replace(/^'/, '').replace(/\s+/g, ' ').trim(); }
// "ป6" "ป. 6" "ม 2" ให้เป็น "ป.6" "ม.2"
function rosterGrade_(v) { return rosterText_(v).replace(/^([ปม])[.\s]*(\d)$/, '$1.$2'); }
function rosterKey_(grade, nick) { return rosterGrade_(grade) + '|' + rosterText_(nick).toLowerCase(); }
// อ่านแท็บรายชื่อ ข้ามแถวที่ชั้นไม่อยู่ในรายการ ไม่มีชื่อ หรือซ้ำกันในชั้นเดียวกัน (skipped = จำนวนแถวที่ข้าม)
function readRoster_() {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ROSTER_SHEET), out = { list: [], skipped: 0 };
  if (!sh || sh.getLastRow() < 2) return out;
  // ชีตที่นำเข้าจาก Excel อาจมีไม่ครบ 5 คอลัมน์
  var v = sh.getRange(2, 1, sh.getLastRow() - 1, Math.min(ROSTER_HEADERS.length, sh.getMaxColumns())).getValues(), seen = {};
  v.forEach(function (r, i) {
    var s = { grade: rosterGrade_(r[0]), nick: rosterText_(r[1]), en: rosterText_(r[2]), emoji: rosterText_(r[3]), id: rosterText_(r[4]), row: i + 2 };
    if (!s.grade && !s.nick) return;
    var k = rosterKey_(s.grade, s.nick);
    if (!s.nick || ROSTER_GRADES.indexOf(s.grade) < 0 || seen[k]) { out.skipped++; return; }
    seen[k] = true; out.list.push(s);
  });
  return out;
}
function plainRoster_(list) { return list.map(function (s) { return { id: s.id, nick: s.nick, grade: s.grade, en: s.en, emoji: s.emoji }; }); }
// เติมและตรวจรหัส โดยยึดชื่อ+ชั้นเป็นหลัก: ครูวางรายชื่อใหม่คนละลำดับหรือเรียงแถวใหม่ รหัสจะกลับไปหาคนเดิม
// คาบสอนและการเช็กชื่อจึงไม่ชี้ผิดคน (จำคู่ชื่อกับรหัสไว้ในแท็บ Office หัวข้อ rosterIds)
function fillIds_() {
  var ro = readRoster_(); if (!ro.list.length) return ro;
  var saved = readKey_(ROSTER_IDS), known = saved || {}, nameOf = {}, here = {}, used = {}, next = {}, sh = null;
  if (!saved) (readKey_('students') || []).forEach(function (s) { known[rosterKey_(s.grade, s.nick)] = String(s.id); });
  Object.keys(known).forEach(function (k) { nameOf[known[k]] = k; });
  ro.list.forEach(function (s) { s.key = rosterKey_(s.grade, s.nick); here[s.key] = true; });
  var want = ro.list.map(function (s) {
    var id = known[s.key];
    if (id && !used[id]) { used[id] = true; return id; }
    return '';
  });
  ro.list.forEach(function (s, i) {
    var id = want[i];
    // ชื่อใหม่ในแถวที่มีรหัส: ใช้รหัสเดิมต่อเมื่อเจ้าของเดิมไม่อยู่ในรายชื่อแล้ว (ครูแก้ชื่อในชีต)
    if (!id && s.id && !used[s.id] && !here[nameOf[s.id]]) id = s.id;
    if (!id) id = Utilities.getUuid().slice(0, 8);
    used[id] = true; next[s.key] = id;
    if (s.id === id) return;
    s.id = id; sh = sh || rosterSheet_();
    sh.getRange(s.row, 5).setValue("'" + id);
  });
  if (JSON.stringify(next) !== JSON.stringify(saved)) writeKey_(ROSTER_IDS, next);
  return ro;
}
// เพิ่ม แก้ ลบ จากห้องพักครู d = { mode: add|edit|delete, student: { id, grade, nick, en, emoji }, was: { grade, nick } }
// was = ชื่อและชั้นที่ครูเห็นบนจอ ถ้าไม่ตรงกับแถวจริงแล้วจะไม่แก้อะไร กันแก้หรือลบผิดคน
function editStudent_(d) {
  var sh = rosterSheet_(), ro = fillIds_(), s = d.student || {};
  // แท็บว่าง = ยังไม่เปิดใช้ ให้ครูวางรายชื่อในชีตก่อน ไม่อย่างนั้นเพิ่มชื่อเดียวแล้วนักเรียนคนอื่นจะเริ่มทำข้อสอบไม่ได้
  if (!ro.list.length) return { ok: false, error: 'roster-empty' };
  var grade = rosterGrade_(s.grade), nick = rosterText_(s.nick).slice(0, 30), k = rosterKey_(grade, nick);
  var now = ro.list.filter(function (x) { return x.id === String(s.id || ''); })[0];
  if (d.mode !== 'add' && (!now || !d.was || rosterKey_(d.was.grade, d.was.nick) !== rosterKey_(now.grade, now.nick))) return { ok: false, error: 'student-gone' };
  if (d.mode === 'delete') {
    if (ro.list.length < 2) return { ok: false, error: 'last-student' }; // แท็บว่าง = เด็กพิมพ์ชื่อเองได้อีก
    ensureRows_(sh, sh.getLastRow() + 1);
    sh.deleteRow(now.row);
  } else if (d.mode === 'add' || d.mode === 'edit') {
    if (!nick || ROSTER_GRADES.indexOf(grade) < 0) return { ok: false, error: 'bad request' };
    if (ro.list.some(function (x) { return x !== now && rosterKey_(x.grade, x.nick) === k; })) return { ok: false, error: 'dup-student' };
    var row = now ? now.row : sh.getLastRow() + 1, id = now ? now.id : Utilities.getUuid().slice(0, 8);
    ensureRows_(sh, row);
    sh.getRange(row, 1, 1, 5).setValues([[grade, clean_(nick), clean_(rosterText_(s.en).slice(0, 30)), clean_(rosterText_(s.emoji).slice(0, 16)), "'" + id]]);
    // คะแนนเดิมตามไปอยู่กับชื่อและชั้นใหม่
    if (now && (now.grade !== grade || now.nick !== nick)) moveScores_(now, grade, nick);
    showUnlisted_(k);
  } else return { ok: false, error: 'bad request' };
  SpreadsheetApp.flush();
  if (d.mode === 'edit') { // จำว่ารหัสนี้เป็นชื่อใหม่แล้ว
    var ids = readKey_(ROSTER_IDS) || {}; delete ids[rosterKey_(now.grade, now.nick)]; ids[k] = now.id; writeKey_(ROSTER_IDS, ids);
  }
  var after = fillIds_();
  return { ok: true, students: plainRoster_(after.list), skipped: after.skipped };
}
// เพิ่มชื่อที่เคยส่งคะแนนมาก่อนมีในรายชื่อ: เลิกซ่อนคะแนนพวกนั้น
function showUnlisted_(k) {
  var sh = getSheet_(), n = sh.getLastRow() - 1;
  if (n < 1) return;
  sh.getRange(2, 1, n, HEADERS.length).getValues().forEach(function (r, i) {
    if (r[HIDE_COL - 1] === UNLISTED && rosterKey_(r[1], r[2]) === k) sh.getRange(i + 2, HIDE_COL).setValue('');
  });
}
function moveScores_(from, grade, nick) {
  var sh = getSheet_(), n = sh.getLastRow() - 1, k = rosterKey_(from.grade, from.nick);
  if (n < 1) return;
  sh.getRange(2, 2, n, 2).getValues().forEach(function (r, i) {
    if (rosterKey_(r[0], r[1]) === k) sh.getRange(i + 2, 2, 1, 2).setValues([[grade, clean_(nick)]]);
  });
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
