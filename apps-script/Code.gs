/**
 * วางโค้ดนี้ใน Apps Script ของ Google Sheet (ส่วนขยาย > Apps Script)
 * แล้ว Deploy เป็น Web App: Execute as = Me, Who has access = Anyone
 */
var SHEET_NAME = 'Scores';
var HEADERS = ['เวลาส่ง', 'ระดับชั้น', 'ชื่อเล่น', 'ชุดข้อสอบ', 'พาร์ต', 'คะแนน', 'เต็ม', 'เวลาที่ใช้', 'คำตอบรายข้อ', 'รหัสการส่ง', 'ข้อที่ผิด (คำตอบเด็ก → เฉลย)'];
var ID_COL = 10; // คอลัมน์รหัสการส่ง

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    var d = JSON.parse(e.postData.contents);
    if (!d || !d.exam || !Array.isArray(d.parts) || !d.parts.length) throw new Error('bad payload');

    var sh = getSheet_();
    // กันส่งซ้ำ: ถ้ารหัสการส่งนี้มีแล้ว ไม่ต้องเขียนอีก
    if (d.id && sh.getLastRow() > 1) {
      var ids = sh.getRange(2, ID_COL, sh.getLastRow() - 1, 1).getValues();
      for (var i = 0; i < ids.length; i++) if (ids[i][0] === d.id) return json_({ ok: true, duplicate: true });
    }

    var when = d.sentAt ? new Date(d.sentAt) : new Date();
    if (isNaN(when)) when = new Date();
    var rows = d.parts.map(function (p) {
      return [when, clean_(d.grade), clean_(d.nick), clean_(d.exam),
              clean_(p.part), Number(p.score) || 0, Number(p.total) || 0, "'" + clean_(d.timeUsed).replace(/^'/, ''),  // เก็บเป็นข้อความ ไม่ให้ Sheet แปลงเป็นเวลา
              clean_(p.answers), clean_(d.id), clean_(p.wrong || '')];
    });
    sh.getRange(sh.getLastRow() + 1, 1, rows.length, HEADERS.length).setValues(rows);
    return json_({ ok: true });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

// เปิด URL ในเบราว์เซอร์เพื่อเช็คว่า deploy แล้วใช้ได้
function doGet() {
  return json_({ ok: true, message: 'exam-site score API is running' });
}

function getSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
  if (sh.getLastRow() === 0) {
    sh.appendRow(HEADERS);
    sh.setFrozenRows(1);
  }
  // ชีตเก่าที่มี 10 คอลัมน์: เติมหัวคอลัมน์ใหม่ให้อัตโนมัติ
  if (sh.getLastColumn() < HEADERS.length) sh.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
  sh.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold');
  return sh;
}

// ตัดความยาว และกันข้อความที่ขึ้นต้นด้วย = + - @ ไม่ให้กลายเป็นสูตร
function clean_(v) {
  var s = String(v == null ? '' : v).slice(0, 45000);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
