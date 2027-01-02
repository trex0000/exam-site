/* teacher.js — ห้องพักครู (ตัวอย่างหน้าตา: ใช้ข้อมูลสมมติ เก็บใน localStorage)
   เวอร์ชันจริงจะอ่าน/เขียนผ่าน Apps Script แทนฟังก์ชัน load()/save() */
(function () {
  'use strict';
  var KEY = 'office.demo.v2';
  var DAYS = ['จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์', 'อาทิตย์'];
  var DAYS_S = ['จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.', 'อา.'];
  var MONTHS = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
  var NOTE_COLORS = [['เหลือง', '#fbe7a1'], ['ชมพู', '#f8cfd8'], ['ฟ้า', '#cfe3f6'], ['เขียว', '#d4ecd2'], ['ม่วง', '#e2d6f1']];
  var WB_COLORS = [['น้ำเงิน', '#1f3a5c'], ['แดง', '#d64535'], ['เขียว', '#2e8b57'], ['ทอง', '#b8892c'], ['ดำ', '#222222']];
  var PART_NAMES = { 'vocabulary': 'Vocabulary', 'grammar': 'Grammar', 'conversation': 'Conversation', 'cloze': 'Cloze Test', 'error': 'Error Identification', 'reading': 'Reading Comprehension', 'question-response': 'Question–Response', 'text-completion': 'Text Completion', 'paragraph-organization': 'Paragraph Organization', 'writing': 'Writing' };
  // ชุดที่ทำรวดเดียวทุกพาร์ต (full:true ใน exams/index.json) ส่งคะแนนด้วยชื่อนี้ ต้องตรงกับ PARTS.full ใน app.js
  var FULL_NAME = 'ข้อสอบเต็มชุด';
  var BANKS = [['p6', 'ป.6'], ['m2', 'ม.2'], ['m4', 'ม.4'], ['m5', 'ม.5'], ['m6', 'ม.6'],
    // ข้อสอบเข้า: [รหัสคลัง, ชื่อชุด, หัวข้อ, true ถ้าเป็นข้อสอบเต็มชุด] ชื่อชุดต้องตรงกับ label ใน exams/index.json
    ['m1-suankularb', 'สวนกุหลาบ', 'ข้อสอบเข้า ม.1'], ['m1-samsen', 'สามเสน', 'ข้อสอบเข้า ม.1'], ['m1-bodin', 'บดินทรเดชา', 'ข้อสอบเข้า ม.1'],
    ['m1-satriwit', 'สตรีวิทยา', 'ข้อสอบเข้า ม.1'], ['m1-prasarnmit', 'สาธิต ประสานมิตร', 'ข้อสอบเข้า ม.1'], ['m1-sirindhorn', 'สิรินธร สุรินทร์', 'ข้อสอบเข้า ม.1'],
    ['entrance-m4', 'สอบเข้า ม.4', 'ข้อสอบเข้า ม.4'], ['triam-m4', 'เตรียมอุดม ม.4 (ทดลอง)', 'ข้อสอบเข้า ม.4', true], ['tgat1-mock1', 'TGAT1 เสมือนจริง 1', 'ข้อสอบเข้ามหาวิทยาลัย', true], ['tgat1-mock2', 'TGAT1 เสมือนจริง 2', 'ข้อสอบเข้ามหาวิทยาลัย', true],
    ['tgat1', 'TGAT1', 'ข้อสอบเข้ามหาวิทยาลัย'], ['alevel-mock1', 'A-Level เสมือนจริง 1', 'ข้อสอบเข้ามหาวิทยาลัย', true], ['alevel-mock2', 'A-Level เสมือนจริง 2', 'ข้อสอบเข้ามหาวิทยาลัย', true],
    ['alevel', 'A-Level', 'ข้อสอบเข้ามหาวิทยาลัย']];
  // ชุดข้อสอบเข้าของแถวคะแนนนี้ (คืนค่า undefined ถ้าเป็นชุดฝึกตามชั้น)
  function fieldBank(s) { var b = labelBank(s); return b && b[2] ? b : undefined; }
  // ชื่อชุดที่ขึ้นต้นเหมือนกัน (เช่น TGAT1 กับ TGAT1 เสมือนจริง 1) ใช้ชื่อที่ยาวที่สุดที่ตรง
  function labelBank(s) { return BANKS.filter(function (b) { return String(s.exam).indexOf(b[1] + ' ') === 0; }).sort(function (a, b) { return b[1].length - a[1].length; })[0]; }
  // ชุดข้อสอบเข้ามีชื่อพาร์ตซ้ำกับชุดฝึกตามชั้น จึงแสดงชื่อสนามกำกับ
  function setName(s) { return fieldBank(s) ? s.exam : s.part; }

  // ชั้นที่เลือกได้ในรายชื่อ (ต้องตรงกับ grades ใน exams/index.json และ ROSTER_GRADES ใน Code.gs)
  var GRADES = ['ป.6', 'ม.1', 'ม.2', 'ม.3', 'ม.4', 'ม.5', 'ม.6'];

  var db, page = 'desk';
  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  // ไอคอนเส้นจาก ui.js นำหน้าข้อความ (text ว่าง = ไอคอนอย่างเดียว)
  function withIcon(node, name, text) { node.textContent = text || ''; node.insertBefore(window.uiIcon(name), node.firstChild); return node; }
  function uid() { return Math.random().toString(36).slice(2, 9); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function dayIdx(d) { return (d.getDay() + 6) % 7; } // จันทร์ = 0
  function thDate(d) { return DAYS[dayIdx(d)] + 'ที่ ' + d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + (d.getFullYear() + 543); }
  var MONTHS_S = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  function shortDate(s) { var d = new Date(s); return d.getDate() + ' ' + MONTHS_S[d.getMonth()] + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function toast(msg) {
    var t = $('toast'); t.textContent = msg; t.hidden = false;
    t.classList.remove('show'); void t.offsetWidth; t.classList.add('show');
    clearTimeout(toast.h); toast.h = setTimeout(function () { t.hidden = true; }, 2400);
  }

  /* ---------- ข้อมูลสมมติ ---------- */
  function seed() {
    var r = 7; function rnd() { r = (r * 9301 + 49297) % 233280; return r / 233280; }
    var students = [['ต้นข้าว', 'ม.2'], ['ใบเตย', 'ม.2'], ['ภูมิ', 'ม.2'], ['มิว', 'ป.6'], ['ข้าวหอม', 'ป.6'], ['ปลื้ม', 'ป.6'], ['ฟ้า', 'ม.6'], ['ไอซ์', 'ม.6'], ['บีม', 'ม.4'], ['น้ำหวาน', 'ม.5']]
      .map(function (s, i) { return { id: uid(), nick: s[0], grade: s[1], en: ['Tonkhao', 'Baitoey', 'Phum', 'Mew', 'Khaohom', 'Pluem', 'Fah', 'Ice', 'Beam', 'Namwan'][i], emoji: ['🌾', '🍃', '⛰️', '🐱', '🍚', '😄', '☁️', '🧊', '💡', '🍯'][i] }; });
    var sets = { 'ป.6': ['vocabulary', 'grammar', 'cloze', 'error'], 'ม.2': ['vocabulary', 'reading', 'grammar'], 'ม.4': ['grammar', 'reading'], 'ม.5': ['reading', 'error'], 'ม.6': ['reading', 'text-completion', 'paragraph-organization'] };
    var scores = [], now = Date.now();
    students.forEach(function (s, si) {
      var base = 14 + Math.floor(rnd() * 9), n = 3 + Math.floor(rnd() * 5);
      for (var k = 0; k < n; k++) {
        var part = sets[s.grade][Math.floor(rnd() * sets[s.grade].length)];
        var sc = Math.max(6, Math.min(30, Math.round(base + k * 1.6 + (rnd() - .5) * 6)));
        var mins = 12 + Math.floor(rnd() * 25);
        var ans = []; var wr = []; for (var q = 1; q <= 30; q++) { var ok = rnd() < sc / 30; var ch = 'ABCD'[Math.floor(rnd() * 4)]; ans.push(q + ':' + ch + (ok ? ' ✓' : ' ✗')); if (!ok) wr.push('ข้อ ' + q + ' ตอบ ' + ch + ') ตัวเลือกที่เด็กเลือก → เฉลย ' + 'ABCD'[('ABCD'.indexOf(ch) + 1) % 4] + ') คำตอบที่ถูก'); }
        scores.push({ id: uid(), sentAt: new Date(now - ((n - k) * 3.2 + si * .3) * 86400000 - rnd() * 36e5).toISOString(), grade: s.grade, nick: s.nick,
          exam: s.grade + ' ' + PART_NAMES[part], part: PART_NAMES[part], score: sc, total: 30, timeUsed: pad(mins) + ':' + pad(Math.floor(rnd() * 60)) + (rnd() > .85 ? ' (ขอเพิ่ม +5 นาที)' : ''), answers: ans.join(' | '), wrong: wr.join(' ; '), hidden: false });
      }
    });
    scores.push({ id: uid(), sentAt: new Date(now - 2 * 36e5).toISOString(), grade: 'ม.2', nick: 'ทดสอบ', exam: 'ม.2 Reading Comprehension', part: 'Reading Comprehension', score: 29, total: 30, timeUsed: '03:12', answers: '', hidden: false });
    scores.sort(function (a, b) { return b.sentAt < a.sentAt ? -1 : 1; });
    var byGrade = function (g) { return students.filter(function (s) { return s.grade === g; }).map(function (s) { return s.id; }); };
    var today = new Date();
    var due = function (d) { var x = new Date(today); x.setDate(x.getDate() + d); return ymd(x); };
    return {
      students: students, scores: scores,
      classes: [
        { id: uid(), name: 'ม.2 กลุ่ม A', topic: 'Present Perfect vs Past Simple', type: 'group', day: 1, start: '17:00', end: '18:30', grade: 'ม.2', students: byGrade('ม.2') },
        { id: uid(), name: 'ป.6 เตรียมสอบเข้า ม.1', topic: 'Cloze Test เทคนิคเดาคำ', type: 'group', day: 3, start: '17:00', end: '18:30', grade: 'ป.6', students: byGrade('ป.6') },
        { id: uid(), name: 'ม.6 TGAT', topic: 'Text Completion', type: 'group', day: 5, start: '09:00', end: '11:00', grade: 'ม.6', students: byGrade('ม.6') },
        { id: uid(), name: 'บีม (ม.4)', type: 'one', day: 2, start: '18:00', end: '19:00', grade: 'ม.4', students: byGrade('ม.4') },
        { id: uid(), name: 'น้ำหวาน (ม.5)', type: 'one', day: 5, start: '13:00', end: '14:30', grade: 'ม.5', students: byGrade('ม.5') },
        { id: uid(), name: 'ฟ้า (ม.6) ติวเข้ม', topic: 'Reading: main idea', type: 'one', day: dayIdx(today), start: '16:00', end: '17:00', grade: 'ม.6', students: byGrade('ม.6').slice(0, 1) }
      ],
      attendance: {},
      todos: [
        { id: uid(), text: 'ตรวจคะแนน Cloze Test ของ ป.6', due: due(0), done: false },
        { id: uid(), text: 'เตรียมชีต Reading ม.2 บทที่ 3', due: due(2), done: false },
        { id: uid(), text: 'โทรคุยผู้ปกครองน้องภูมิ', due: due(5), done: false },
        { id: uid(), text: 'สร้างชีต Google Sheet เก็บคะแนน', due: '', done: true }
      ],
      notes: [
        { id: uid(), color: '#fbe7a1', text: 'ม.2 ยังสับสน present perfect vs past simple\nสัปดาห์หน้าทบทวน', x: 16, y: 16 },
        { id: uid(), color: '#cfe3f6', text: 'ไอเดีย: เกมทายคำศัพท์ 5 นาทีก่อนเริ่มคาบ', x: 250, y: 34 },
        { id: uid(), color: '#f8cfd8', text: 'ซื้อปากกาไวต์บอร์ดเพิ่ม 🖊️', x: 484, y: 12 }
      ],
      wb: { pages: [''], cur: 0 }, gcal: false, announce: '', edits: {}
    };
  }
  /* ---------- ที่เก็บข้อมูล: Google Sheet (ของจริง) หรือ localStorage (โหมดตัวอย่าง) ---------- */
  var api = window.examApi;
  var LIVE = !!(api && api.hasBackend) && !window.__officeDemo && !/[?&]demo=1/.test(location.search);
  var pin = '', sent = {}, saveTimer = null;
  // แท็บ "รายชื่อ" ในชีต: tab = หลังบ้านรุ่นใหม่แล้ว, on = มีชื่อในแท็บ (เด็กต้องเลือกจากรายการ), skipped = แถวที่ใช้ไม่ได้
  var rosterTab = { tab: false, on: false, skipped: 0 };
  var SAVE_KEYS = ['students', 'classes', 'todos', 'notes', 'topics', 'attendance', 'lessonNotes', 'settings', 'edits', 'wb'];
  function blank() {
    return { students: [], scores: [], classes: [], attendance: {}, todos: [], notes: [], topics: {}, lessonNotes: {},
      wb: { pages: [''], cur: 0 }, gcal: false, announce: '', extraLimit: 'ไม่จำกัด', edits: {} };
  }
  function load() {
    if (LIVE) { db = blank(); return; }
    try { db = JSON.parse(localStorage.getItem(KEY)); } catch (e) { db = null; }
    if (!db) { db = seed(); save(); }
    if (!db.fullDemo) { db.fullDemo = true; db.scores.push(demoFull()); db.scores.sort(function (a, b) { return b.sentAt < a.sentAt ? -1 : 1; }); save(); }
  }
  // ใส่โจทย์จริงให้แถวสมมติ จะได้ลองกดดูรายข้อได้: แถวเว้นแถวเป็นแบบใหม่ (มีรหัสข้อ ลำดับสุ่ม) กับแบบเก่า คะแนนนับจากข้อที่ถูกจริง
  function demoAnswers() {
    if (LIVE || db.realDemo) return;
    var rows = db.scores.filter(function (s) { return s.answers && sourceOf(s); });
    Promise.all(uniq(rows.map(function (s) { return sourceOf(s).level; })).map(fetchBank)).then(function () {
      rows.forEach(function (s, i) {
        var src = sourceOf(s), full = src.part === 'full', qs = bankRaw[src.level].questions, old = readAnswers(s), wr = [];
        var ids = oldOrder(src.level, src.part, old.length), fresh = full || i % 2 === 0;
        if (fresh && !full) ids = ids.map(function (_, k) { return ids[(k + 10) % ids.length]; });
        var ans = old.map(function (a, k) {
          var q = qs.filter(function (x) { return x.id === ids[k]; })[0], tail = fresh && q ? ' #' + q.id : '';
          if (!q || q.type === 'writing') return a.no + ':' + a.ans + tail + ' ' + a.mark;
          var pick = a.mark === '✓' ? q.answer : (q.answer + 1 + k % 3) % 4, key = function (n) { return q.part === 'paragraph-organization' ? String(n + 1) : 'ABCD'[n]; };
          if (a.mark === '✗') wr.push('ข้อ ' + a.no + ' ตอบ ' + key(pick) + ') ' + q.choices[pick] + ' → เฉลย ' + key(q.answer) + ') ' + q.choices[q.answer]);
          return a.no + ':' + key(pick) + tail + ' ' + a.mark;
        });
        var was = (s.wrong || '').split(' ; '), right = ans.filter(function (x) { return /✓$/.test(x); }).length;
        s.answers = ans.join(' | '); s.score = right;
        s.wrong = was.filter(function (w) { return /^คะแนนรายพาร์ต /.test(w); }).concat(wr, was.filter(function (w) { return /^Writing \(/.test(w); })).join(' ; ');
      });
      db.realDemo = true; save(); if (page === 'scores') renderScores();
    }).catch(function () { /* โหลดคลังไม่ได้ ใช้แถวสมมติเดิม */ });
  }
  // แถวตัวอย่างของข้อสอบเต็มชุดที่มีข้อเขียน (ข้อมูลสมมติ)
  function demoFull() {
    var parts = [['Conversation', 10], ['Reading', 15], ['Vocabulary', 12], ['Grammar', 13]], miss = { 4: 'B', 9: 'D', 13: 'A', 17: 'C', 22: 'B', 24: 'A', 29: 'D', 33: 'C', 36: 'A', 41: 'B', 44: 'D', 46: 'C', 49: 'A' };
    var ans = [], wr = [], by = [], n = 0, right = 0;
    parts.forEach(function (p) {
      var ok = 0;
      for (var k = 0; k < p[1]; k++) {
        n++;
        if (miss[n]) { ans.push(n + ':' + miss[n] + ' ✗'); wr.push('ข้อ ' + n + ' ตอบ ' + miss[n] + ') ตัวเลือกที่เด็กเลือก → เฉลย ' + 'BCDA'['ABCD'.indexOf(miss[n])] + ') คำตอบที่ถูก'); }
        else { ok++; ans.push(n + ':' + 'ABCD'[n % 4] + ' ✓'); }
      }
      right += ok; by.push(p[0] + ' ' + ok + '/' + p[1]);
    });
    var text = 'Hi Tom,\n\nThank you for your email. I am happy that you will visit Thailand in April. You should bring light clothes and a hat because it is very hot. I think we can go to the floating market on Saturday morning. The food there is delicious and not expensive.\n\nOn Sunday, we can stay at home and cook with my grandmother. She want to meet you too.\n\nSee you soon,\nPim';
    ans.push((n + 1) + ':เขียน ✎');
    return { id: uid(), sentAt: new Date(Date.now() - 5 * 36e5).toISOString(), grade: 'ม.3', nick: 'ตัวอย่าง', exam: 'เตรียมอุดม ม.4 (ทดลอง) ' + FULL_NAME, part: FULL_NAME, score: right, total: n, timeUsed: '56:20',
      answers: ans.join(' | '), wrong: ['คะแนนรายพาร์ต ' + by.join(', ')].concat(wr, 'Writing (' + text.split(/\s+/).length + ' คำ) ' + text).join(' ; '), hidden: false };
  }
  function snapshot(k) {
    if (k === 'settings') return JSON.stringify({ gcal: !!db.gcal, announce: db.announce || '', extraLimit: db.extraLimit || 'ไม่จำกัด' });
    return JSON.stringify(db[k] == null ? null : db[k]);
  }
  function save() {
    if (!LIVE) { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { toast('บันทึกไม่สำเร็จ (พื้นที่เต็ม)'); } return; }
    status('กำลังบันทึก…', 'busy');
    clearTimeout(saveTimer); saveTimer = setTimeout(flush, 800);
  }
  function flush() {
    var data = {}, any = false;
    SAVE_KEYS.forEach(function (k) { var v = snapshot(k); if (v !== sent[k]) { data[k] = JSON.parse(v); any = true; } });
    if (!any) { status('บันทึกลง Google Sheet แล้ว ✓', 'ok'); return; }
    api.office(pin, 'save', { data: data }).then(function () {
      Object.keys(data).forEach(function (k) { sent[k] = JSON.stringify(data[k]); });
      status('บันทึกลง Google Sheet แล้ว ✓', 'ok');
    }).catch(function () { status('บันทึกไม่สำเร็จ จะลองใหม่อัตโนมัติ', 'bad'); clearTimeout(saveTimer); saveTimer = setTimeout(flush, 8000); });
  }
  function status(text, cls) { var b = $('demo-banner'); b.textContent = text; b.className = 'demo-banner live ' + (cls || ''); }
  window.addEventListener('beforeunload', function (e) { var c = $('demo-banner').classList; if (LIVE && saveTimer && (c.contains('busy') || c.contains('bad')) && unsaved()) { flush(); e.preventDefault(); e.returnValue = ''; } });
  function unsaved() { return SAVE_KEYS.some(function (k) { return snapshot(k) !== sent[k]; }); }
  // ให้ office-app.js ถามก่อนโหลดหน้าใหม่ว่ายังมีอะไรไม่ได้บันทึกไหม และจำเมนูที่เปิดอยู่ไว้
  window.__officeApp = {
    busy: function () { return LIVE && !$('app').hidden && ($('demo-banner').classList.contains('busy') || unsaved()); },
    keepPage: function () { try { if (!$('app').hidden) { sessionStorage.setItem('office.page', page); sessionStorage.setItem('office.todo', $('todo-text').value); } } catch (e) { /* ignore */ } }
  };
  function loginError(msg) { var er = $('login-error'); er.textContent = msg; er.hidden = false; }
  var ERR = { 'bad-pin': 'รหัสไม่ถูกต้อง', 'no-pin': 'ยังไม่ได้ตั้งรหัสครู: เปิด Google Sheet > เมนู "ห้องพักครู" > "ตั้งรหัสครู"', 'locked': 'ใส่รหัสผิดหลายครั้ง ระบบล็อกไว้ 15 นาที',
    'dup-student': 'มีชื่อนี้ในชั้นนี้แล้ว เติมอักษรย่อต่อท้ายให้ต่างกัน เช่น มิว บ.', 'student-gone': 'ไม่พบชื่อนี้ในแท็บรายชื่อแล้ว รีเฟรชหน้านี้เพื่อดูรายชื่อล่าสุด',
    'roster-empty': 'แท็บ "รายชื่อ" ใน Google Sheet ยังว่าง วางรายชื่อทั้งหมดในชีตก่อน แล้วรีเฟรชหน้านี้ จึงเพิ่มหรือแก้จากที่นี่ได้',
    'last-student': 'ลบชื่อสุดท้ายไม่ได้ ถ้ารายชื่อว่าง นักเรียนจะพิมพ์ชื่อเองได้อีก' };
  function liveLogin(p) {
    var btn = $('login-form').querySelector('button[type=submit]');
    btn.disabled = true; btn.textContent = 'กำลังเปิดห้อง…';
    return api.office(p, 'load').then(function (res) {
      pin = p;
      try { sessionStorage.setItem('office.pin', p); } catch (x) { /* ignore */ }
      db = blank();
      SAVE_KEYS.forEach(function (k) { if (res[k] != null && k !== 'settings') db[k] = res[k]; });
      var st = res.settings || {}; db.gcal = !!st.gcal; db.announce = st.announce || ''; db.extraLimit = st.extraLimit || 'ไม่จำกัด';
      if (!db.wb || !Array.isArray(db.wb.pages) || !db.wb.pages.length) db.wb = { pages: [''], cur: 0 };
      rosterTab = { tab: !!res.rosterTab, on: !!res.rosterOn, skipped: res.rosterSkipped || 0 };
      db.scores = (res.scores || []).sort(function (a, b) { return b.sentAt < a.sentAt ? -1 : 1; });
      SAVE_KEYS.forEach(function (k) { sent[k] = snapshot(k); });
      status('เชื่อมกับ Google Sheet แล้ว · บันทึกอัตโนมัติ', 'ok');
      enter();
    }).catch(function (err) {
      try { sessionStorage.removeItem('office.pin'); } catch (x) { /* ignore */ }
      $('login').hidden = false; $('app').hidden = true;
      loginError(ERR[err.message] || 'เชื่อมต่อหลังบ้านไม่ได้ ลองใหม่อีกครั้ง (ถ้าเพิ่งอัปเดตโค้ด Apps Script ให้เช็กว่า deploy เป็น New version แล้ว)');
    }).then(function () { btn.disabled = false; btn.textContent = 'เข้าห้อง'; });
  }
  // ซ่อนแถว / แก้ชื่อในชีตคะแนน
  // คืนค่า true เมื่อบันทึกสำเร็จ
  function scoreCall(extra) {
    if (!LIVE) return Promise.resolve(true);
    status('กำลังบันทึก…', 'busy');
    return api.office(pin, 'score', extra).then(function () { status('บันทึกลง Google Sheet แล้ว ✓', 'ok'); return true; })
      .catch(function () { status('บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง', 'bad'); toast('บันทึกไม่สำเร็จ'); return false; });
  }

  /* ---------- เข้าสู่ระบบ / สลับหน้า ---------- */
  function enter() {
    $('login').hidden = true; $('app').hidden = false;
    renderAll(); go(page);
  }
  function go(p) {
    page = p;
    Array.prototype.forEach.call(document.querySelectorAll('.page'), function (s) { s.hidden = s.id !== 'page-' + p; });
    Array.prototype.forEach.call($('side').children, function (b) { var on = b.getAttribute('data-page') === p; b.classList.toggle('on', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    if (p === 'board') fitWB();
    if (p === 'bank') loadBank();
    if (p === 'students' && window.rexOffice) try { window.rexOffice.show(LIVE ? function (op) { return api.office(pin, op); } : null); } catch (e) { /* กล่อง Rex เสียก็ไม่กระทบหน้านี้ */ }
    window.scrollTo(0, 0);
    liveWake();
  }
  function renderAll() { renderDesk(); renderTT(); renderScoreFilters(); renderScores(); renderRoster(); renderSettings(); }

  /* =============== โต๊ะทำงาน =============== */
  function renderDesk() {
    noteSeen();
    var now = new Date();
    $('today-label').textContent = thDate(now);
    renderKpis(); renderToday(); renderTodos(); renderCal(); renderRecent(); renderGone(); renderNotes();
  }
  function avgPct(rows) { rows = rows.filter(function (s) { return s.total > 0; }); return rows.length ? Math.round(100 * rows.reduce(function (a, s) { return a + s.score / s.total; }, 0) / rows.length) : 0; }
  /* ครั้งแรกหรือทำซ้ำ: ดูจากรหัสข้อในคำตอบว่านักเรียนคนนี้เคยเจอข้อไหนมาก่อน (แถวเก่าที่ไม่มีรหัสข้อบอกไม่ได้ ถือเป็นครั้งแรก)
     seen[id แถว] = { old: ข้อที่เคยเจอ, n: ข้อทั้งหมดที่มีรหัส, first: { รหัสข้อที่เพิ่งเจอครั้งแรก } } */
  var seen = {};
  function noteSeen() {
    var met = {}; seen = {};
    db.scores.filter(function (s) { return !s.hidden; }).sort(function (a, b) { return a.sentAt < b.sentAt ? -1 : 1; }).forEach(function (s) {
      var k = s.grade + '|' + s.nick, m = met[k] || (met[k] = {}), x = seen[s.id] = { old: 0, n: 0, first: {} };
      readAnswers(s).forEach(function (a) { if (!a.id || a.mark === '✎') return; x.n++; if (m[a.id]) x.old++; else { m[a.id] = true; x.first[a.id] = true; } });
    });
  }
  function isRepeat(s) { var x = seen[s.id]; return !!x && x.n > 0 && x.old / x.n >= .5; }
  function visibleScores() { return db.scores.filter(function (s) { return !s.hidden; }); }
  function renderKpis() {
    var now = Date.now(), vs = visibleScores();
    var today = vs.filter(function (s) { return ymd(new Date(s.sentAt)) === ymd(new Date()); }).length;
    var week = vs.filter(function (s) { return now - new Date(s.sentAt) < 7 * 864e5; });
    var fresh = week.filter(function (s) { return !isRepeat(s); }), avg = avgPct(fresh);
    var classes = db.classes.filter(function (c) { return c.day === dayIdx(new Date()); }).length;
    var open = db.todos.filter(function (t) { return !t.done; }).length;
    var box = $('kpis'); box.textContent = '';
    [['ส่งข้อสอบวันนี้', today, 'ครั้ง'], [fresh.length < week.length ? 'เฉลี่ย 7 วัน ไม่รวมทำซ้ำ' : 'คะแนนเฉลี่ย 7 วัน', avg + '%', fresh.length + ' ครั้ง'], ['คาบวันนี้', classes, 'คาบ'], ['งานค้าง', open, 'รายการ']].forEach(function (k) {
      var d = el('div', 'kpi card'); d.appendChild(el('div', 'kpi-label', k[0])); d.appendChild(el('div', 'kpi-val', String(k[1]))); d.appendChild(el('div', 'meta', k[2])); box.appendChild(d);
    });
  }
  // หัวข้อที่จะสอน: ใส่รายวันได้ ถ้าไม่ใส่ใช้หัวข้อประจำของคาบ
  function topicOf(c, date) { var t = (db.topics || {})[c.id + '|' + date]; return t || c.topic || ''; }
  function classesOn(d) { var i = dayIdx(d); return db.classes.filter(function (c) { return c.day === i; }).sort(function (a, b) { return a.start < b.start ? -1 : 1; }); }
  function renderToday() {
    var box = $('today-classes'); box.textContent = '';
    var list = classesOn(new Date());
    if (!list.length) { box.appendChild(el('p', 'meta', 'วันนี้ไม่มีคาบสอน พักผ่อนบ้างนะครับ')); return; }
    list.forEach(function (c) { box.appendChild(classRow(c, true)); });
  }
  function classRow(c, withAtt) {
    var r = el('div', 'class-row ' + (c.type === 'group' ? 'g' : 'i'));
    r.appendChild(el('div', 'class-time', c.start + '–' + c.end));
    var mid = el('div', 'class-mid'); mid.appendChild(el('b', null, c.name));
    var tp = topicOf(c, ymd(new Date()));
    if (tp) mid.appendChild(withIcon(el('div', 'class-topic'), 'book', tp));
    mid.appendChild(el('div', 'meta', (c.type === 'group' ? 'กลุ่ม · ' : 'รายคน · ') + c.students.length + ' คน'));
    r.appendChild(mid);
    if (withAtt) { var b = el('button', 'btn ghost sm', 'เช็กชื่อ'); b.type = 'button'; b.addEventListener('click', function () { go('timetable'); openAttendance(c); }); r.appendChild(b); }
    return r;
  }

  function renderTodos() {
    var list = $('todo-list'); list.textContent = '';
    var todayS = ymd(new Date());
    var items = db.todos.slice().sort(function (a, b) { return (a.done - b.done) || ((a.due || '9') < (b.due || '9') ? -1 : 1); });
    items.forEach(function (t) {
      var li = el('li', 'todo' + (t.done ? ' done' : ''));
      var cb = el('input'); cb.type = 'checkbox'; cb.checked = t.done; cb.setAttribute('aria-label', 'ทำเสร็จแล้ว');
      cb.addEventListener('change', function () { t.done = cb.checked; save(); renderTodos(); renderKpis(); });
      li.appendChild(cb);
      li.appendChild(el('span', 'todo-text', t.text));
      if (t.due) {
        var late = !t.done && t.due < todayS, soon = !t.done && t.due === todayS;
        var d = new Date(t.due + 'T00:00');
        li.appendChild(el('span', 'due' + (late ? ' late' : soon ? ' soon' : ''), late ? 'เลยกำหนด' : soon ? 'วันนี้' : d.getDate() + ' ' + MONTHS_S[d.getMonth()]));
      }
      var x = withIcon(el('button', 'del'), 'x'); x.type = 'button'; x.title = 'ลบงาน'; x.setAttribute('aria-label', 'ลบงาน');
      x.addEventListener('click', function () { db.todos = db.todos.filter(function (y) { return y !== t; }); save(); renderTodos(); renderCal(); renderKpis(); });
      li.appendChild(x);
      list.appendChild(li);
    });
    var open = db.todos.filter(function (t) { return !t.done; }).length;
    $('todo-count').textContent = 'ค้าง ' + open + ' รายการ';
  }

  var calMonth = new Date(); calMonth.setDate(1);
  var calSel = ymd(new Date());
  function renderCal() {
    $('cal-title').textContent = MONTHS[calMonth.getMonth()] + ' ' + (calMonth.getFullYear() + 543);
    var box = $('cal'); box.textContent = '';
    DAYS_S.forEach(function (d) { box.appendChild(el('div', 'cal-h', d)); });
    var start = new Date(calMonth); start.setDate(1 - dayIdx(start));
    var todayS = ymd(new Date());
    for (var i = 0; i < 42; i++) {
      var d = new Date(start); d.setDate(start.getDate() + i);
      var s = ymd(d);
      var b = el('button', 'cal-d' + (d.getMonth() !== calMonth.getMonth() ? ' out' : '') + (s === todayS ? ' today' : '') + (s === calSel ? ' sel' : ''));
      b.type = 'button'; b.appendChild(el('span', null, String(d.getDate())));
      var dots = el('i', 'dots');
      if (classesOn(d).length) dots.appendChild(el('i', 'dot d-class'));
      if (db.todos.some(function (t) { return t.due === s && !t.done; })) dots.appendChild(el('i', 'dot d-todo'));
      b.appendChild(dots);
      b.addEventListener('click', (function (s) { return function () { calSel = s; renderCal(); }; })(s));
      box.appendChild(b);
      if (i >= 34 && d.getMonth() !== calMonth.getMonth() && dayIdx(d) === 6) break;
    }
    var day = $('cal-day'); day.textContent = '';
    var sd = new Date(calSel + 'T00:00');
    day.appendChild(el('div', 'cal-day-h', thDate(sd)));
    var cs = classesOn(sd), ts = db.todos.filter(function (t) { return t.due === calSel; });
    if (!cs.length && !ts.length) day.appendChild(el('div', 'meta', 'ไม่มีคาบหรืองานในวันนี้'));
    cs.forEach(function (c) { var tp = topicOf(c, calSel); day.appendChild(el('div', 'cal-item c', c.start + ' ' + c.name + (tp ? ' · ' + tp : ''))); });
    ts.forEach(function (t) { day.appendChild(withIcon(el('div', 'cal-item t' + (t.done ? ' done' : '')), t.done ? 'boxed' : 'box', t.text)); });
  }

  function renderRecent() {
    var box = $('recent'); box.textContent = '';
    visibleScores().slice(0, 6).forEach(function (s) {
      var li = el('li');
      var pct = s.score / s.total;
      li.appendChild(el('span', 'r-nick', s.nick));
      li.appendChild(el('span', 'meta r-exam', s.exam + (isRepeat(s) ? ' (ทำซ้ำ)' : '')));
      li.appendChild(el('span', 'r-score' + (pct < .5 ? ' low' : ''), s.score + '/' + s.total));
      li.appendChild(el('span', 'meta r-time', shortDate(s.sentAt)));
      box.appendChild(li);
    });
  }

  /* ---------- ใครหายไป: ไม่ได้ส่งข้อสอบเกิน 7 วัน ---------- */
  var GONE_DAYS = 7, goneAll = false;
  function rowsOf(s) { return db.scores.filter(function (x) { return !x.hidden && x.nick === s.nick && x.grade === s.grade; }); }
  function daysSince(s) { // null = ยังไม่เคยส่ง
    var last = rowsOf(s).reduce(function (m, x) { return Math.max(m, new Date(x.sentAt).getTime() || 0); }, 0);
    return last ? Math.max(0, Math.round((new Date(ymd(new Date()) + 'T00:00') - new Date(ymd(new Date(last)) + 'T00:00')) / 864e5)) : null;
  }
  function sinceText(n) { return n == null ? 'ยังไม่เคยส่ง' : n === 0 ? 'ส่งวันนี้' : n === 1 ? 'ส่งเมื่อวาน' : 'ส่งล่าสุด ' + n + ' วันก่อน'; }
  function renderGone() {
    var box = $('gone'); box.textContent = '';
    var list = db.students.map(function (s) { return { s: s, n: daysSince(s) }; }).filter(function (x) { return x.n == null || x.n > GONE_DAYS; })
      .sort(function (a, b) { return (b.n == null ? -1 : b.n) - (a.n == null ? -1 : a.n); });
    $('gone-count').textContent = db.students.length ? list.length + ' จาก ' + db.students.length + ' คน' : '';
    if (!list.length) { box.appendChild(el('li', 'meta', db.students.length ? 'ทุกคนส่งข้อสอบภายใน ' + GONE_DAYS + ' วัน' : 'ยังไม่มีรายชื่อนักเรียน')); return; }
    list.slice(0, goneAll ? list.length : 6).forEach(function (x) {
      var li = el('li'), b = el('button', 'gone-b'); b.type = 'button';
      b.appendChild(el('span', 'r-nick', x.s.nick + ' ' + x.s.grade)); b.appendChild(el('span', 'meta', sinceText(x.n)));
      b.addEventListener('click', function () { selStudent = x.s.id; $('roster-q').value = ''; go('students'); renderRoster(); });
      li.appendChild(b); box.appendChild(li);
    });
    if (list.length > 6) { var li = el('li'), more = el('button', 'link-btn', goneAll ? 'ย่อรายการ' : 'ดูอีก ' + (list.length - 6) + ' คน'); more.type = 'button'; more.addEventListener('click', function () { goneAll = !goneAll; renderGone(); }); li.appendChild(more); box.appendChild(li); }
  }

  /* ---------- โน้ตสี ---------- */
  function renderNoteColors() {
    var box = $('note-colors');
    NOTE_COLORS.forEach(function (c) {
      var b = el('button', 'note-sw'); b.type = 'button'; b.title = 'แปะโน้ตสี' + c[0]; b.setAttribute('aria-label', 'แปะโน้ตสี' + c[0]);
      b.style.background = c[1]; withIcon(b, 'plus');
      b.addEventListener('click', function () {
        var n = { id: uid(), color: c[1], text: '', x: 16 + (db.notes.length % 5) * 30, y: 16 + (db.notes.length % 4) * 26 };
        db.notes.push(n); save(); renderNotes();
        var ta = document.querySelector('[data-note="' + n.id + '"] textarea'); if (ta) ta.focus();
      });
      box.appendChild(b);
    });
  }
  function renderNotes() {
    var board = $('board');
    Array.prototype.slice.call(board.querySelectorAll('.note')).forEach(function (n) { n.remove(); });
    board.querySelector('.board-empty').hidden = db.notes.length > 0;
    db.notes.forEach(function (n) {
      var d = el('div', 'note'); d.setAttribute('data-note', n.id);
      d.style.background = n.color; d.style.left = n.x + 'px'; d.style.top = n.y + 'px';
      var bar = el('div', 'note-bar');
      bar.appendChild(withIcon(el('span', 'grip'), 'grip'));
      var x = withIcon(el('button', 'note-x'), 'x'); x.type = 'button'; x.title = 'ลบโน้ต'; x.setAttribute('aria-label', 'ลบโน้ต');
      x.addEventListener('click', function () { db.notes = db.notes.filter(function (y) { return y !== n; }); save(); renderNotes(); });
      bar.appendChild(x); d.appendChild(bar);
      var ta = el('textarea'); ta.value = n.text; ta.placeholder = 'พิมพ์โน้ต...'; ta.setAttribute('aria-label', 'ข้อความในโน้ต'); ta.maxLength = 400;
      ta.addEventListener('input', function () { n.text = ta.value; save(); });
      d.appendChild(ta);
      dragNote(d, bar, n);
      board.appendChild(d);
      // จอแคบ: ดึงโน้ตที่ล้นขอบกลับเข้ามาในกระดาน (ไม่บันทึกตำแหน่งนี้)
      var maxX = board.clientWidth - d.offsetWidth;
      if (maxX > 0 && n.x > maxX) d.style.left = maxX + 'px';
    });
  }
  var zTop = 10;
  function dragNote(d, handle, n) {
    var sx, sy, ox, oy, on = false;
    handle.addEventListener('pointerdown', function (e) {
      if (e.target.closest('button')) return;
      on = true; handle.setPointerCapture(e.pointerId); sx = e.clientX; sy = e.clientY; ox = n.x; oy = n.y;
      d.classList.add('lift'); d.style.zIndex = ++zTop;
    });
    handle.addEventListener('pointermove', function (e) {
      if (!on) return;
      var b = $('board'), maxX = b.clientWidth - d.offsetWidth, maxY = b.clientHeight - d.offsetHeight;
      n.x = Math.max(0, Math.min(maxX, ox + e.clientX - sx)); n.y = Math.max(0, Math.min(maxY, oy + e.clientY - sy));
      d.style.left = n.x + 'px'; d.style.top = n.y + 'px';
    });
    function end() { if (!on) return; on = false; d.classList.remove('lift'); db.notes = db.notes.filter(function (y) { return y !== n; }).concat([n]); save(); }
    handle.addEventListener('pointerup', end); handle.addEventListener('pointercancel', end);
  }

  /* ---------- ไวต์บอร์ด ---------- */
  var wb = { color: '#1f3a5c', size: 4, mode: 'pen' };
  function setupWB() {
    var tools = $('wb-tools');
    WB_COLORS.forEach(function (c) {
      var b = el('button', 'swatch' + (wb.color === c[1] ? ' on' : '')); b.type = 'button'; b.title = c[0]; b.setAttribute('aria-label', 'สี' + c[0]);
      b.style.setProperty('--sw', c[1]);
      b.addEventListener('click', function () { wb.color = c[1]; if (wb.mode === 'eraser') wb.mode = 'pen'; paintTools(); });
      tools.appendChild(b);
    });
    tools.appendChild(el('span', 'tool-sep'));
    [[2, 'เล็ก'], [4, 'กลาง'], [9, 'ใหญ่']].forEach(function (z) {
      var b = el('button', 'size-btn'); b.type = 'button'; b.title = z[1]; b.setAttribute('aria-label', 'ขนาด' + z[1]); b.dataset.size = z[0];
      var dot = el('i', 'size-dot'); dot.style.width = dot.style.height = (z[0] + 3) + 'px'; b.appendChild(dot);
      b.addEventListener('click', function () { wb.size = z[0]; paintTools(); });
      tools.appendChild(b);
    });
    tools.appendChild(el('span', 'tool-sep'));
    [['pen', 'ปากกา', 'pen'], ['text', 'ตัวหนังสือ', 'text'], ['eraser', 'ยางลบ', 'clear']].forEach(function (m) {
      var b = withIcon(el('button', 'tool'), m[2], m[1]); b.type = 'button'; b.dataset.mode = m[0];
      b.addEventListener('click', function () { wb.mode = m[0]; paintTools(); });
      tools.appendChild(b);
    });
    var clr = el('button', 'tool', 'ล้างกระดาน'); clr.type = 'button';
    clr.addEventListener('click', function () { var c = $('wb'); c.getContext('2d').clearRect(0, 0, c.width, c.height); storeWB(); });
    tools.appendChild(clr);
    paintTools();

    var c = $('wb'), drawing = false, lx, ly;
    function pos(e) { var r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
    c.addEventListener('pointerdown', function (e) {
      var p = pos(e);
      if (wb.mode === 'text') { e.preventDefault(); addText(p[0], p[1]); return; }
      drawing = true; c.setPointerCapture(e.pointerId); lx = p[0]; ly = p[1];
    });
    c.addEventListener('pointermove', function (e) {
      if (!drawing) return;
      var p = pos(e), g = c.getContext('2d');
      g.globalCompositeOperation = wb.mode === 'eraser' ? 'destination-out' : 'source-over';
      g.strokeStyle = wb.color; g.lineWidth = wb.mode === 'eraser' ? 22 : wb.size; g.lineCap = g.lineJoin = 'round';
      g.beginPath(); g.moveTo(lx, ly); g.lineTo(p[0], p[1]); g.stroke(); lx = p[0]; ly = p[1];
    });
    function end() { if (drawing) { drawing = false; storeWB(); } }
    c.addEventListener('pointerup', end); c.addEventListener('pointercancel', end);
    window.addEventListener('resize', fitWB);
    renderWBPages();
  }
  function paintTools() {
    Array.prototype.forEach.call($('wb-tools').children, function (b) {
      if (b.classList.contains('swatch')) b.classList.toggle('on', b.style.getPropertyValue('--sw') === wb.color && wb.mode !== 'eraser');
      if (b.dataset.size) { b.classList.toggle('on', +b.dataset.size === wb.size); b.firstChild.style.background = wb.color; }
      if (b.dataset.mode) b.classList.toggle('on', b.dataset.mode === wb.mode);
    });
    $('wb').style.cursor = wb.mode === 'text' ? 'text' : 'crosshair';
  }
  function addText(x, y) {
    var layer = $('wb-text'), inp = el('input', 'wb-input');
    inp.style.left = x + 'px'; inp.style.top = (y - 14) + 'px'; inp.style.color = wb.color;
    layer.appendChild(inp); inp.focus(); setTimeout(function () { inp.focus(); }, 30);
    function commit() {
      if (inp._done) return;
      inp._done = true;
      var v = inp.value.trim(); if (inp.parentNode) inp.parentNode.removeChild(inp);
      if (!v) return;
      var g = $('wb').getContext('2d'); g.globalCompositeOperation = 'source-over';
      g.fillStyle = wb.color; g.font = (14 + wb.size * 2) + "px 'Sarabun', 'Times New Roman', serif"; g.textBaseline = 'middle';
      g.fillText(v, x, y); storeWB();
    }
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') commit(); if (e.key === 'Escape') { inp.value = ''; commit(); } });
    inp.addEventListener('blur', commit);
  }
  function fitWB() {
    var c = $('wb'); if (!c || !c.parentNode.offsetWidth) return;
    var w = c.parentNode.offsetWidth, h = Math.round(Math.min(460, Math.max(300, w * .5))), dpr = window.devicePixelRatio || 1;
    if (c._w === w && c._h === h) return;
    c._w = w; c._h = h; c.width = w * dpr; c.height = h * dpr; c.style.width = w + 'px'; c.style.height = h + 'px';
    c.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0);
    drawWBPage();
  }
  function drawWBPage() {
    var c = $('wb'), g = c.getContext('2d'), src = db.wb.pages[db.wb.cur];
    g.clearRect(0, 0, c.width, c.height);
    if (!src) return;
    var img = new Image(); img.onload = function () { g.globalCompositeOperation = 'source-over'; g.drawImage(img, 0, 0, c._w, c._h); }; img.src = src;
  }
  function storeWB() { db.wb.pages[db.wb.cur] = $('wb').toDataURL('image/png'); save(); renderWBPages(); }
  function renderWBPages() {
    var box = $('wb-pages'); box.textContent = '';
    db.wb.pages.forEach(function (_, i) {
      var b = el('button', 'page-btn' + (i === db.wb.cur ? ' on' : ''), 'แผ่น ' + (i + 1)); b.type = 'button';
      b.addEventListener('click', function () { db.wb.cur = i; save(); renderWBPages(); drawWBPage(); });
      box.appendChild(b);
    });
    var add = el('button', 'page-btn add', '+ แผ่นใหม่'); add.type = 'button';
    add.addEventListener('click', function () { db.wb.pages.push(''); db.wb.cur = db.wb.pages.length - 1; save(); renderWBPages(); drawWBPage(); });
    box.appendChild(add);
  }

  /* =============== ตารางสอน =============== */
  var HOURS = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20];
  function mins(t) { var p = t.split(':'); return +p[0] * 60 + +p[1]; }
  function renderTT() {
    var tt = $('tt'); tt.textContent = '';
    tt.appendChild(el('div', 'tt-corner'));
    var todayI = dayIdx(new Date());
    DAYS.forEach(function (d, i) { tt.appendChild(el('div', 'tt-day' + (i === todayI ? ' today' : ''), d)); });
    var body = el('div', 'tt-body');
    var times = el('div', 'tt-times');
    HOURS.forEach(function (h) { times.appendChild(el('div', 'tt-hour', pad(h) + ':00')); });
    body.appendChild(times);
    DAYS.forEach(function (_, i) {
      var col = el('div', 'tt-col' + (i === todayI ? ' today' : ''));
      db.classes.filter(function (c) { return c.day === i; }).forEach(function (c) {
        var top = (mins(c.start) - HOURS[0] * 60) / 60, len = (mins(c.end) - mins(c.start)) / 60;
        var b = el('button', 'tt-class ' + (c.type === 'group' ? 'g' : 'i')); b.type = 'button';
        b.style.top = 'calc(' + top + ' * var(--hr))'; b.style.height = 'calc(' + len + ' * var(--hr) - 4px)';
        b.appendChild(el('b', null, c.name)); b.appendChild(el('span', null, c.start + '–' + c.end));
        var tp = topicOf(c, nextDateOf(c)); if (tp) b.appendChild(el('em', 'tt-topic', tp));
        b.title = c.name + (tp ? ' · หัวข้อ: ' + tp : '') + ' (กดเพื่อใส่หัวข้อ/เช็กชื่อ, ดับเบิลคลิกเพื่อแก้คาบ)';
        b.addEventListener('click', function () { openAttendance(c); });
        b.addEventListener('dblclick', function () { classForm(c); });
        col.appendChild(b);
      });
      body.appendChild(col);
    });
    tt.appendChild(body);
    $('gcal-state').textContent = db.gcal ? '✓ ส่งเข้า Google Calendar อยู่' : 'ยังไม่ได้เชื่อม Google Calendar (เปิดได้ในหน้าตั้งค่า)';
  }
  function nextDateOf(c) { var d = new Date(); d.setDate(d.getDate() + ((c.day - dayIdx(d) + 7) % 7)); return ymd(d); }
  // date ไม่ใส่ = วันนี้หรือคาบถัดไป · ข้อมูลเก็บตามวันที่ จึงย้อนดูและแก้คาบเก่าได้
  function openAttendance(c, date) {
    date = date || nextDateOf(c);
    var key = c.id + '|' + date, today = ymd(new Date());
    function shift(n) { var d = new Date(date + 'T00:00'); d.setDate(d.getDate() + n); return ymd(d); }
    $('att-label').textContent = c.name + ' · ' + thDate(new Date(date + 'T00:00')) + ' ' + c.start + '–' + c.end;
    var box = $('attendance'); box.textContent = '';
    var att = db.attendance[key] || {};
    var nav = box.appendChild(el('div', 'att-nav'));
    [[-7, '‹ คาบก่อน'], [0, date < today ? 'คาบที่ผ่านมา' : date === today ? 'วันนี้' : 'คาบถัดไป'], [7, 'คาบหลัง ›']].forEach(function (x) {
      if (!x[0]) { nav.appendChild(el('span', 'meta', x[1] + ' ' + shortDate(date + 'T00:00').replace(/ [\d:]+$/, ''))); return; }
      var b = el('button', 'btn ghost sm', x[1]); b.type = 'button';
      b.addEventListener('click', function () { openAttendance(c, shift(x[0])); $('attendance').querySelectorAll('.att-nav button')[x[0] < 0 ? 0 : 1].focus({ preventScroll: true }); });
      nav.appendChild(b);
    });
    // บันทึกครั้งล่าสุดก่อนคาบนี้ ไว้ทวนก่อนสอน
    var old = Object.keys(db.lessonNotes || {}).filter(function (k) { return k.indexOf(c.id + '|') === 0 && k < key && db.lessonNotes[k]; }).sort().pop();
    if (old) { var on = box.appendChild(el('p', 'att-old')); on.appendChild(el('b', null, 'บันทึกครั้งก่อน ' + shortDate(old.split('|')[1] + 'T00:00').replace(/ [\d:]+$/, '') + ' ')); on.appendChild(document.createTextNode(db.lessonNotes[old])); }
    db.topics = db.topics || {};
    var tbox = el('div', 'topic-box');
    tbox.appendChild(el('label', null, 'หัวข้อที่จะสอนคาบนี้'));
    var ti = el('input'); ti.setAttribute('aria-label', 'หัวข้อที่จะสอนคาบนี้'); ti.maxLength = 120; ti.value = db.topics[key] || ''; ti.placeholder = c.topic ? 'หัวข้อประจำ: ' + c.topic : 'เช่น Present Perfect, Reading บทที่ 3';
    ti.addEventListener('change', function () { var v = ti.value.trim(); if (v) db.topics[key] = v; else delete db.topics[key]; save(); renderTT(); renderDesk(); toast('บันทึกหัวข้อแล้ว'); });
    tbox.appendChild(ti);
    var nt = el('textarea'); nt.setAttribute('aria-label', 'บันทึกการสอน'); nt.rows = 2; nt.maxLength = 500; nt.placeholder = 'บันทึกหลังสอน เช่น สอนถึงไหน การบ้านที่สั่ง'; nt.value = (db.lessonNotes || {})[key] || '';
    nt.addEventListener('change', function () { db.lessonNotes = db.lessonNotes || {}; db.lessonNotes[key] = nt.value.trim(); save(); toast('บันทึกแล้ว'); });
    tbox.appendChild(el('label', null, 'บันทึกการสอน')); tbox.appendChild(nt);
    box.appendChild(tbox);
    box.appendChild(el('div', 'att-h', 'เช็กชื่อ'));
    var list = el('div', 'att-list');
    c.students.forEach(function (sid) {
      var s = db.students.filter(function (x) { return x.id === sid; })[0]; if (!s) return;
      var row = el('div', 'att-row'); row.appendChild(el('span', null, s.nick + ' (' + s.grade + ')'));
      var opts = el('div', 'seg');
      [['มา', 'p'], ['สาย', 'l'], ['ลา', 'x'], ['ขาด', 'a']].forEach(function (o) {
        var b = el('button', att[sid] === o[1] ? 'on ' + o[1] : o[1], o[0]); b.type = 'button'; b.setAttribute('aria-pressed', att[sid] === o[1]);
        b.addEventListener('click', function () { if (att[sid] === o[1]) delete att[sid]; else att[sid] = o[1]; db.attendance[key] = att; save(); var at = [].indexOf.call($('attendance').querySelectorAll('.seg button'), this); openAttendance(c, date); $('attendance').querySelectorAll('.seg button')[at].focus({ preventScroll: true }); });
        opts.appendChild(b);
      });
      row.appendChild(opts); list.appendChild(row);
    });
    if (!c.students.length) list.appendChild(el('p', 'meta', 'คาบนี้ยังไม่มีรายชื่อนักเรียน'));
    box.appendChild(list);
    var edit = el('button', 'btn ghost sm', 'แก้ไขคาบนี้'); edit.type = 'button';
    edit.addEventListener('click', function () { classForm(c); });
    box.appendChild(edit);
    $('attendance').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'nearest' });
  }
  function classForm(c) {
    var isNew = !c; c = c || { id: uid(), name: '', type: 'group', day: 0, start: '17:00', end: '18:30', grade: 'ม.2', students: [] };
    var f = el('form', 'mform');
    f.innerHTML = '<label>ชื่อคาบ</label><input name="name" aria-label="ชื่อคาบ" required maxlength="60" placeholder="เช่น ม.2 กลุ่ม A">' +
      '<label>รูปแบบ</label><div class="seg wide" id="type-seg"><button type="button" data-v="group">กลุ่ม</button><button type="button" data-v="one">รายคน</button></div>' +
      '<div class="row3"><div><label>วัน</label><select name="day" aria-label="วัน"></select></div><div><label>เริ่ม</label><input name="start" aria-label="เริ่ม" type="time" required></div><div><label>จบ</label><input name="end" aria-label="จบ" type="time" required></div></div>' +
      '<label>หัวข้อประจำ / บทเรียนที่กำลังสอน</label><input name="topic" aria-label="หัวข้อประจำ" maxlength="120" placeholder="เช่น Tenses ทบทวน (เปลี่ยนรายคาบได้ตอนเช็กชื่อ)">' +
      '<label>นักเรียนในคาบ</label><div class="pick" id="pick"></div>' +
      '<label class="check-inline"><input type="checkbox" name="repeat" checked disabled> ทำซ้ำทุกสัปดาห์</label>' +
      '<div class="mactions"></div>';
    var days = f.querySelector('[name=day]'); DAYS.forEach(function (d, i) { days.appendChild(new Option(d, i)); });
    f.name.value = c.name; f.topic.value = c.topic || ''; days.value = c.day; f.start.value = c.start; f.end.value = c.end;
    var type = c.type, seg = f.querySelector('#type-seg');
    function paintSeg() { Array.prototype.forEach.call(seg.children, function (b) { b.classList.toggle('on', b.dataset.v === type); }); }
    seg.addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) { type = b.dataset.v; paintSeg(); } }); paintSeg();
    var pick = f.querySelector('#pick'), chosen = c.students.slice();
    db.students.forEach(function (s) {
      var b = el('button', 'chip' + (chosen.indexOf(s.id) >= 0 ? ' on' : ''), s.nick + ' · ' + s.grade); b.type = 'button';
      b.addEventListener('click', function () { var i = chosen.indexOf(s.id); if (i >= 0) chosen.splice(i, 1); else chosen.push(s.id); b.classList.toggle('on'); });
      pick.appendChild(b);
    });
    var act = f.querySelector('.mactions');
    if (!isNew) { var del = el('button', 'btn ghost danger', 'ลบคาบ'); del.type = 'button'; del.addEventListener('click', function () { db.classes = db.classes.filter(function (x) { return x.id !== c.id; }); save(); closeModal(); renderTT(); renderDesk(); toast('ลบคาบแล้ว'); }); act.appendChild(del); }
    var ok = el('button', 'btn', 'บันทึก'); ok.type = 'submit'; act.appendChild(ok);
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      if (mins(f.end.value) <= mins(f.start.value)) { toast('เวลาจบต้องหลังเวลาเริ่ม'); return; }
      c.name = f.name.value.trim(); c.topic = f.topic.value.trim(); c.type = type; c.day = +days.value; c.start = f.start.value; c.end = f.end.value; c.students = chosen;
      if (isNew) db.classes.push(c);
      save(); closeModal(); renderTT(); renderDesk();
      toast(db.gcal ? 'บันทึกแล้ว · ส่งเข้า Google Calendar ด้วย' : 'บันทึกคาบแล้ว');
    });
    openModal(isNew ? 'เพิ่มคาบสอน' : 'แก้ไขคาบสอน', f);
  }

  /* =============== คะแนน =============== */
  function renderScoreFilters() {
    var g = $('f-grade'), s = $('f-set');
    if (g.options.length > 1) return;
    uniq(db.scores.map(function (x) { return x.grade; })).sort().forEach(function (v) { g.appendChild(new Option(v, v)); });
    uniq(db.scores.map(function (x) { return x.part; })).sort().forEach(function (v) { s.appendChild(new Option(v, v)); });
    var fb = BANKS.filter(function (b) { return db.scores.some(function (x) { return fieldBank(x) === b; }); });
    if (fb.length) { var og = el('optgroup'); og.label = 'ข้อสอบเข้า'; fb.forEach(function (b) { og.appendChild(new Option(b[1] + (b[3] ? '' : ' ทุกพาร์ต'), 'bank:' + b[0])); }); s.appendChild(og); }
    ['f-grade', 'f-set', 'f-range', 'f-hidden'].forEach(function (id) { $(id).addEventListener('change', renderScores); });
    $('f-q').addEventListener('input', renderScores);
  }
  function uniq(a) { return a.filter(function (x, i) { return a.indexOf(x) === i; }); }
  function filteredScores() {
    var g = $('f-grade').value, s = $('f-set').value, days = +$('f-range').value, q = $('f-q').value.trim(), showH = $('f-hidden').checked, now = Date.now();
    return db.scores.filter(function (x) {
      return (showH || !x.hidden) && (!g || x.grade === g) && (!s || (s.indexOf('bank:') ? x.part === s : (fieldBank(x) || [])[0] === s.slice(5))) && (!days || now - new Date(x.sentAt) < days * 864e5) && (!q || x.nick.indexOf(q) >= 0);
    });
  }
  var sortKey = 'sentAt', sortDir = -1;
  function renderScores() {
    noteSeen();
    // ย้ายคะแนนหรือแก้ชั้นนักเรียนแล้ว ชั้นใหม่ต้องมีให้กรองด้วย
    uniq(db.scores.map(function (x) { return x.grade; })).sort().forEach(function (v) { var fg = $('f-grade'); if (![].some.call(fg.options, function (o) { return o.value === v; })) fg.appendChild(new Option(v, v)); });
    var t = $('score-table'); t.textContent = '';
    var cols = [['sentAt', 'เวลาส่ง'], ['nick', 'ชื่อเล่น'], ['grade', 'ชั้น'], ['part', 'ชุดข้อสอบ'], ['score', 'คะแนน'], ['timeUsed', 'เวลาที่ใช้'], ['', '']];
    var thead = el('thead'), tr = el('tr'), thAll = el('th', 'pick-col');
    tr.appendChild(thAll);
    cols.forEach(function (c) {
      var th = el('th', c[0] === 'score' ? 'num' : null);
      if (c[0]) {
        var b = el('button', 'sort' + (sortKey === c[0] ? ' on' : ''), c[1] + (sortKey === c[0] ? (sortDir > 0 ? ' ↑' : ' ↓') : '')); b.type = 'button';
        b.addEventListener('click', function () { if (sortKey === c[0]) sortDir = -sortDir; else { sortKey = c[0]; sortDir = c[0] === 'nick' ? 1 : -1; } renderScores(); });
        th.appendChild(b);
      }
      tr.appendChild(th);
    });
    thead.appendChild(tr); t.appendChild(thead);
    var rows = filteredScores().sort(function (a, b) {
      var x = sortKey === 'score' ? a.score / a.total : a[sortKey], y = sortKey === 'score' ? b.score / b.total : b[sortKey];
      return (x < y ? -1 : x > y ? 1 : 0) * sortDir;
    });
    picked = picked.filter(function (s) { return rows.indexOf(s) >= 0; });
    thAll.appendChild(pickBox('เลือกทุกแถวที่แสดงอยู่', false, function (on) {
      picked = on ? rows.slice() : [];
      Array.prototype.forEach.call(tb.querySelectorAll('.pick-cell input'), function (i) { i.checked = on; });
      paintPicked(rows);
    })).firstChild.id = 'pick-all';
    var tb = el('tbody');
    rows.forEach(function (s) {
      var r = el('tr', s.hidden ? 'is-hidden' : null), pct = s.score / s.total, pc = el('td', 'pick-col');
      pc.appendChild(pickBox('เลือกแถวของ ' + s.nick + ' ' + shortDate(s.sentAt), picked.indexOf(s) >= 0, function (on) {
        picked = picked.filter(function (x) { return x !== s; }); if (on) picked.push(s);
        paintPicked(rows);
      }));
      r.appendChild(pc);
      r.appendChild(el('td', 'meta', shortDate(s.sentAt)));
      var who = el('td', null, s.nick); if (s.unlisted) who.appendChild(el('span', 'unlisted', 'ชื่อนอกรายการ')); r.appendChild(who);
      r.appendChild(el('td', null, s.grade));
      var st = el('td', null, setName(s)), sx = seen[s.id];
      if (isRepeat(s)) { var rp = el('span', 'again', 'ทำซ้ำ'); rp.title = 'เคยเจอมาแล้ว ' + sx.old + ' จาก ' + sx.n + ' ข้อ'; st.appendChild(rp); }
      r.appendChild(st);
      var sc = el('td', 'num'); var pill = el('span', 'pill' + (pct >= .8 ? ' hi' : pct < .5 ? ' low' : ''), s.score + '/' + s.total); sc.appendChild(pill); r.appendChild(sc);
      r.appendChild(el('td', 'meta', s.timeUsed));
      var act = el('td', 'acts');
      act.appendChild(actBtn('eye', 'ดูคำตอบรายข้อ', function () { showAnswers(s); }));
      act.appendChild(actBtn('pen', canMove() ? 'ย้ายคะแนนให้นักเรียนในรายชื่อ' : 'แก้ชื่อเล่น', function () { renameScore(s); }));
      act.appendChild(actBtn(s.hidden ? 'undo' : 'eyeoff', s.hidden ? 'เลิกซ่อน' : 'ซ่อนแถวนี้ (เช่น แถวทดสอบ)', function () { s.hidden = !s.hidden; save(); scoreCall({ id: s.id, hidden: s.hidden }); renderScores(); renderDesk(); toast(s.hidden ? 'ซ่อนแถวแล้ว' : 'แสดงแถวแล้ว'); }));
      act.appendChild(actBtn('trash', 'ลบคะแนนถาวร', function () { deleteScores([s]); }));
      r.appendChild(act); tb.appendChild(r);
    });
    t.appendChild(tb);
    var foot = el('caption', 'meta', 'แสดง ' + rows.length + ' รายการ · คะแนนเฉลี่ย ' + avgPct(rows.filter(function (s) { return !isRepeat(s); })) + '%' + (rows.some(isRepeat) ? ' (ไม่รวมทำซ้ำ)' : ''));
    t.appendChild(foot);
    paintPicked(rows);
  }
  function actBtn(icon, title, fn) { var b = withIcon(el('button', 'act'), icon); b.type = 'button'; b.title = title; b.setAttribute('aria-label', title); b.addEventListener('click', fn); return b; }
  // อ่านคอลัมน์คำตอบ: "1:C #p6-voc-0007 ✓ | 2:เขียน #... ✎" แถวเก่าไม่มี #รหัสข้อ (รูปแบบมาจาก finish() ใน app.js)
  function readAnswers(s) {
    return (s.answers ? s.answers.split(' | ') : []).map(function (a) {
      var m = /^\s*(\d+):([\s\S]*?)(?:\s+#(\S+))?\s*([✓✗✎])\s*$/.exec(a);
      return m && { no: Number(m[1]), ans: m[2].trim(), id: m[3] || '', mark: m[4] };
    }).filter(Boolean);
  }
  // แถวคะแนนนี้มาจากคลังไหน พาร์ตไหน (null = ไม่รู้จักชุดนี้แล้ว)
  function sourceOf(s) {
    var b = labelBank(s), name = b && s.exam.slice(b[1].length + 1);
    var part = name === FULL_NAME ? 'full' : Object.keys(PART_NAMES).filter(function (p) { return PART_NAMES[p] === name; })[0];
    return part ? { level: b[0], part: part } : null;
  }
  // [คำ] = ขีดเส้นใต้ · (n) ___ = ช่องว่าง เน้นช่องที่กำลังดู
  function rich(node, text, blank) {
    String(text || '').split(/(\[[^\]]+\]|\(\d+\)\s*_{2,})/).forEach(function (t, i) {
      if (!(i % 2)) { node.appendChild(document.createTextNode(t)); return; }
      if (t[0] === '[') { node.appendChild(el('u', null, t.slice(1, -1))); return; }
      var no = /\d+/.exec(t)[0]; node.appendChild(el('span', 'gap' + (no === blank ? ' on' : ''), '(' + no + ')'));
    });
    return node;
  }
  function askBtn(cls, text, fn) { var b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', fn); return b; }
  // กดเลขข้อแล้วเห็นบทอ่าน โจทย์ ตัวเลือก ที่เด็กตอบ เฉลย และคำอธิบาย
  // live (เฉพาะหน้าดูสด) = { cur ข้อที่เด็กอยู่, words, state, facts } ตามเด็กไปทีละข้อจนกว่าครูจะเลือกข้อเอง · mark '·' = ยังไม่ตอบ
  function answerView(s, list, wrong, live) {
    var src = sourceOf(s), box = el('div', 'av'), g = el('div', 'ans-grid'), nav = el('div', 'av-nav'), body = el('div', 'av-body'), note = {};
    var bad = list.filter(function (a) { return a.mark === '✗'; }), only = false, cur = bad[0] || list[0], order = null, state = src ? 'load' : 'none', passOpen = live ? true : null, to = body, follow = !!live && live.state !== 'done';
    if (follow) cur = at(live.cur) || cur;
    wrong.forEach(function (w) { var m = /^ข้อ (\d+) ตอบ ([\s\S]*?) → เฉลย ([\s\S]*)$/.exec(w); if (m) note[m[1]] = { ans: m[2], key: m[3] }; });

    var seg = box.appendChild(el('div', 'seg av-seg')); seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'เลือกข้อที่แสดง');
    [false, true].forEach(function (x) {
      seg.appendChild(askBtn('', '', function () { only = x; pick(only && bad.indexOf(cur) < 0 ? bad[0] : cur); })).only = x;
    });
    function countSeg() { // มีทั้งข้อถูกและผิดจึงให้กรอง
      seg.hidden = !(bad.length && bad.length < list.length); if (seg.hidden) only = false;
      put(seg.firstChild, 'ทุกข้อ ' + list.length); put(seg.lastChild, 'เฉพาะข้อที่ผิด ' + bad.length);
    }
    function dress(a) {
      var kind = a.mark === '✓' ? 'ok' : a.mark === '✗' ? 'bad' : a.mark === '·' ? 'notyet' : 'essay'; a.btn.className = kind;
      a.btn.setAttribute('aria-label', 'ข้อ ' + a.no + (kind === 'ok' ? ' ถูก' : kind === 'bad' ? ' ผิด' : kind === 'notyet' ? ' ยังไม่ตอบ' : ' ข้อเขียน'));
    }
    function numBtn(a) { a.btn = askBtn('', a.no, function () { pick(list.filter(function (x) { return x.btn === a.btn; })[0]); }); dress(a); return a.btn; }
    countSeg();
    list.forEach(function (a) { g.appendChild(numBtn(a)); });
    var prev = askBtn('btn ghost sm', '', function () { step(-1); }), title = el('b', 'av-no'), next = askBtn('btn ghost sm', '', function () { step(1); });
    withIcon(prev, 'left', 'ก่อนหน้า'); next.textContent = 'ถัดไป'; next.appendChild(window.uiIcon('right')); title.setAttribute('role', 'status');
    nav.appendChild(prev); nav.appendChild(title); nav.appendChild(next);
    if (live) liveFrame(); else { box.appendChild(g); box.appendChild(nav); box.appendChild(body); }
    box.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault(); var onNum = g.contains(document.activeElement); if (step(e.key === 'ArrowLeft' ? -1 : 1) && onNum) cur.btn.focus({ preventScroll: true });
    });

    function seq() { return only ? bad : list; }
    // ข้อถัดไปตามตัวกรอง · ดูสด: ข้อที่ดูอยู่อาจหลุดจากตัวกรองเพราะเด็กแก้เป็นถูก ให้นับจากเลขข้อ
    function near(d) {
      var all = seq(), at = all.indexOf(cur); if (at >= 0) return all[at + d];
      var side = all.filter(function (x) { return d < 0 ? x.no < cur.no : x.no > cur.no; }); return side[d < 0 ? side.length - 1 : 0];
    }
    function step(d) { var x = near(d); if (x) pick(x); return !!x; }
    function pick(a) { cur = a; follow = false; paint(); if (live) toTop(); } // ครูเลือกข้อเอง
    function at(no) { return list.filter(function (a) { return a.no === no; })[0]; }
    // ดูสด: โจทย์มาก่อน เลขข้อและจำนวนอยู่ข้าง ๆ (จอเล็กอยู่ใต้โจทย์)
    var main, bar, barText, back;
    function liveFrame() {
      var top = el('div', 'av-top'), side = el('div', 'av-side'); main = el('div', 'av-main'); box.classList.add('av-live');
      bar = top.appendChild(el('div', 'av-follow')); bar.appendChild(window.uiIcon('eye')); barText = bar.appendChild(el('span'));
      back = bar.appendChild(askBtn('btn sm', 'ตามเด็ก', function () { follow = true; only = false; cur = at(live.cur) || cur; paint(); toTop(); cur.btn.focus({ preventScroll: true }); }));
      top.appendChild(nav); main.appendChild(top); main.appendChild(body);
      side.appendChild(live.facts); side.appendChild(seg); side.appendChild(g); box.appendChild(main); box.appendChild(side);
    }
    function paintBar() {
      var here = 'ข้อ ' + live.cur, st = live.state;
      back.hidden = follow || st === 'done'; bar.classList.toggle('off', !follow); bar.classList.toggle('out', st === 'away' || st === 'lost');
      put(barText, st === 'done' ? 'เด็กส่งข้อสอบแล้ว' : !follow ? 'กำลังดูข้อ ' + cur.no + ' เด็กอยู่' + here
        : st === 'on' ? 'กำลังตามเด็ก ' + here : (st === 'away' ? 'เด็กออกจากหน้าสอบ' : 'ขาดการติดต่อ') + ' ค้างที่' + here);
      title.setAttribute('aria-live', follow ? 'off' : 'polite'); // ตามเด็กอยู่ ไม่ต้องอ่านออกเสียงทุกข้อ
    }
    function toTop() { // เลื่อนเลยหัวโจทย์ไปแล้ว ให้กลับมาที่ต้นข้อใหม่
      var pane = box.closest('.modal-box'), d = pane ? main.getBoundingClientRect().top - pane.getBoundingClientRect().top : 0;
      if (d < 0) pane.scrollTop += d;
    }
    function warn(text) { to.appendChild(el('p', 'av-warn', text)); }
    // โจทย์ของข้อนี้: ใช้รหัสข้อ ถ้าเป็นแถวเก่าใช้ลำดับข้อของคลังชุดเดิม
    function find(a) {
      if (state !== 'ok') return null;
      if (!a.id && !order) order = oldOrder(src.level, src.part, list.length);
      var id = a.id || order[a.no - 1], q = bankRaw[src.level].questions.filter(function (x) { return x.id === id; })[0], e = (db.edits || {})[id];
      return q || (e && e.question) ? Object.assign({ id: id }, q, e) : null;
    }
    function keyOf(q, i) { return q.part === 'paragraph-organization' ? String(i + 1) : String.fromCharCode(65 + i); }
    // เทียบกับที่บันทึกไว้ตอนสอบ: ข้อความหรือเฉลยไม่ตรง แปลว่าโจทย์ถูกแก้ หรือลำดับข้อเลื่อน
    function same(q, a) {
      if (q.type === 'fill') return true;
      var pick = (q.choices || []).map(function (_, i) { return keyOf(q, i); }).indexOf(a.ans), n = note[a.no];
      function text(t, i) { var m = /^[A-H1-9]\) ([\s\S]*)$/.exec(t); return !m || (q.choices[i] || '').trim() === m[1].trim(); }
      if (a.ans !== '-' && pick < 0) return false;
      if ((a.mark === '✓') !== (pick === q.answer)) return false;
      return !n || (text(n.key, q.answer) && (pick < 0 || text(n.ans, pick)));
    }
    function recorded(a) { // ข้อมูลเดิมในแถว ใช้เมื่อเปิดโจทย์ไม่ได้
      var n = note[a.no], dl = el('dl', 'del-facts');
      [['เด็กตอบ', n ? n.ans : a.ans === '-' ? '(ไม่ได้ตอบ)' : a.ans], ['เฉลย', n ? n.key : a.mark === '✓' ? a.ans : 'ไม่ได้บันทึกไว้']].forEach(function (x) { dl.appendChild(el('dt', null, x[0])); dl.appendChild(el('dd', null, x[1])); });
      to.appendChild(dl);
    }
    function why(q) { if (!q.explanation_th) return; var w = el('div', 'av-why'); w.appendChild(el('b', null, 'คำอธิบาย')); w.appendChild(el('p', null, q.explanation_th)); to.appendChild(w); }
    function passage(q, blank) {
      var p = q.passageId && bankRaw[src.level].passages.filter(function (x) { return x.id === q.passageId; })[0]; if (!p) return;
      // เติมคำในบทความต้องเห็นบทจึงจะเข้าใจโจทย์ เปิดไว้ให้ พาร์ตอื่นพับไว้ก่อน · ครูกดเปิดปิดแล้วจำไว้จนปิดหน้าต่าง
      var d = el('details', 'av-pass'), t = el('div', 'av-pt'); d.open = passOpen == null ? !!blank : passOpen;
      d.appendChild(el('summary', null, 'บทอ่าน' + (p.title ? ' ' + p.title : ''))).addEventListener('click', function () { passOpen = !d.open; });
      t.lang = 'en'; d.appendChild(rich(t, p.text, blank)); body.appendChild(d);
      if (live) { t.tabIndex = 0; t.setAttribute('role', 'group'); t.setAttribute('aria-label', 'บทอ่าน'); d.pass = q.passageId; body.classList.add('has-p'); to = body.appendChild(el('div')); }
    }
    function paintNums() {
      Array.prototype.forEach.call(seg.children, function (b) { b.classList.toggle('on', b.only === only); b.setAttribute('aria-pressed', String(b.only === only)); });
      list.forEach(function (x) { x.btn.hidden = only && x.mark !== '✗' && x !== cur; if (x === cur) x.btn.setAttribute('aria-current', 'true'); else x.btn.removeAttribute('aria-current'); });
      prev.disabled = !near(-1); next.disabled = !near(1);
    }
    function paint() {
      paintNums();
      var r = cur.btn.getBoundingClientRect(), f = g.getBoundingClientRect();
      if (r.top < f.top) g.scrollTop -= f.top - r.top + 8; else if (r.bottom > f.bottom) g.scrollTop += r.bottom - f.bottom + 8;
      paintAsk();
    }
    function paintAsk() {
      if (!live) { drawAsk(); return; }
      // วาดใหม่โดยคงตำแหน่งเลื่อนของหน้าต่างและของบทอ่านเดิม
      var pane = box.closest('.modal-box'), y = pane && pane.scrollTop, was = body.querySelector('.av-pass'), py = was && was.lastChild.scrollTop;
      drawAsk(); paintBar();
      var now = body.querySelector('.av-pass'), t = now && now.lastChild, gap = t && t.querySelector('.gap.on');
      if (t && was && was.pass === now.pass) t.scrollTop = py;
      if (gap) { var r = gap.getBoundingClientRect(), f = t.getBoundingClientRect(); if (r.top < f.top || r.bottom > f.bottom) t.scrollTop += r.top - f.top - f.height / 3; }
      if (pane) pane.scrollTop = y;
    }
    function drawAsk() {
      var a = cur, word = a.mark === '·' ? (live.state === 'done' ? 'ไม่ได้ตอบ' : 'ยังไม่ตอบ') : live && a.mark === '✎' ? 'ข้อเขียน' : a.mark === '✓' ? 'ถูก' : a.mark === '✎' ? 'ครูตรวจเอง' : a.ans === '-' ? 'ไม่ได้ตอบ' : 'ผิด';
      title.textContent = 'ข้อ ' + a.no + ' '; title.appendChild(el('span', a.mark === '✓' ? 'ok' : a.mark === '✎' ? 'wait' : a.mark === '·' ? 'notyet' : 'bad', word));
      body.textContent = ''; to = body; body.classList.remove('has-p');
      if (state === 'load') { body.appendChild(el('p', 'meta', 'กำลังโหลดโจทย์')); return; }
      if (live && !a.id) { warn(a.mark === '✎' ? 'ข้อเขียน ยังแสดงโจทย์ไม่ได้ เพราะหน้าสอบของเด็กไม่ได้ส่งรหัสข้อมา' : 'เด็กอยู่ข้อนี้และยังไม่ตอบ โจทย์จะแสดงเมื่อเด็กตอบ เพราะหน้าสอบของเด็กไม่ได้ส่งรหัสข้อมา'); if (a.mark === '✎') wordLine(); return; }
      var q = find(a), fits = q && (a.mark === '·' ? true : a.mark === '✎' ? q.type === 'writing' : q.type !== 'writing' && same(q, a));
      if (!q || (!a.id && !fits)) {
        if (live) warn(state === 'fail' ? 'โหลดโจทย์ไม่สำเร็จ' : 'ไม่พบโจทย์ข้อนี้ในคลัง');
        else warn(state === 'fail' ? 'โหลดโจทย์ไม่สำเร็จ แสดงเฉพาะที่บันทึกไว้ตอนสอบ' : q ? 'หาโจทย์ที่ตรงกับข้อนี้ไม่ได้ เพราะโจทย์ถูกแก้หรือซ่อนหลังสอบ แสดงเฉพาะที่บันทึกไว้' : 'ไม่พบโจทย์ข้อนี้ในคลังแล้ว แสดงเฉพาะที่บันทึกไว้ตอนสอบ');
        if (state === 'fail') body.appendChild(askBtn('btn ghost sm av-again', 'โหลดอีกครั้ง', load));
        if (a.mark === '✎') { if (live) wordLine(); } else if (a.mark !== '·') recorded(a);
        return;
      }
      if (!a.id) warn('ผลสอบเก่าไม่ได้เก็บรหัสข้อ โจทย์นี้หาจากลำดับข้อ อาจไม่ตรงถ้ามีการซ่อนหรือแก้โจทย์หลังสอบ');
      else if (!fits) { warn(live ? 'โจทย์ข้อนี้ถูกแก้หลังเด็กเริ่มสอบ ด้านล่างคือโจทย์ปัจจุบัน ส่วนที่เด็กเห็นเป็นแบบนี้' : 'โจทย์ข้อนี้ถูกแก้หลังสอบ ด้านล่างคือโจทย์ปัจจุบัน ส่วนที่เด็กเห็นตอนสอบเป็นแบบนี้'); recorded(a); }
      var blank = (/^\((\d+)\)$/.exec(String(q.question).trim()) || [])[1];
      if (src.part === 'full') body.appendChild(el('p', 'meta', PART_NAMES[q.part] || q.part));
      passage(q, blank);
      var qt = to.appendChild(el('div', 'q-q' + (q.type === 'writing' ? ' long' : '')));
      if (blank) qt.textContent = 'ช่องที่ (' + blank + ')'; else rich(qt, q.question);
      if (q.type === 'writing') {
        if (live) wordLine(); else to.appendChild(el('p', 'meta', 'คำตอบของเด็กอยู่ใต้ส่วนนี้'));
        if ((q.rubric_th || []).length) { to.appendChild(el('p', 'q-sub', 'เกณฑ์ให้คะแนน' + (q.points ? ' เต็ม ' + q.points + ' คะแนน' : ''))); var ru = to.appendChild(el('ul', 'q-rubric')); q.rubric_th.forEach(function (x) { ru.appendChild(el('li', null, x)); }); }
        if (q.sample) { to.appendChild(el('p', 'q-sub', 'คำตอบตัวอย่าง')); to.appendChild(el('div', 'essay-text', q.sample)).lang = 'en'; }
        why(q); return;
      }
      if (q.type === 'fill' || !q.choices) { recorded(a); why(q); return; }
      var ul = to.appendChild(el('ul', 'av-ch'));
      q.choices.forEach(function (c, i) {
        var key = i === q.answer, mine = fits && keyOf(q, i) === a.ans, li = ul.appendChild(el('li', key ? 'key' : mine ? 'miss' : ''));
        li.appendChild(el('b', 'av-k', keyOf(q, i))); li.appendChild(el('span', 'av-t', (q.part === 'paragraph-organization' ? 'ประโยค ' : '') + c));
        if (mine) li.appendChild(withIcon(el('span', 'av-tag ' + (key ? 'ok' : 'bad')), key ? 'check' : 'x', 'เด็กตอบ'));
        if (key) li.appendChild(withIcon(el('span', 'av-tag ok'), 'check', 'เฉลย'));
      });
      if (a.ans === '-') to.appendChild(el('p', 'av-none', 'เด็กไม่ได้ตอบข้อนี้'));
      why(q);
    }
    var wordsAt = null;
    function wordLine() { wordsAt = to.appendChild(el('p', 'av-words')); sayWords(); to.appendChild(el('p', 'meta', 'ระหว่างสอบเห็นเฉพาะจำนวนคำ อ่านข้อความได้หลังเด็กส่ง')); }
    function sayWords() { if (wordsAt) put(wordsAt, 'เด็กเขียนแล้ว ' + (live.words || 0) + ' คำ'); }
    function load() {
      state = 'load'; paint();
      fetchBank(src.level).then(function () { state = 'ok'; }, function () { state = 'fail'; }).then(function () { if (box.isConnected || !box.parentNode) paint(); });
    }
    if (src) load(); else paint();
    box.start = function () { paint(); cur.btn.focus({ preventScroll: true }); };
    // ดูสด: รับคำตอบชุดใหม่ โดยคงข้อที่ดู ตัวกรอง บทอ่านที่กาง และโฟกัส วาดโจทย์ใหม่เฉพาะเมื่อข้อที่ดูอยู่เปลี่ยน
    box.body = body;
    box.update = function (fresh, now) {
      var old = {}, was = cur, wasDone = live.state === 'done', on = document.activeElement, inside = box.contains(on), onCur = on === was.btn;
      var back2 = body.contains(on) && (on.tagName === 'SUMMARY' ? 'summary' : on.classList.contains('av-pt') ? '.av-pt' : '');
      live.cur = now.cur; live.words = now.words; live.state = now.state;
      list.forEach(function (a) { old[a.no] = a; });
      fresh.forEach(function (a) { var o = old[a.no]; if (o) { a.btn = o.btn; delete old[a.no]; dress(a); } else numBtn(a); });
      Object.keys(old).forEach(function (n) { old[n].btn.remove(); });
      fresh.forEach(function (a, i) { if (g.children[i] !== a.btn) g.insertBefore(a.btn, g.children[i] || null); });
      list = fresh; bad = list.filter(function (a) { return a.mark === '✗'; });
      cur = follow && at(live.cur) || at(was.no) || bad[0] || list[0];
      countSeg(); paintNums(); sayWords();
      if (wasDone !== (live.state === 'done') || [cur.no, cur.id, cur.ans, cur.mark].join() !== [was.no, was.id, was.ans, was.mark].join()) { paintAsk(); if (cur.no !== was.no) toTop(); } else paintBar();
      if (cur.no !== was.no && cur.btn.offsetTop + cur.btn.offsetHeight > g.offsetTop + g.scrollTop + g.clientHeight) g.scrollTop = g.scrollHeight;
      if (follow && onCur) cur.btn.focus({ preventScroll: true });
      if (inside && (!box.contains(document.activeElement) || document.activeElement.disabled || document.activeElement.hidden)) (back2 && body.querySelector(back2) || cur.btn).focus({ preventScroll: true });
    };
    return box;
  }
  function showAnswers(s) {
    var box = el('div'), list = readAnswers(s);
    box.appendChild(el('p', 'meta', s.exam + ' · ' + s.nick + ' · ' + shortDate(s.sentAt) + ' · ได้ ' + s.score + '/' + s.total));
    if (isRepeat(s)) box.appendChild(el('p', 'meta', 'ทำซ้ำ เคยเจอข้อเหล่านี้มาแล้ว ' + seen[s.id].old + ' จาก ' + seen[s.id].n + ' ข้อ ไม่นับในคะแนนเฉลี่ย'));
    if (!list.length) box.appendChild(el('p', 'av-warn', 'ไม่มีข้อมูลคำตอบรายข้อ'));
    // ชุดเต็ม: คะแนนรายพาร์ตอยู่หน้ารายการ และคำตอบ Writing อยู่ท้ายรายการ แยกออกจากข้อที่ผิด
    var wrong = s.wrong ? s.wrong.split(' ; ') : [], byPart = /^คะแนนรายพาร์ต /.test(wrong[0]) ? wrong.shift() : '', essays = [];
    while (wrong.length && /^Writing \(\d+ คำ\) /.test(wrong[wrong.length - 1])) essays.unshift(wrong.pop());
    if (byPart) {
      var pl = el('ul', 'part-scores');
      byPart.replace('คะแนนรายพาร์ต ', '').split(', ').forEach(function (p) { var m = /^(.*) (\d+\/\d+)$/.exec(p), li = el('li', null, m ? m[1] : p); if (m) li.appendChild(el('b', null, m[2])); pl.appendChild(li); });
      box.appendChild(pl);
    }
    var view = list.length ? box.appendChild(answerView(s, list, wrong)) : null;
    essays.forEach(function (w) {
      var m = /^Writing \((\d+) คำ\) ([\s\S]*)$/.exec(w), none = m[1] === '0' && m[2] === '-';
      box.appendChild(el('div', 'chart-title', 'คำตอบ Writing ของ ' + s.nick + (none ? '' : ' ' + m[1] + ' คำ')));
      box.appendChild(el('p', 'meta', 'ครูตรวจเอง ยังไม่รวมในคะแนน ' + s.score + '/' + s.total));
      var tx = el('div', 'essay-text', none ? '(ไม่ได้เขียน)' : m[2]); if (!none) tx.lang = 'en'; box.appendChild(tx);
    });
    if (wrong.length && !list.length) {
      box.appendChild(el('div', 'chart-title', 'ข้อที่ผิด: เด็กตอบอะไร และเฉลยคืออะไร'));
      var ul = el('ul', 'wrong-list');
      wrong.forEach(function (w) { ul.appendChild(el('li', null, w)); });
      box.appendChild(ul);
    }
    openModal('คำตอบรายข้อ', box, true);
    if (view) view.start();
  }
  // ลบแถวออกจาก Google Sheet จริง ต้องยืนยันในหน้าต่างนี้ก่อน และรอหลังบ้านลบสำเร็จแล้วค่อยเอาออกจากจอ
  function deleteScores(list) {
    if (!list.length) return;
    var one = list.length === 1 ? list[0] : null, yesText = one ? 'ลบถาวร' : 'ลบถาวร ' + list.length + ' แถว';
    var box = el('div', 'del-score'), err = el('p', 'error'), act = el('div', 'mactions');
    if (one) {
      var dl = el('dl', 'del-facts');
      [['ชื่อเล่น', one.nick + ' · ' + one.grade], ['ชุดข้อสอบ', one.exam], ['คะแนน', one.score + '/' + one.total], ['เวลาส่ง', shortDate(one.sentAt)]].forEach(function (x) {
        dl.appendChild(el('dt', null, x[0])); dl.appendChild(el('dd', null, x[1]));
      });
      box.appendChild(dl);
    } else {
      var ul = el('ul', 'del-list'); ul.tabIndex = 0; ul.setAttribute('aria-label', 'แถวที่จะลบ');
      list.forEach(function (s) { ul.appendChild(el('li', null, s.nick + ' · ' + s.exam + ' · ' + s.score + '/' + s.total + ' · ' + shortDate(s.sentAt))); });
      box.appendChild(ul);
    }
    box.appendChild(el('p', null, LIVE ? (one ? 'แถวนี้' : 'ทั้ง ' + list.length + ' แถวนี้') + 'จะถูกลบออกจาก Google Sheet และกู้คืนจากเว็บไม่ได้ ถ้าแค่ไม่อยากให้แสดง ใช้ปุ่มซ่อนแทน' : 'ตัวอย่าง: ลบเฉพาะข้อมูลสมมติในเครื่องนี้'));
    err.setAttribute('role', 'alert'); box.appendChild(err);
    var no = el('button', 'btn ghost', 'ยกเลิก'), yes = el('button', 'btn danger', yesText);
    no.type = yes.type = 'button';
    no.addEventListener('click', closeModal);
    yes.addEventListener('click', function () {
      if (yes.disabled) return;
      yes.disabled = true; yes.textContent = 'กำลังลบ…'; err.textContent = '';
      if (LIVE) status('กำลังลบคะแนน…', 'busy');
      var items = list.map(function (s) { return { id: s.id, part: s.part }; });
      (LIVE ? api.office(pin, 'deleteScores', { items: items }) : Promise.resolve()).then(function () {
        db.scores = db.scores.filter(function (x) { return list.indexOf(x) < 0; });
        if (LIVE) status('ลบออกจาก Google Sheet แล้ว ✓', 'ok'); else save();
        renderScores(); renderDesk(); renderRoster();
        if (box.isConnected && !$('modal').hidden) { lastFocus = $('csv'); closeModal(); }
        toast(one ? 'ลบคะแนนของ ' + one.nick + ' แล้ว' : 'ลบ ' + list.length + ' แถวแล้ว');
      }).catch(function (e) {
        var msg = e.message === 'unknown op' ? 'ยังลบไม่ได้ เพราะ Apps Script เป็นเวอร์ชันเก่า: วางโค้ด Code.gs ใหม่ แล้ว Deploy > Manage deployments > New version'
          : ERR[e.message] || 'ลบไม่สำเร็จ ลองใหม่อีกครั้ง';
        status('ลบคะแนนไม่สำเร็จ', 'bad');
        err.textContent = msg; yes.disabled = false; yes.textContent = yesText;
        if (!box.isConnected || $('modal').hidden) toast(msg);
      });
    });
    act.appendChild(no); act.appendChild(yes); box.appendChild(act);
    openModal(one ? 'ลบคะแนนนี้ถาวรใช่ไหม' : 'ลบ ' + list.length + ' แถวนี้ถาวรใช่ไหม', box);
    setTimeout(function () { no.focus(); }, 0); // กด Enter พลาดจะเป็นการยกเลิก
  }

  // แถวที่ติ๊กเลือกไว้ (เฉพาะที่เห็นในตารางตอนนี้ เปลี่ยนตัวกรองแล้วแถวที่หายไปจะหลุดจากการเลือก)
  var picked = [];
  function paintPicked(rows) {
    var all = $('pick-all'), n = picked.length;
    if (all) { all.checked = n > 0 && n === rows.length; all.indeterminate = n > 0 && n < rows.length; all.disabled = !rows.length; }
    $('pick-bar').hidden = !n; $('pick-count').textContent = 'เลือกไว้ ' + n + ' แถว';
  }
  function pickBox(label, on, fn) {
    var l = el('label', 'pick-cell'), i = el('input');
    i.type = 'checkbox'; i.checked = on; i.setAttribute('aria-label', label); i.addEventListener('change', function () { fn(i.checked); });
    l.appendChild(i); return l;
  }
  function canMove() { return db.students.length > 0 && (!LIVE || rosterTab.on); }
  // มีรายชื่อแล้ว: เลือกว่าคะแนนนี้เป็นของนักเรียนคนไหน (เปลี่ยนทั้งชื่อและชั้น) แทนการพิมพ์ชื่อใหม่
  function moveScore(s) {
    var f = el('form', 'mform'), n = db.scores.filter(function (x) { return x.nick === s.nick && x.grade === s.grade; }).length;
    f.appendChild(el('p', null, 'คะแนนชื่อ "' + s.nick + '" ชั้น ' + s.grade + ' เป็นของนักเรียนคนไหน'));
    f.appendChild(el('label', null, 'นักเรียนในรายชื่อ')).htmlFor = 'mv-to';
    var sel = el('select'); sel.id = 'mv-to'; sel.required = true; sel.appendChild(new Option('เลือกชื่อ', ''));
    GRADES.forEach(function (g) {
      var in_ = db.students.filter(function (x) { return x.grade === g; }); if (!in_.length) return;
      var og = el('optgroup'); og.label = g; in_.forEach(function (x) { og.appendChild(new Option(fullName(x), x.id)); }); sel.appendChild(og);
    });
    var now = db.students.filter(function (x) { return x.nick === s.nick && x.grade === s.grade; })[0]; if (now) sel.value = now.id;
    f.appendChild(sel);
    var all = el('label', 'check-inline'), box = el('input'); box.type = 'checkbox'; box.checked = true;
    all.appendChild(box); all.appendChild(document.createTextNode(' ย้ายทุกแถวที่ใช้ชื่อนี้ (' + n + ' แถว)')); f.appendChild(all);
    var err = el('p', 'error'); err.setAttribute('role', 'alert'); f.appendChild(err);
    var act = el('div', 'mactions'), ok = el('button', 'btn', 'ย้ายคะแนน'); ok.type = 'submit'; act.appendChild(ok); f.appendChild(act);
    f.addEventListener('submit', function (e) {
      e.preventDefault(); var to = db.students.filter(function (x) { return x.id === sel.value; })[0], old = s.nick, g = s.grade, every = box.checked; if (!to || ok.disabled) return;
      ok.disabled = true; ok.textContent = 'กำลังย้าย…'; err.textContent = '';
      // รอชีตตอบก่อน ถ้าบันทึกไม่สำเร็จ หน้าจอต้องไม่แสดงว่าย้ายแล้ว
      scoreCall({ id: s.id, nick: to.nick, grade: to.grade, all: every }).then(function (saved) {
        if (!saved) { err.textContent = 'ย้ายไม่สำเร็จ ลองใหม่อีกครั้ง'; ok.disabled = false; ok.textContent = 'ย้ายคะแนน'; return; }
        db.scores.forEach(function (x) {
          if (x !== s && !(every && x.nick === old && x.grade === g)) return;
          x.nick = to.nick; x.grade = to.grade; if (x.unlisted) { x.unlisted = false; x.hidden = false; }
        });
        save(); if (f.isConnected) closeModal(); renderScores(); renderDesk(); renderRoster(); toast('ย้ายคะแนนให้ ' + to.nick + ' แล้ว');
      });
    });
    openModal('ย้ายคะแนน', f); setTimeout(function () { sel.focus(); }, 0);
  }
  function renameScore(s) {
    if (canMove()) { moveScore(s); return; }
    var f = el('form', 'mform');
    f.innerHTML = '<label>ชื่อเล่นที่ถูกต้อง</label><input name="nick" aria-label="ชื่อเล่น" required maxlength="40"><label class="check-inline"><input type="checkbox" name="all" checked> แก้ทุกแถวที่ใช้ชื่อนี้</label><div class="mactions"><button class="btn" type="submit">บันทึก</button></div>';
    f.nick.value = s.nick;
    f.addEventListener('submit', function (e) {
      e.preventDefault(); var old = s.nick, v = f.nick.value.trim(); if (!v) return;
      db.scores.forEach(function (x) { if (x === s || (f.all.checked && x.nick === old && x.grade === s.grade)) x.nick = v; });
      scoreCall({ id: s.id, nick: v, all: f.all.checked });
      save(); closeModal(); renderScores(); renderDesk(); renderRoster(); toast('แก้ชื่อแล้ว');
    });
    openModal('แก้ชื่อเล่น', f);
  }
  function csv() {
    var rows = [['เวลาส่ง', 'ระดับชั้น', 'ชื่อเล่น', 'ชุดข้อสอบ', 'คะแนน', 'เต็ม', 'เวลาที่ใช้']];
    filteredScores().forEach(function (s) { rows.push([s.sentAt, s.grade, s.nick, s.exam, s.score, s.total, s.timeUsed]); });
    var text = '\ufeff' + rows.map(function (r) { return r.map(function (v) { v = String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(','); }).join('\n');
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' })); a.download = 'คะแนน-' + ymd(new Date()) + '.csv';
    document.body.appendChild(a); a.click(); a.remove();
  }

  /* =============== นักเรียน =============== */
  var selStudent = null;
  // สร้างรายชื่อจากชื่อที่เคยส่งคะแนนมาแล้ว (ใช้ตอนเริ่มต้น)
  function importRoster() {
    var have = {}, added = 0;
    db.students.forEach(function (s) { have[s.grade + '|' + s.nick] = true; });
    db.scores.forEach(function (x) {
      var k = x.grade + '|' + x.nick;
      if (!have[k] && x.nick) { have[k] = true; db.students.push({ id: uid(), nick: x.nick, grade: x.grade }); added++; }
    });
    save(); renderRoster(); toast(added ? 'เพิ่ม ' + added + ' คนจากประวัติการส่งคะแนน' : 'ไม่มีชื่อใหม่ให้เพิ่ม');
  }
  function fullName(s) { return [s.nick, s.en, s.emoji].filter(Boolean).join(' '); }
  function renderRoster() {
    noteSeen(); renderTeam();
    var box = $('roster'), q = $('roster-q').value.trim().toLowerCase(); box.textContent = '';
    $('import-roster').hidden = LIVE && rosterTab.on; // มีรายชื่อจริงแล้ว ไม่ดึงชื่อกวนจากคะแนนกลับเข้ามา
    var tip = $('roster-tip');
    tip.textContent = rosterTab.skipped ? 'แท็บ "รายชื่อ" ใน Google Sheet มี ' + rosterTab.skipped + ' แถวที่ใช้ไม่ได้ ตรวจว่าชั้นเป็น ป.6 ถึง ม.6 มีชื่อเล่น และชื่อไม่ซ้ำในชั้นเดียวกัน'
      : LIVE && !rosterTab.tab ? 'ตอนนี้นักเรียนยังพิมพ์ชื่อเองได้ จนกว่าจะ Deploy โค้ด Code.gs รุ่นใหม่ใน Apps Script'
      : LIVE && !rosterTab.on ? 'แท็บ "รายชื่อ" ใน Google Sheet ยังว่าง นักเรียนจึงยังพิมพ์ชื่อเองได้ เปิดแท็บได้จากเมนู "ห้องพักครู" ในชีต' : '';
    tip.hidden = !tip.textContent;
    if (!db.students.length) {
      box.appendChild(el('p', 'meta', 'ยังไม่มีรายชื่อนักเรียน กด "+ เพิ่มนักเรียน" หรือ "ดึงชื่อจากคะแนน" ด้านบน'));
      $('student-detail').textContent = '';
      $('student-detail').appendChild(el('p', 'meta', 'เพิ่มรายชื่อแล้ว นักเรียนจะเลือกชื่อตัวเองได้ตอนเริ่มทำข้อสอบ และครูดูพัฒนาการรายคนได้ที่นี่'));
      return;
    }
    var grades = uniq(db.students.map(function (s) { return s.grade; })).sort();
    grades.forEach(function (g) {
      var found = db.students.filter(function (s) { return s.grade === g && (!q || (fullName(s) + ' ' + g).toLowerCase().indexOf(q) >= 0); });
      if (!found.length) return;
      box.appendChild(el('div', 'roster-g', g + ' (' + found.length + ')'));
      found.forEach(function (s) {
        var mine = db.scores.filter(function (x) { return !x.hidden && x.nick === s.nick && x.grade === s.grade; });
        var b = el('button', 'roster-item' + (selStudent === s.id ? ' on' : '')); b.type = 'button';
        b.appendChild(el('span', null, fullName(s)));
        b.appendChild(el('span', 'meta', mine.length ? mine.length + ' ครั้ง · ' + sinceText(daysSince(s)).replace('ส่งล่าสุด ', '').replace('ส่ง', '') : 'ยังไม่เคยส่ง'));
        b.addEventListener('click', function () {
          selStudent = s.id; renderRoster();
          var on = box.querySelector('.roster-item.on'), det = $('student-detail');
          if (on) on.focus({ preventScroll: true });
          // จอแคบ: รายละเอียดอยู่ใต้รายชื่อทั้งหมด เลื่อนลงไปให้เห็นคนที่เพิ่งเลือก
          if (det.getBoundingClientRect().top >= box.getBoundingClientRect().bottom) det.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
        });
        box.appendChild(b);
      });
    });
    if (!box.children.length) box.appendChild(el('p', 'meta', 'ไม่พบชื่อที่ค้นหา'));
    if (!db.students.some(function (s) { return s.id === selStudent; })) { selStudent = db.students[0].id; return renderRoster(); }
    renderStudent();
  }
  function renderStudent() {
    var box = $('student-detail'); box.textContent = '';
    var s = db.students.filter(function (x) { return x.id === selStudent; })[0]; if (!s) return;
    var mine = db.scores.filter(function (x) { return !x.hidden && x.nick === s.nick && x.grade === s.grade; }).sort(function (a, b) { return a.sentAt < b.sentAt ? -1 : 1; });
    var head = el('div', 'panel-head'); head.appendChild(el('h3', null, fullName(s) + ' · ' + s.grade));
    var fresh = mine.filter(function (x) { return !isRepeat(x); }), again = mine.length - fresh.length;
    head.appendChild(el('span', 'meta', 'ทำ ' + mine.length + ' ครั้ง · เฉลี่ย ' + avgPct(fresh) + '%' + (again ? ' ไม่รวมทำซ้ำ ' + again + ' ครั้ง' : '')));
    box.appendChild(head);
    var ops = el('div', 'student-ops'), ed = withIcon(el('button', 'btn ghost sm'), 'pen', 'แก้ไข'), rm = withIcon(el('button', 'btn ghost sm'), 'trash', 'ลบชื่อ');
    ed.type = rm.type = 'button';
    ed.addEventListener('click', function () { studentForm(s); }); rm.addEventListener('click', function () { removeStudent(s, mine.length); });
    ops.appendChild(ed); ops.appendChild(rm); box.appendChild(ops);
    if (!mine.length) { box.appendChild(el('p', 'meta', 'ยังไม่เคยส่งข้อสอบ')); return; }
    box.appendChild(el('div', 'chart-title', 'พัฒนาการ (% คะแนนแต่ละครั้ง)'));
    box.appendChild(lineChart(mine));
    box.appendChild(el('div', 'chart-title', 'คะแนนเฉลี่ยรายพาร์ต'));
    var parts = {};
    fresh.forEach(function (x) { if (x.total > 0) (parts[x.part] = parts[x.part] || []).push(x.score / x.total); });
    var bars = el('div', 'hbars');
    Object.keys(parts).map(function (p) { return [p, parts[p].reduce(function (a, b) { return a + b; }, 0) / parts[p].length, parts[p].length]; })
      .sort(function (a, b) { return a[1] - b[1]; })
      .forEach(function (p, i) {
        var row = el('div', 'hbar' + (i === 0 && p[1] < .7 ? ' weak' : ''));
        row.appendChild(el('span', 'hbar-l', p[0]));
        var track = el('span', 'hbar-t'); var fill = el('i'); fill.style.width = Math.round(p[1] * 100) + '%'; track.appendChild(fill); row.appendChild(track);
        row.appendChild(el('span', 'hbar-v', Math.round(p[1] * 100) + '%'));
        row.title = p[0] + ': เฉลี่ย ' + Math.round(p[1] * 100) + '% จาก ' + p[2] + ' ครั้ง';
        bars.appendChild(row);
      });
    box.appendChild(bars);
    var weak = bars.querySelector('.weak');
    if (weak) box.appendChild(el('p', 'tip', 'พาร์ตที่ควรฝึกเพิ่ม: ' + weak.firstChild.textContent));
    box.appendChild(el('div', 'chart-title', 'หัวข้อที่ควรเสริม'));
    var tb = box.appendChild(el('div')); tb.appendChild(el('p', 'meta', 'กำลังโหลดหัวข้อ...'));
    topicStats(mine).then(function (list) {
      if (!tb.isConnected) return;
      tb.textContent = '';
      var bad = list.filter(function (g) { return g.n >= TOPIC_MIN && g.ok / g.n < .7; }), few = list.filter(function (g) { return g.n < TOPIC_MIN; }).length;
      if (!bad.length) tb.appendChild(el('p', 'meta', list.length > few ? 'ยังไม่มีหัวข้อที่ตอบถูกต่ำกว่า 70%' : 'ข้อมูลยังน้อย ยังสรุปรายหัวข้อไม่ได้'));
      else tb.appendChild(topicBars(bad));
      tb.appendChild(el('p', 'meta', 'นับแต่ละข้อเฉพาะครั้งแรกที่เจอ' + (few ? ' และไม่แสดง ' + few + ' หัวข้อที่ทำไม่ถึง ' + TOPIC_MIN + ' ข้อ' : '')));
    }).catch(function () { if (tb.isConnected) { tb.textContent = ''; tb.appendChild(el('p', 'meta', 'โหลดหัวข้อไม่สำเร็จ ลองเปิดหน้านี้ใหม่')); } });
  }

  /* ---------- จุดอ่อนรายหัวข้อ: จับคู่รหัสข้อกับ topic ในคลัง แล้วจัดกลุ่มแบบเดียวกับที่เด็กเห็น (recommend.js) ---------- */
  var TOPIC_MIN = 5, topicsReq = null, teamTurn = 0;
  function getTopics() { return topicsReq || (topicsReq = getFile('data/topics.json').catch(function (e) { topicsReq = null; throw e; })); }
  // คืน [{ id, name, th, n, ok, who: { 'ชื่อ ชั้น': { n, ok } } }] ถูกน้อยสุดอยู่บน
  function topicStats(rows) {
    rows = rows.filter(function (s) { return s.answers && sourceOf(s); });
    return Promise.all([getTopics()].concat(uniq(rows.map(function (s) { return sourceOf(s).level; })).map(fetchBank))).then(function (r) {
      var topics = r[0], qs = {}, by = {}, met = {};
      rows.slice().sort(function (a, b) { return a.sentAt < b.sentAt ? -1 : 1; }).forEach(function (s) {
        var src = sourceOf(s), list = readAnswers(s), me = s.nick + ' ' + s.grade, m = met[me] || (met[me] = {});
        var map = qs[src.level]; if (!map) { map = qs[src.level] = {}; bankRaw[src.level].questions.forEach(function (q) { map[q.id] = q; }); }
        var order = list.some(function (a) { return !a.id; }) ? oldOrder(src.level, src.part, list.length) : [];
        list.forEach(function (a) {
          var id = a.id || order[a.no - 1], q = id && (map[id] || (db.edits || {})[id]); if (!q || a.mark === '✎' || m[id]) return;
          m[id] = true;
          var g = window.examRecommend.groupOf(q, topics); if (!g) return;
          var x = by[g.id] || (by[g.id] = { id: g.id, name: g.name, th: g.th, n: 0, ok: 0, who: {} }), w = x.who[me] || (x.who[me] = { n: 0, ok: 0 });
          x.n++; w.n++; if (a.mark === '✓') { x.ok++; w.ok++; }
        });
      });
      return Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return a.ok / a.n - b.ok / b.n || b.n - a.n; });
    });
  }
  function topicBars(list) {
    var bars = el('div', 'hbars');
    list.forEach(function (g) {
      var pc = Math.floor(100 * g.ok / g.n), row = el('div', 'hbar topic' + (pc < 50 ? ' weak' : '')), l = el('span', 'hbar-l'), t = el('span', 'hbar-t'), f = el('i');
      l.appendChild(el('b', null, g.name)).lang = 'en'; l.appendChild(el('span', 'meta', g.th));
      f.style.width = pc + '%'; t.appendChild(f); row.appendChild(l); row.appendChild(t);
      row.appendChild(el('span', 'hbar-v', pc + '%')); row.appendChild(el('span', 'meta hbar-n', 'ถูก ' + g.ok + ' จาก ' + g.n + ' ข้อ')); bars.appendChild(row);
      if (g.note) bars.appendChild(el('p', 'meta hbar-who', g.note));
    });
    return bars;
  }
  // ทั้งกลุ่ม: เลือกตามชั้นหรือตามคาบ แล้วดูหัวข้อที่ผิดร่วมกัน
  function renderTeam() {
    var sel = $('team-pick'), box = $('team-topics'), was = sel.value, mine = ++teamTurn;
    sel.textContent = ''; sel.appendChild(new Option('ทุกคน', ''));
    uniq(db.students.map(function (s) { return s.grade; })).sort().forEach(function (g) { sel.appendChild(new Option('ชั้น ' + g, 'g:' + g)); });
    db.classes.filter(function (c) { return c.type === 'group' && c.students.length; }).forEach(function (c) { sel.appendChild(new Option('คาบ ' + c.name, 'c:' + c.id)); });
    sel.value = was; if (sel.selectedIndex < 0) sel.value = '';
    var v = sel.value, cls = v.indexOf('c:') === 0 && db.classes.filter(function (c) { return c.id === v.slice(2); })[0];
    var people = db.students.filter(function (s) { return !v || (cls ? cls.students.indexOf(s.id) >= 0 : s.grade === v.slice(2)); });
    var rows = people.reduce(function (a, s) { return a.concat(rowsOf(s)); }, []);
    if (!rows.length) { box.textContent = ''; box.appendChild(el('p', 'meta', 'กลุ่มนี้ยังไม่มีคะแนน')); return; }
    if (!box.firstChild) box.appendChild(el('p', 'meta', 'กำลังโหลดหัวข้อ...'));
    topicStats(rows).then(function (list) {
      if (mine !== teamTurn) return;
      box.textContent = '';
      var bad = list.filter(function (g) { return g.n >= TOPIC_MIN && g.ok / g.n < .7; });
      bad.forEach(function (g) {
        var low = Object.keys(g.who).map(function (k) { return { k: k, x: g.who[k] }; }).filter(function (p) { return p.x.n > 1 && p.x.ok / p.x.n < .7; }).sort(function (a, b) { return a.x.ok / a.x.n - b.x.ok / b.x.n; });
        g.note = low.length ? 'ควรเสริม: ' + low.slice(0, 6).map(function (p) { return p.k + ' ' + p.x.ok + '/' + p.x.n; }).join(', ') + (low.length > 6 ? ' และอีก ' + (low.length - 6) + ' คน' : '') : '';
      });
      if (!bad.length) { box.appendChild(el('p', 'meta', 'ยังไม่มีหัวข้อที่กลุ่มนี้ตอบถูกต่ำกว่า 70% (นับหัวข้อที่มีคำตอบตั้งแต่ ' + TOPIC_MIN + ' ข้อ)')); return; }
      box.appendChild(topicBars(bad.slice(0, 3)));
      if (bad.length > 3) { var d = box.appendChild(el('details', 'more-topics')); d.appendChild(el('summary', null, 'ดูอีก ' + (bad.length - 3) + ' หัวข้อ')); d.appendChild(topicBars(bad.slice(3))); }
      box.appendChild(el('p', 'meta', 'นับแต่ละข้อเฉพาะครั้งแรกที่นักเรียนแต่ละคนเจอ'));
    }).catch(function () { if (mine === teamTurn) { box.textContent = ''; box.appendChild(el('p', 'meta', 'โหลดหัวข้อไม่สำเร็จ ลองเปิดหน้านี้ใหม่')); } });
  }
  function lineChart(rows) {
    var W = 560, H = 190, L = 34, R = 12, T = 12, B = 26, ns = 'http://www.w3.org/2000/svg';
    var wrap = el('div', 'chart'), svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', 'กราฟพัฒนาการคะแนน');
    function mk(tag, attrs) { var e = document.createElementNS(ns, tag); for (var k in attrs) e.setAttribute(k, attrs[k]); svg.appendChild(e); return e; }
    var x = function (i) { return rows.length === 1 ? (L + W - R) / 2 : L + i * (W - L - R) / (rows.length - 1); };
    var y = function (v) { return T + (1 - v) * (H - T - B); };
    [0, .5, 1].forEach(function (v) {
      mk('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), class: 'grid' });
      mk('text', { x: L - 6, y: y(v) + 4, class: 'axis', 'text-anchor': 'end' }).textContent = Math.round(v * 100) + '%';
    });
    var d = rows.map(function (r, i) { return (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(r.score / r.total).toFixed(1); }).join(' ');
    mk('path', { d: d, class: 'line' });
    var tip = el('div', 'chart-tip'); tip.hidden = true;
    rows.forEach(function (r, i) {
      var cx = x(i), cy = y(r.score / r.total);
      mk('circle', { cx: cx, cy: cy, r: 4.5, class: 'pt' });
      var hit = mk('circle', { cx: cx, cy: cy, r: 14, class: 'hit' });
      hit.addEventListener('pointerenter', function () {
        tip.hidden = false; tip.textContent = '';
        tip.appendChild(el('b', null, r.score + '/' + r.total + ' (' + Math.round(100 * r.score / r.total) + '%)'));
        tip.appendChild(el('div', null, setName(r))); tip.appendChild(el('div', 'meta', shortDate(r.sentAt)));
        tip.style.left = (cx / W * 100) + '%'; tip.style.top = (cy / H * 100) + '%';
      });
      hit.addEventListener('pointerleave', function () { tip.hidden = true; });
    });
    var first = rows[0], last = rows[rows.length - 1];
    mk('text', { x: L, y: H - 6, class: 'axis' }).textContent = shortDate(first.sentAt).split(' ').slice(0, 2).join(' ');
    if (rows.length > 1) mk('text', { x: W - R, y: H - 6, class: 'axis', 'text-anchor': 'end' }).textContent = shortDate(last.sentAt).split(' ').slice(0, 2).join(' ');
    wrap.appendChild(svg); wrap.appendChild(tip);
    return wrap;
  }
  // เพิ่ม แก้ ลบ ผ่านแท็บ "รายชื่อ" ในชีต (หลังบ้านรุ่นเก่ายังไม่มีแท็บ จึงบันทึกแบบเดิมไปก่อน)
  function studentCall(mode, s, was) {
    if (LIVE && rosterTab.tab) {
      status('กำลังบันทึก…', 'busy');
      return api.office(pin, 'student', { mode: mode, student: s, was: was || s }).then(function (res) {
        db.students = res.students || []; sent.students = snapshot('students');
        rosterTab.on = db.students.length > 0; rosterTab.skipped = res.skipped || 0;
        status('บันทึกลง Google Sheet แล้ว ✓', 'ok');
      }, function (e) { status('บันทึกรายชื่อไม่สำเร็จ', 'bad'); throw e; });
    }
    var dup = mode !== 'delete' && db.students.some(function (x) { return x.id !== s.id && x.grade === s.grade && x.nick.toLowerCase() === s.nick.toLowerCase(); });
    if (dup) return Promise.reject(new Error('dup-student'));
    if (mode === 'delete') db.students = db.students.filter(function (x) { return x.id !== s.id; });
    else if (mode === 'add') { s.id = uid(); db.students.push(s); }
    else db.students = db.students.map(function (x) { return x.id === s.id ? s : x; });
    save();
    return Promise.resolve();
  }
  function studentForm(old) {
    var f = el('form', 'mform');
    f.innerHTML = '<div class="row2"><div><label for="st-nick">ชื่อเล่น</label><input id="st-nick" name="nick" required maxlength="30"></div><div><label for="st-grade">ระดับชั้น</label><select id="st-grade" name="grade"></select></div></div>' +
      '<div class="row2"><div><label for="st-en">ชื่ออังกฤษ</label><input id="st-en" name="en" maxlength="30" autocomplete="off"></div><div><label for="st-emoji">อีโมจิ</label><input id="st-emoji" name="emoji" maxlength="16" autocomplete="off"></div></div>' +
      '<p class="meta"></p><p class="error" role="alert"></p><div class="mactions"><button class="btn" type="submit"></button></div>';
    GRADES.forEach(function (g) { f.grade.appendChild(new Option(g, g)); });
    if (old) {
      if (GRADES.indexOf(old.grade) < 0) f.grade.appendChild(new Option(old.grade, old.grade));
      f.nick.value = old.nick; f.grade.value = old.grade; f.en.value = old.en || ''; f.emoji.value = old.emoji || '';
    }
    f.querySelector('.meta').textContent = old ? 'ถ้าเปลี่ยนชื่อเล่นหรือชั้น คะแนนเดิมจะย้ายตามไปด้วย' : 'นักเรียนเลือกชื่อนี้จากรายการตอนเริ่มทำข้อสอบ ใช้แค่ชื่อเล่น ไม่ต้องใส่นามสกุล';
    var ok = f.querySelector('.btn'), err = f.querySelector('.error'), okText = ok.textContent = old ? 'บันทึก' : 'เพิ่ม';
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      if (ok.disabled) return;
      var s = { id: old ? old.id : '', nick: f.nick.value.replace(/\s+/g, ' ').trim(), grade: f.grade.value, en: f.en.value.replace(/\s+/g, ' ').trim(), emoji: f.emoji.value.trim() };
      if (!s.nick) { err.textContent = 'กรุณาใส่ชื่อเล่น'; f.nick.focus(); return; }
      ok.disabled = true; ok.textContent = 'กำลังบันทึก…'; err.textContent = '';
      studentCall(old ? 'edit' : 'add', s, old).then(function () {
        var renamed = old && (old.nick !== s.nick || old.grade !== s.grade), movable = !LIVE || rosterTab.tab;
        if (renamed) db.scores.forEach(function (x) {
          if (x.nick !== old.nick || x.grade !== old.grade) return;
          if (!movable && x.grade !== s.grade) return; // หลังบ้านรุ่นเก่าเปลี่ยนชั้นของคะแนนไม่ได้
          x.nick = s.nick; x.grade = s.grade; x._moved = true;
        });
        // หลังบ้านรุ่นเก่า: แก้ชื่อในคะแนนด้วยคำสั่งเดิม
        if (renamed && LIVE && !rosterTab.tab) { var one = db.scores.filter(function (x) { return x._moved; })[0]; if (one) scoreCall({ id: one.id, nick: s.nick, all: true }); }
        db.scores.forEach(function (x) {
          delete x._moved;
          if (x.unlisted && x.nick === s.nick && x.grade === s.grade) { x.unlisted = false; x.hidden = false; }
        });
        if (!LIVE) save();
        var me = db.students.filter(function (x) { return x.nick === s.nick && x.grade === s.grade; })[0]; if (me) selStudent = me.id;
        if (!old) $('roster-q').value = ''; // ชื่อที่เพิ่งเพิ่มต้องเห็นในรายการ แม้ค้นหาค้างไว้
        closeModal(); renderRoster(); renderScores(); renderDesk(); toast(old ? 'บันทึก ' + s.nick + ' แล้ว' : 'เพิ่ม ' + s.nick + ' แล้ว');
      }).catch(function (e2) { err.textContent = ERR[e2.message] || 'บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง'; ok.disabled = false; ok.textContent = okText; });
    });
    openModal(old ? 'แก้ไขนักเรียน' : 'เพิ่มนักเรียน', f);
  }
  function removeStudent(s, n) {
    var box = el('div'), err = el('p', 'error'), act = el('div', 'mactions'), no = el('button', 'btn ghost', 'ยกเลิก'), yes = el('button', 'btn danger', 'ลบชื่อ');
    box.appendChild(el('p', null, fullName(s) + ' ชั้น ' + s.grade + ' จะเลือกชื่อนี้ทำข้อสอบไม่ได้อีก' + (n ? ' คะแนนเดิม ' + n + ' ครั้งยังอยู่ในหน้าคะแนน' : '')));
    err.setAttribute('role', 'alert'); box.appendChild(err);
    no.type = yes.type = 'button'; no.addEventListener('click', closeModal);
    yes.addEventListener('click', function () {
      if (yes.disabled) return;
      yes.disabled = true; yes.textContent = 'กำลังลบ…'; err.textContent = '';
      studentCall('delete', s).then(function () {
        selStudent = null; lastFocus = $('add-student'); closeModal(); renderRoster(); renderDesk(); toast('ลบ ' + s.nick + ' ออกจากรายชื่อแล้ว');
      }).catch(function (e) { err.textContent = ERR[e.message] || 'ลบไม่สำเร็จ ลองใหม่อีกครั้ง'; yes.disabled = false; yes.textContent = 'ลบชื่อ'; });
    });
    act.appendChild(no); act.appendChild(yes); box.appendChild(act);
    openModal('ลบชื่อนี้ออกจากรายชื่อใช่ไหม', box); setTimeout(function () { no.focus(); }, 0);
  }

  /* =============== คลังโจทย์ (อ่านคลังจริงจาก data/*.json) =============== */
  var bankCache = {}, bankRaw = {}, bankLevel = 'p6';

  function bankOf(level) { return BANKS.filter(function (b) { return b[0] === level; })[0] || []; }
  // ลำดับข้อของชุดเต็ม: ทีละพาร์ต ข้อที่ใช้บทเดียวกันติดกัน Writing ท้ายสุด (ต้องตรงกับ setsFor + byPassage ใน app.js)
  function fullOrder(qs) {
    var parts = uniq(qs.map(function (q) { return q.part; })), flat = [];
    parts = parts.filter(function (p) { return p !== 'writing'; }).concat(parts.filter(function (p) { return p === 'writing'; }));
    parts.forEach(function (p) {
      var set = qs.filter(function (q) { return q.part === p; }), seen = {};
      set.forEach(function (q) {
        if (!q.passageId) { flat.push(q.id); return; }
        if (seen[q.passageId]) return;
        seen[q.passageId] = true;
        set.forEach(function (x) { if (x.passageId === q.passageId) flat.push(x.id); });
      });
    });
    return flat;
  }
  // ลำดับข้อของผลสอบเก่าที่ไม่มีรหัสข้อ (ข้อสอบก่อนมีระบบสุ่ม) part 'full' = ข้อสอบเต็มชุด
  // คลังที่เพิ่มข้อแล้ว: ตอนนั้นมีแค่ limit ข้อแรกของพาร์ต (pick ใน exams/index.json)
  function examOrder(level, part, limit) {
    var raw = bankRaw[level]; if (!raw) return [];
    var edits = db.edits || {}, seen = {}, qs = [], at = 0;
    raw.questions.forEach(function (q) {
      seen[q.id] = true; var e = edits[q.id];
      if (limit && q.part === part && ++at > limit) return;
      if (e && e.hidden && !q.hidden) return; // ข้อที่ hidden ในไฟล์ต้องนับเสมอ เพราะผลสอบเก่าอ้างตามลำดับ
      qs.push(e ? Object.assign({}, q, e) : q);
    });
    Object.keys(edits).forEach(function (id) {
      var e = edits[id];
      if (seen[id] || e.hidden || e.level !== level || !e.question || !Array.isArray(e.choices)) return;
      qs.push(Object.assign({ id: id }, e));
    });
    if (part === 'full') return fullOrder(qs);
    var set = qs.filter(function (q) { return q.part === part; });
    var groups = [], byPassage = {};
    set.forEach(function (q, i) {
      if (q.passageId) {
        if (!byPassage[q.passageId]) { byPassage[q.passageId] = []; groups.push(byPassage[q.passageId]); }
        byPassage[q.passageId].push(q.id);
      } else {
        var gi = Math.floor(i / 10);
        if (!groups[gi]) groups[gi] = [];
        groups[gi].push(q.id);
      }
    });
    var flat = [];
    groups.filter(Boolean).forEach(function (g) { flat = flat.concat(g); });
    return flat;
  }
  function oldOrder(level, part, n) {
    var pick = (picks[level] || {})[part], old = examOrder(level, part, pick);
    return n > old.length ? examOrder(level, part) : old;
  }
  // คลังโจทย์จากไฟล์ (โหลดครั้งเดียวต่อชุด) พร้อมจำนวนข้อต่อครั้งของแต่ละพาร์ต
  var picks = {}, bankReq = {};
  function getFile(url) { return fetch(url).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }); }
  function fetchBank(level) {
    return bankReq[level] || (bankReq[level] = Promise.all([getFile('data/' + level + '.json'), getFile('exams/index.json')]).then(function (r) {
      (r[1].banks || []).forEach(function (b) { picks[b.level] = b.pick || {}; });
      return (bankRaw[level] = { passages: r[0].passages || [], questions: r[0].questions });
    }).catch(function (e) { delete bankReq[level]; throw e; }));
  }
  // % ตอบถูกจริง: อ่านคำตอบรายข้อของชุดนี้ จับคู่กับโจทย์ด้วยรหัสข้อ แถวเก่าใช้ลำดับข้อ
  function bankStats(level) {
    var bank = bankOf(level), label = bank[1], out = {};
    (bank[3] ? ['full'] : Object.keys(PART_NAMES)).forEach(function (part) {
      var name = label + ' ' + (part === 'full' ? FULL_NAME : PART_NAMES[part]);
      visibleScores().forEach(function (s) {
        if (s.exam !== name || !s.answers) return;
        var list = readAnswers(s), order = list.some(function (a) { return !a.id; }) ? oldOrder(level, part, list.length) : [];
        list.forEach(function (a) {
          var id = a.id || order[a.no - 1]; if (!id || a.mark === '✎') return;
          var st = out[id] || (out[id] = { n: 0, ok: 0 });
          if (a.id && seen[s.id] && !seen[s.id].first[a.id]) return; // ทำซ้ำหลังเห็นเฉลยแล้ว ไม่นับ
          st.n++; if (a.mark === '✓') st.ok++;
        });
      });
    });
    return out;
  }
  function loadBank() {
    var sel = $('b-level');
    if (!sel.options.length) {
      var groups = {};
      BANKS.forEach(function (b) {
        var to = sel;
        if (b[2]) { to = groups[b[2]]; if (!to) { to = groups[b[2]] = el('optgroup'); to.label = b[2]; sel.appendChild(to); } }
        to.appendChild(new Option(b[1], b[0]));
      });
      sel.addEventListener('change', function () { bankLevel = sel.value; $('b-part').length = 1; loadBank(); });
      $('b-part').addEventListener('change', renderBank); $('b-q').addEventListener('input', renderBank);
    }
    if (bankCache[bankLevel]) return renderBank();
    $('q-list').textContent = 'กำลังโหลด...';
    var want = bankLevel;
    fetchBank(want).then(function (raw) {
      var d = { passages: raw.passages, questions: raw.questions.slice() };
      Object.keys(db.edits).forEach(function (id) { var e = db.edits[id]; if (e.level === want && !d.questions.some(function (q) { return q.id === id; })) d.questions.unshift(Object.assign({ id: id }, e)); });
      bankCache[want] = d; if (want === bankLevel) renderBank();
    })
      .catch(function () { if (want === bankLevel) $('q-list').textContent = 'โหลดคลังโจทย์ไม่สำเร็จ'; });
  }
  function qData(q) { return Object.assign({}, q, db.edits[q.id] || {}); }
  function renderBank() {
    var d = bankCache[bankLevel]; if (!d) return;
    var partSel = $('b-part');
    if (partSel.options.length === 1) uniq(d.questions.map(function (q) { return q.part; })).forEach(function (p) { partSel.appendChild(new Option(PART_NAMES[p] || p, p)); });
    var part = partSel.value, term = $('b-q').value.trim().toLowerCase();
    // ลิงก์ไปห้องสอบ: เปิดชุดของพาร์ตที่เลือก (ยังไม่เลือกพาร์ต = หน้าแรกห้องสอบ)
    var ox = $('open-exam'), full = bankOf(bankLevel)[3];
    if (ox && full) {
      ox.href = 'exam.html?bank=' + encodeURIComponent(bankLevel) + '&part=full';
      ox.title = 'เปิดข้อสอบเต็มชุดแบบที่นักเรียนเห็น (รวมโจทย์ที่แก้แล้ว)';
    } else if (ox) {
      ox.href = part ? 'exam.html?bank=' + encodeURIComponent(bankLevel) + '&part=' + encodeURIComponent(part) : 'index.html';
      ox.title = part ? 'เปิดชุดนี้แบบที่นักเรียนเห็น (รวมโจทย์ที่แก้แล้ว)' : 'เปิดหน้าห้องสอบ';
    }
    // ข้อที่เลิกใช้ (hidden ในไฟล์) อยู่ท้าย เพราะแสดงแค่ 60 ข้อแรก ข้อที่ครูกดซ่อนเองอยู่ที่เดิม
    var qs = d.questions.filter(function (q) { return !q.hidden; }).concat(d.questions.filter(function (q) { return q.hidden; })).map(qData).filter(function (q) { return (!part || q.part === part) && (!term || (q.question + ' ' + (q.choices || []).join(' ')).toLowerCase().indexOf(term) >= 0); });
    $('bank-title').textContent = 'โจทย์ ' + bankOf(bankLevel)[1] + ' · ' + qs.length + ' ข้อ';
    var box = $('q-list'); box.textContent = '';
    var stats = bankStats(bankLevel);
    qs.slice(0, 60).forEach(function (q, i) {
      var c = el('div', 'card q-item' + (q.hidden ? ' is-hidden' : ''));
      var top = el('div', 'q-top');
      top.appendChild(el('span', 'tag', PART_NAMES[q.part] || q.part));
      if (q.cefr) top.appendChild(el('span', 'tag', q.cefr));
      if (q.hidden) top.appendChild(el('span', 'tag alt', 'ซ่อนอยู่'));
      var st = stats[q.id];
      if (st && st.n) {
        var pc = Math.round(st.ok / st.n * 100);
        top.appendChild(el('span', 'q-stat' + (pc < 50 ? ' low' : ''), 'ตอบถูก ' + pc + '% (' + st.ok + '/' + st.n + ' ครั้ง)'));
      } else top.appendChild(el('span', 'q-stat none', q.type === 'writing' ? 'ครูตรวจเอง ไม่คิด % ตอบถูก' : 'ยังไม่มีคนทำ'));
      c.appendChild(top);
      c.appendChild(el('div', 'q-q' + (q.type === 'writing' ? ' long' : ''), q.question));
      if (q.type === 'writing') {
        c.appendChild(el('p', 'q-sub', 'เกณฑ์ให้คะแนน' + (q.points ? ' เต็ม ' + q.points + ' คะแนน' : '')));
        var ru = el('ul', 'q-rubric'); (q.rubric_th || []).forEach(function (x) { ru.appendChild(el('li', null, x)); }); c.appendChild(ru);
        c.appendChild(el('p', 'q-sub', 'คำตอบตัวอย่าง')); c.appendChild(el('div', 'essay-text', q.sample || '-'));
      } else {
        var ch = el('ol', 'q-ch');
        q.choices.forEach(function (x, k) { ch.appendChild(el('li', k === q.answer ? 'ans' : null, x)); });
        c.appendChild(ch);
      }
      var acts = el('div', 'q-acts');
      var e = withIcon(el('button', 'btn ghost sm'), 'pen', 'แก้ไข'); e.type = 'button'; e.addEventListener('click', function () { if (q.type === 'writing') writingForm(q); else questionForm(q); });
      var h = el('button', 'btn ghost sm', q.hidden ? 'เลิกซ่อน' : 'ซ่อนข้อนี้'); h.type = 'button';
      h.addEventListener('click', function () { db.edits[q.id] = Object.assign(db.edits[q.id] || {}, { hidden: !q.hidden }); save(); renderBank(); });
      acts.appendChild(e); acts.appendChild(h); c.appendChild(acts);
      box.appendChild(c);
    });
    if (qs.length > 60) box.appendChild(el('p', 'meta center', 'แสดง 60 ข้อแรก ใช้ตัวกรองหรือค้นหาเพื่อหาข้อที่ต้องการ'));
  }
  /* ---------- พิมพ์ชุดสอบ: โจทย์ กระดาษคำตอบแบบฝน และเฉลย แยกแผ่น (พิมพ์จากหน้านี้ด้วยคำสั่งพิมพ์ของเบราว์เซอร์) ---------- */
  function printForm() {
    var f = el('form', 'mform'), qs = [], psgs = {};
    f.innerHTML = '<label for="pr-bank">ชุดข้อสอบ</label><select id="pr-bank" name="bank"></select>' +
      '<div class="row2"><div><label for="pr-part">พาร์ต</label><select id="pr-part" name="part"></select></div><div><label for="pr-n">จำนวนข้อ</label><input id="pr-n" name="n" type="number" min="1" inputmode="numeric" required></div></div>' +
      '<label class="check-inline"><input type="checkbox" name="sheet" checked> กระดาษคำตอบแบบฝน</label><label class="check-inline"><input type="checkbox" name="key" checked> เฉลยสำหรับครู</label>' +
      '<p class="meta" id="pr-note"></p><p class="error" role="alert"></p><div class="mactions"><button class="btn" type="submit">พิมพ์</button></div>';
    BANKS.forEach(function (b) { f.bank.appendChild(new Option(b[1], b[0])); }); f.bank.value = bankLevel;
    var note = f.querySelector('#pr-note'), err = f.querySelector('.error'), ok = f.querySelector('.btn'), turn = 0;
    function pool() { return qs.filter(function (q) { return !f.part.value || q.part === f.part.value; }); }
    function count() {
      var all = pool().length, pick = (picks[f.bank.value] || {})[f.part.value];
      f.n.max = all; f.n.value = Math.min(all, bankOf(f.bank.value)[3] ? all : pick || (all > 100 ? 30 : all));
      f.n.disabled = !!bankOf(f.bank.value)[3]; f.part.disabled = f.n.disabled;
      note.textContent = 'มีให้เลือก ' + all + ' ข้อ ถ้าใส่น้อยกว่านี้ ระบบจะสุ่มให้ ข้อที่ใช้บทเดียวกันอยู่ด้วยกันเสมอ';
    }
    function fill() {
      var level = f.bank.value, mine = ++turn; ok.disabled = true; err.textContent = ''; note.textContent = 'กำลังโหลดโจทย์...';
      fetchBank(level).then(function (raw) {
        if (mine !== turn) return;
        var have = {}, by = {}; raw.questions.forEach(function (q) { have[q.id] = true; by[q.id] = q; });
        qs = raw.questions.map(qData).concat(Object.keys(db.edits).filter(function (id) { var e = db.edits[id]; return !have[id] && e.level === level && e.question && Array.isArray(e.choices); }).map(function (id) { return Object.assign({ id: id }, db.edits[id]); })).filter(function (q) { return !q.hidden; });
        if (!bankOf(level)[3]) { var ps = uniq(qs.map(function (q) { return q.part; })); qs = ps.reduce(function (a, p) { return a.concat(qs.filter(function (q) { return q.part === p; })); }, []); } // คลังต่อท้ายหลายรอบ รวมพาร์ตเดียวกันไว้ด้วยกัน
        else { var order = examOrder(level, 'full'), at = {}; order.forEach(function (id, i) { at[id] = i; }); qs.sort(function (a, b) { return at[a.id] - at[b.id]; }); }
        psgs = {}; raw.passages.forEach(function (p) { psgs[p.id] = p; });
        f.part.textContent = ''; f.part.appendChild(new Option('ทุกพาร์ต', '')); uniq(qs.map(function (q) { return q.part; })).forEach(function (p) { f.part.appendChild(new Option(PART_NAMES[p] || p, p)); });
        if (!bankOf(level)[3] && level === bankLevel && $('b-part').value) f.part.value = $('b-part').value;
        ok.disabled = false; count();
      }).catch(function () { if (mine === turn) { note.textContent = ''; err.textContent = 'โหลดโจทย์ไม่สำเร็จ ลองเลือกชุดใหม่อีกครั้ง'; } });
    }
    f.bank.addEventListener('change', fill); f.part.addEventListener('change', count);
    f.addEventListener('submit', function (e) {
      e.preventDefault(); if (ok.disabled) return;
      var list = printPick(pool(), Math.max(1, +f.n.value || 1)), title = bankOf(f.bank.value)[1] + (f.part.value ? ' ' + (PART_NAMES[f.part.value] || '') : '');
      if (!list.length) { err.textContent = 'ข้อในพาร์ตนี้ใช้บทเดียวกันหลายข้อ ใส่จำนวนข้อให้มากขึ้น'; return; }
      printSet(title, list, psgs, f.sheet.checked, f.key.checked);
    });
    openModal('พิมพ์ชุดสอบ', f); fill();
  }
  // สุ่มเป็นหน่วย (ทั้งบท หรือข้อเดี่ยว) ไม่เกิน n ข้อ แล้วเรียงตามลำดับเดิมในคลัง
  function printPick(qs, n) {
    var units = [], by = {}, got = [];
    qs.forEach(function (q) { var u = q.passageId && by[q.passageId]; if (u) { u.push(q); return; } u = [q]; units.push(u); if (q.passageId) by[q.passageId] = u; });
    if (n < qs.length) {
      units.map(function (u) { return { u: u, r: Math.random() }; }).sort(function (a, b) { return a.r - b.r; }).forEach(function (x) { if (got.reduce(function (c, u) { return c + u.length; }, 0) + x.u.length <= n) got.push(x.u); });
      units = units.filter(function (u) { return got.indexOf(u) >= 0; });
    }
    return units.reduce(function (a, u) { return a.concat(u); }, []);
  }
  function printPassage(p) {
    var box = el('div', 'pp-pass'), table = null; box.lang = 'en';
    if (p.title) box.appendChild(el('b', null, p.title));
    String(p.text || '').split('\n').forEach(function (line) {
      var cells = line.split(' | ');
      if (cells.length > 2) { if (!table) table = box.appendChild(el('table')); var tr = table.appendChild(el('tr')); cells.forEach(function (c) { tr.appendChild(el('td', null, c.trim())); }); return; }
      table = null; if (line.trim()) rich(box.appendChild(el('p')), line);
    });
    return box;
  }
  function printSet(title, list, psgs, sheet, key) {
    var old = $('print'); if (old) old.remove();
    var root = el('div'), part = '', shown = {}, multi = uniq(list.map(function (q) { return q.part; })).length > 1; root.id = 'print';
    function page(head) {
      var s = root.appendChild(el('section', 'pp')), h = s.appendChild(el('div', 'pp-h')); h.appendChild(el('b', null, title)); h.appendChild(el('span', null, head));
      return s;
    }
    function letter(q, i) { return q.part === 'paragraph-organization' ? String(i + 1) : String.fromCharCode(65 + i); }
    var a = page('ห้องเรียนเด็กRex ' + list.length + ' ข้อ'); a.appendChild(el('p', 'pp-name', 'ชื่อ ______________________ ชั้น __________ วันที่ __________'));
    list.forEach(function (q, i) {
      if (multi && q.part !== part) { part = q.part; a.appendChild(el('h2', null, PART_NAMES[part] || part)); }
      if (q.passageId && psgs[q.passageId] && !shown[q.passageId]) { shown[q.passageId] = true; a.appendChild(printPassage(psgs[q.passageId])); }
      var d = a.appendChild(el('div', 'pp-q')), t = d.appendChild(el('div', 'pp-t')); t.lang = 'en';
      t.appendChild(el('b', null, (i + 1) + '. ')); if (/^\(\d+\)$/.test(String(q.question).trim())) t.appendChild(document.createTextNode('ช่องที่ ' + q.question)); else rich(t, String(q.question).replace(/_{3,}/g, '__________'));
      if (q.type === 'writing') { for (var n = 0; n < 14; n++) d.appendChild(el('div', 'pp-line')); return; }
      var ul = d.appendChild(el('ul', (q.choices || []).every(function (c) { return String(c).length < 32; }) ? 'two' : '')); ul.lang = 'en';
      (q.choices || []).forEach(function (c, k) { ul.appendChild(el('li', null, letter(q, k) + ') ' + c)); });
    });
    var mc = list.map(function (q, i) { return { q: q, no: i + 1 }; }).filter(function (x) { return x.q.type !== 'writing'; });
    if (sheet) {
      var b = page('กระดาษคำตอบ'); b.appendChild(el('p', 'pp-name', 'ชื่อ ______________________ ชั้น __________ คะแนน ______ / ' + mc.length));
      var g = b.appendChild(el('div', 'pp-omr')); mc.forEach(function (x) { var r = g.appendChild(el('div')); r.appendChild(el('b', null, x.no)); (x.q.choices || []).forEach(function (_, k) { r.appendChild(el('i', null, letter(x.q, k))); }); });
    }
    if (key) {
      var c = page('เฉลยสำหรับครู'), ol = c.appendChild(el('div', 'pp-key'));
      mc.forEach(function (x) { var p = ol.appendChild(el('p')); p.appendChild(el('b', null, x.no + '. ' + (Array.isArray(x.q.answer) ? x.q.answer[0] : typeof x.q.answer === 'number' ? letter(x.q, x.q.answer) : x.q.answer) + ' ')); p.appendChild(document.createTextNode(x.q.explanation_th || '')); });
    }
    closeModal(); document.body.appendChild(root); document.body.classList.add('printing');
    window.addEventListener('afterprint', function done() { window.removeEventListener('afterprint', done); document.body.classList.remove('printing'); root.remove(); });
    (document.fonts && document.fonts.ready || Promise.resolve()).then(function () { window.print(); });
  }
  // ข้อเขียนไม่มีตัวเลือก: แก้ได้เฉพาะโจทย์ คำตอบตัวอย่าง และคำอธิบาย
  function writingForm(q) {
    var f = el('form', 'mform');
    f.innerHTML = '<label>โจทย์</label><textarea name="question" aria-label="โจทย์" rows="9" required></textarea><label>คำตอบตัวอย่าง</label><textarea name="sample" aria-label="คำตอบตัวอย่าง" rows="6"></textarea>' +
      '<label>คำอธิบายเฉลย (ภาษาไทย)</label><textarea name="exp" aria-label="คำอธิบายเฉลย" rows="3"></textarea><p class="meta">เกณฑ์ให้คะแนนและเป้าจำนวนคำแก้จากหน้านี้ไม่ได้ ต้องแก้ในไฟล์โจทย์</p>' +
      '<div class="mactions"><button class="btn" type="submit">บันทึก</button></div>';
    f.question.value = q.question; f.sample.value = q.sample || ''; f.exp.value = q.explanation_th || '';
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      db.edits[q.id] = Object.assign(db.edits[q.id] || {}, { question: f.question.value.trim(), sample: f.sample.value.trim(), explanation_th: f.exp.value.trim() });
      save(); closeModal(); renderBank(); toast(LIVE ? 'บันทึกแล้ว นักเรียนเห็นทันที' : 'บันทึกการแก้ไขแล้ว (ตัวอย่าง)');
    });
    openModal('แก้ไขโจทย์ Writing', f);
  }
  function questionForm(q) {
    var isNew = !q, inBank = bankOf(bankLevel)[3] && bankCache[bankLevel] ? uniq(bankCache[bankLevel].questions.map(function (x) { return x.part; })) : null;
    q = q || { id: 'new-' + uid(), part: $('b-part').value.replace('writing', '') || 'vocabulary', question: '', choices: ['', '', '', ''], answer: 0, explanation_th: '' };
    var f = el('form', 'mform');
    f.innerHTML = '<label>พาร์ต</label><select name="part" aria-label="พาร์ต"></select><label>โจทย์</label><textarea name="question" aria-label="โจทย์" rows="3" required></textarea>' +
      '<label>ตัวเลือก (กดวงกลมเพื่อเลือกข้อที่ถูก)</label><div class="ch-edit"></div><label>คำอธิบายเฉลย (ภาษาไทย)</label><textarea name="exp" aria-label="คำอธิบายเฉลย" rows="2"></textarea>' +
      '<div class="mactions"><button class="btn" type="submit">บันทึก</button></div>';
    // ข้อเขียนเพิ่มจากฟอร์มนี้ไม่ได้ และชุดเต็มใช้ได้เฉพาะพาร์ตที่มีในชุด
    Object.keys(PART_NAMES).forEach(function (p) { if (p !== 'writing' && (!inBank || inBank.indexOf(p) >= 0)) f.part.appendChild(new Option(PART_NAMES[p], p)); });
    f.part.value = q.part; f.question.value = q.question; f.exp.value = q.explanation_th || '';
    var ce = f.querySelector('.ch-edit'), ans = q.answer;
    q.choices.forEach(function (c, i) {
      var row = el('div', 'ch-row');
      var r = el('input'); r.type = 'radio'; r.name = 'ans'; r.checked = i === ans; r.setAttribute('aria-label', 'ข้อ ' + String.fromCharCode(65 + i) + ' ถูก');
      r.addEventListener('change', function () { ans = i; });
      var inp = el('input'); inp.value = c; inp.required = true; inp.dataset.k = i; inp.placeholder = 'ตัวเลือก ' + String.fromCharCode(65 + i);
      row.appendChild(r); row.appendChild(el('b', null, String.fromCharCode(65 + i))); row.appendChild(inp); ce.appendChild(row);
    });
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var choices = Array.prototype.map.call(ce.querySelectorAll('input[data-k]'), function (x) { return x.value.trim(); });
      var data = { part: f.part.value, question: f.question.value.trim(), choices: choices, answer: ans, explanation_th: f.exp.value.trim() };
      if (isNew) { data.level = bankLevel; bankCache[bankLevel].questions.unshift(Object.assign({ id: q.id }, data)); }
      db.edits[q.id] = Object.assign(db.edits[q.id] || {}, data);
      save(); closeModal(); renderBank(); toast(LIVE ? (isNew ? 'เพิ่มโจทย์แล้ว นักเรียนเห็นทันที' : 'บันทึกแล้ว นักเรียนเห็นทันที') : (isNew ? 'เพิ่มโจทย์แล้ว (ตัวอย่าง)' : 'บันทึกการแก้ไขแล้ว (ตัวอย่าง)'));
    });
    openModal(isNew ? 'เพิ่มโจทย์' : 'แก้ไขโจทย์', f);
  }

  /* =============== ดูสด =============== */
  // ดึงทุก 4 วินาที (2 วินาทีเมื่อเปิดหน้าต่างของเด็ก) นับหลังคำขอก่อนจบ เฉพาะตอนเปิดหน้านี้และแท็บไม่ถูกซ่อน (รูปแบบข้อมูลอยู่ที่ readLive_ ใน Code.gs)
  var LIVE_WAIT = 4000, LIVE_NEAR = 2000, LIVE_SLOW = 60000, LIVE_HANG = 45000;
  var LIVE_LOST = 90, LIVE_HIDE = 300; // วินาทีที่เงียบ: นับว่าขาดการติดต่อ / ซ่อนการ์ด
  var LIVE_GROUPS = [['on', 'กำลังสอบ'], ['away', 'ออกจากหน้าสอบ'], ['lost', 'ขาดการติดต่อ'], ['done', 'ส่งแล้ว']];
  var watch = { rows: {}, at: 0, turn: 0, busy: 0, hang: 0, timer: 0, clock: 0, stop: false, open: null, roster: true, sad: false };
  function put(node, text) { if (node.textContent !== text) node.textContent = text; }
  function clockText(sec) { return Math.floor(sec / 60) + ':' + pad(Math.floor(sec % 60)); }
  function hms(t) { var d = new Date(t); return pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds()) + ' น.'; }
  function liveSeen() { return page === 'live' && !document.hidden && !$('app').hidden; }
  function liveWake() { // เข้า/ออกหน้านี้ หรือสลับแท็บ
    clearTimeout(watch.timer); clearInterval(watch.clock);
    if (!liveSeen()) return;
    watch.clock = setInterval(liveTick, 1000); liveTick(); livePull();
  }
  function livePull() {
    clearTimeout(watch.timer);
    if (watch.busy || watch.stop) return;
    var turn = watch.busy = ++watch.turn;
    if (!watch.at && $('live-msg').hidden) liveSay('กำลังโหลด');
    function end(fn, x) {
      if (watch.busy !== turn) return; // คำตอบของคำขอที่ถือว่าหลุดไปแล้ว
      watch.busy = 0; clearTimeout(watch.hang);
      var wait = fn(x);
      if (wait && liveSeen()) watch.timer = setTimeout(livePull, wait);
    }
    watch.hang = setTimeout(function () { end(liveFail, new Error('timeout')); }, LIVE_HANG);
    (LIVE ? api.office(pin, 'live') : demoLive()).then(function (res) { end(liveGot, res); }, function (err) { end(liveFail, err); });
  }
  function liveSay(text, warn) { var m = $('live-msg'); m.hidden = !text; m.className = warn ? 'roster-tip' : 'live-empty'; put(m, text || ''); }
  function liveWait() { return watch.open && !$('modal').hidden && watch.open.box.isConnected ? LIVE_NEAR : LIVE_WAIT; }
  function liveFail(err) {
    var e = err && err.message; watch.sad = true;
    if (e === 'unknown op') { liveSay('หลังบ้านยังเป็นรุ่นเก่า จึงดูสดไม่ได้ วิธีแก้: เปิด Apps Script วางโค้ด Code.gs ใหม่ แล้วกด Deploy > Manage deployments > New version', true); return LIVE_SLOW; }
    if (e === 'bad-pin' || e === 'no-pin') { watch.stop = true; liveSay('รหัสครูถูกเปลี่ยน ออกจากระบบแล้วเข้าใหม่ด้วยรหัสล่าสุด', true); return 0; } // ถามซ้ำจะทำให้รหัสถูกล็อก
    if (e === 'locked') { liveSay(ERR.locked, true); return LIVE_SLOW; }
    liveSay(watch.at ? 'โหลดข้อมูลใหม่ไม่สำเร็จ ที่เห็นเป็นข้อมูลเมื่อ ' + hms(watch.at) + ' กำลังลองใหม่ให้เอง' : 'โหลดไม่สำเร็จ กำลังลองใหม่ให้เอง', true);
    return liveWait();
  }
  function liveGot(res) {
    var rows = {}; watch.at = Date.now(); watch.sad = false; watch.roster = res.rosterOn !== false;
    (res.list || []).forEach(function (s) {
      var key = s.grade + '|' + s.nick, old = watch.rows[key], list = readAnswers(s), essay = s.words != null;
      // รหัสข้อที่เคยเห็นในรอบนี้ ใช้เปิดโจทย์ของข้อที่เด็กเปิดผ่านแล้วยังไม่ตอบ
      var seen = old && old.s.run === s.run ? old.seen : {};
      list.forEach(function (a) { seen[a.no] = a.id; }); if (s.curId && s.cur) seen[s.cur] = s.curId;
      rows[key] = { s: s, list: list, essay: essay, key: key, seen: seen, node: old && old.node,
        right: list.filter(function (a) { return a.mark === '✓'; }).length,
        quiz: Math.max(list.length, s.total - (essay ? 1 : 0)), // ข้อเขียนมี 1 ข้อ อยู่ท้ายชุดเสมอ (fullOrder)
        state: s.done ? 'done' : s.away ? 'away' : s.age > LIVE_LOST ? 'lost' : 'on' };
    });
    Object.keys(watch.rows).forEach(function (k) { if (!rows[k]) dropCard(watch.rows[k]); });
    watch.rows = rows;
    renderLive(); liveTick(); paintOpen();
    return liveWait();
  }
  function liveGone(r) { return (r.state === 'away' || r.state === 'lost') && liveAge(r) > LIVE_HIDE; }
  function dropCard(r) { // การ์ดที่หายไปพร้อมโฟกัส ให้โฟกัสไปที่หัวเรื่องแทน
    var n = r.node; if (!n || !n.li.isConnected) return;
    var had = document.activeElement === n.btn; n.li.remove();
    if (had) $('live-h').focus({ preventScroll: true }); if (lastFocus === n.btn) lastFocus = $('live-h');
  }
  // ข้อที่เปิดดูได้: ข้อที่ตอบแล้ว ข้อที่เด็กเคยเปิด และข้อที่เด็กอยู่ตอนนี้
  function liveList(r) {
    var by = {}, s = r.s;
    Object.keys(r.seen).forEach(function (n) { by[n] = r.seen[n]; }); if (s.cur && !by[s.cur]) by[s.cur] = '';
    r.list.forEach(function (a) { by[a.no] = a; });
    return Object.keys(by).map(Number).sort(function (a, b) { return a - b; }).map(function (n) {
      return typeof by[n] === 'object' ? by[n] : { no: n, id: by[n], ans: '', mark: r.essay && n > r.quiz ? '✎' : '·' };
    });
  }
  function liveAge(r) { return r.s.age + (Date.now() - watch.at) / 1000; }
  function liveTime(r) { // { word, time, late }
    var s = r.s, used = s.secs + (r.state === 'on' ? liveAge(r) : 0), left = s.limit - used, done = r.state === 'done';
    if (!s.limit) return { word: 'ใช้เวลา', time: clockText(used) };
    return { word: (done ? 'ส่งตอน' : '') + (left < 0 ? 'เกิน' : 'เหลือ'), time: clockText(left < 0 ? -left : Math.ceil(left)), late: left < 0 };
  }
  function ago(sec) { return sec < 3600 ? Math.max(1, Math.floor(sec / 60)) + ' นาทีก่อน' : 'เกิน 1 ชั่วโมงก่อน'; }
  function outFor(sec) { return sec < 60 ? 'ออกไปไม่ถึง 1 นาที' : 'ออกไป ' + Math.floor(sec / 60) + ' นาทีแล้ว'; }
  function liveMore(r) { // บรรทัดเสริมใต้ตัวเลข
    var t = []; if (r.state === 'lost') t.push('เห็นล่าสุด ' + ago(liveAge(r))); if (r.state === 'away') t.push(outFor(liveAge(r)));
    if (r.s.extra) t.push('ขอเพิ่ม ' + r.s.extra + ' นาที');
    return t.join(' · ');
  }
  function liveCard(key) {
    var n = { li: el('li') }, b = n.btn = n.li.appendChild(el('button', 'live-card')); b.type = 'button';
    var who = b.appendChild(el('span', 'live-who')); n.nick = who.appendChild(el('b')); n.grade = who.appendChild(el('span', 'meta'));
    var t = n.clock = b.appendChild(el('span', 'live-time')); n.word = t.appendChild(el('span')); n.time = t.appendChild(el('b'));
    n.exam = b.appendChild(el('span', 'live-exam')); n.strip = b.appendChild(el('span', 'live-strip')); n.nums = b.appendChild(el('span', 'live-nums')); n.more = b.appendChild(el('span', 'live-more'));
    b.addEventListener('click', function () { openLive(key); });
    return n;
  }
  // แถบคำตอบ 1 ช่องต่อ 1 ข้อ: เต็มช่อง = ถูก ครึ่งช่อง = ผิด เส้นล่าง = ยังไม่ตอบ
  function liveStrip(r) {
    var n = r.node, total = Math.min(r.quiz, 200), sig = [r.s.answers, total, r.state === 'done' ? 0 : r.s.cur].join('~'); if (n.sig === sig) return; n.sig = sig;
    var by = {}; r.list.forEach(function (a) { by[a.no] = a.mark === '✓' ? 'ok' : 'bad'; });
    while (n.strip.children.length > total) n.strip.lastChild.remove();
    for (var i = 0; i < total; i++) (n.strip.children[i] || n.strip.appendChild(el('i'))).className = (by[i + 1] || '') + (r.state !== 'done' && r.s.cur === i + 1 ? ' at' : '');
    n.strip.classList.toggle('many', total > 60);
  }
  function renderLive() {
    var all = Object.keys(watch.rows).map(function (k) { return watch.rows[k]; }).filter(function (r) { return !liveGone(r); }), focus = document.activeElement, mark = null, top = 0;
    var rank = function (g) { var i = GRADES.indexOf(g); return i < 0 ? 99 : i; };
    all.sort(function (a, b) { return rank(a.s.grade) - rank(b.s.grade) || String(a.s.nick).localeCompare(String(b.s.nick), 'th', { numeric: true }); });
    // การ์ดที่อยู่ในสายตาต้องอยู่ที่เดิมแม้การ์ดอื่นย้ายกลุ่ม
    if (window.scrollY > 0) {
      mark = $('page-live').contains(focus) && focus.classList.contains('live-card') ? focus
        : Array.prototype.filter.call(document.querySelectorAll('.live-card'), function (c) { return c.getBoundingClientRect().bottom > 0; })[0];
      if (mark) top = mark.getBoundingClientRect().top;
    }
    Object.keys(watch.rows).forEach(function (k) { if (liveGone(watch.rows[k])) dropCard(watch.rows[k]); });
    LIVE_GROUPS.forEach(function (g) {
      var box = $('live-' + g[0]), ul = box.querySelector('ul'), rows = all.filter(function (r) { return r.state === g[0]; });
      box.hidden = !rows.length; put(box.querySelector('h3'), g[1] + ' ' + rows.length + ' คน');
      rows.forEach(function (r, i) {
        var s = r.s, n = r.node = r.node || liveCard(r.key);
        if (ul.children[i] !== n.li) ul.insertBefore(n.li, ul.children[i] || null);
        put(n.nick, s.nick); put(n.grade, s.grade); put(n.exam, s.exam); liveStrip(r);
        var nums = [r.state === 'done' ? '' : 'อยู่ข้อ ' + s.cur, 'ตอบ ' + r.list.length + '/' + r.quiz, 'ถูก ' + r.right + ' จาก ' + r.list.length, r.essay ? 'Writing ' + s.words + ' คำ' : ''].filter(Boolean);
        if (n.numsText !== nums.join()) { n.numsText = nums.join(); n.nums.textContent = ''; nums.forEach(function (x) { n.nums.appendChild(el('span', '', x)); }); }
        // ชื่อปุ่มสำหรับโปรแกรมอ่านจอ ไม่ใส่วินาที จึงไม่ถูกอ่านซ้ำทุกวินาที
        var t = liveTime(r), label = [s.nick, s.grade, g[1], s.exam].concat(nums, t.word + ' ' + Math.floor(parseInt(t.time, 10)) + ' นาที', liveMore(r), 'ดูคำตอบรายข้อ').filter(Boolean).join(' ');
        if (n.btn.getAttribute('aria-label') !== label) n.btn.setAttribute('aria-label', label);
      });
    });
    if (focus && focus !== document.activeElement && focus.isConnected && focus.classList.contains('live-card')) focus.focus({ preventScroll: true });
    if (mark && mark.isConnected) window.scrollBy({ top: mark.getBoundingClientRect().top - top, behavior: 'instant' });
    $('live-key').hidden = !all.length;
    var busy = all.some(function (r) { return r.state !== 'done'; });
    if (watch.sad) return; // ยังโหลดไม่สำเร็จ คงข้อความเดิมไว้
    if (!watch.roster) liveSay('ยังไม่มีรายชื่อนักเรียน ใส่รายชื่อในแท็บ "รายชื่อ" ของ Google Sheet ก่อน จึงจะดูสดได้', true);
    else liveSay(busy ? '' : 'ตอนนี้ไม่มีใครกำลังสอบ เมื่อนักเรียนเริ่มทำข้อสอบ ชื่อจะขึ้นที่นี่เอง');
  }
  // เวลาเดินในเครื่องทุกวินาที ระหว่างรอข้อมูลรอบใหม่
  function liveTick() {
    var gone = false;
    if (watch.at) put($('live-at'), 'อัปเดตล่าสุด ' + hms(watch.at));
    Object.keys(watch.rows).forEach(function (k) {
      var r = watch.rows[k], n = r.node, t = liveTime(r); if (!n) return;
      if (n.li.isConnected && liveGone(r)) gone = true;
      put(n.word, t.word); put(n.time, t.time); n.clock.classList.toggle('late', !!t.late); put(n.more, liveMore(r));
    });
    if (gone) renderLive();
    var o = watch.open, r = o && watch.rows[o.key];
    if (r && o.box.isConnected) { var x = liveTime(r); put(o.time, x.word + ' ' + x.time + (r.s.extra ? ' (ขอเพิ่ม ' + r.s.extra + ' นาที)' : '')); put(o.state, liveState(r)); }
  }
  function liveState(r) { return r.state === 'on' ? 'กำลังสอบ อยู่ข้อ ' + r.s.cur : r.state === 'lost' ? 'ขาดการติดต่อ เห็นล่าสุด ' + ago(liveAge(r)) : r.state === 'away' ? 'ออกจากหน้าสอบ ' + outFor(liveAge(r)) : 'ส่งแล้ว'; }
  function openLive(key) {
    var r = watch.rows[key]; if (!r) return;
    var o = watch.open = { key: key, box: el('div', 'live-box') };
    var head = o.box.appendChild(el('p', 'live-now')); o.exam = head.appendChild(el('span', 'meta')); o.state = head.appendChild(el('b')); o.time = head.appendChild(el('b'));
    var dl = o.facts = el('dl', 'del-facts');
    [['done', 'ตอบแล้ว'], ['todo', 'ยังไม่ตอบ'], ['words', 'Writing']].forEach(function (x) { o[x[0] + 'T'] = dl.appendChild(el('dt', null, x[1])); o[x[0]] = dl.appendChild(el('dd')); });
    o.view = null; o.hold = o.box.appendChild(el('div')); o.none = o.hold.appendChild(el('p', 'meta', 'ยังไม่มีคำตอบให้ดู'));
    r.node.btn.focus({ preventScroll: true });
    openModal(r.s.nick + ' ' + r.s.grade, o.box, true);
    paintOpen(); liveTick(); livePull();
    if (o.view) o.view.start(); else $('modal-x').focus();
  }
  function ranges(nums) { // 3,4,5,9 → 3–5, 9
    var out = []; nums.forEach(function (n) { var l = out[out.length - 1]; if (l && l[1] === n - 1) l[1] = n; else out.push([n, n]); });
    return out.map(function (x) { return x[0] === x[1] ? x[0] : x[0] + (x[1] - x[0] > 1 ? '–' : ', ') + x[1]; }).join(', ');
  }
  function paintOpen() {
    var o = watch.open; if (!o) return;
    if ($('modal').hidden || !o.box.isConnected) { watch.open = null; return; }
    var r = watch.rows[o.key]; if (!r) { put(o.state, 'ข้อมูลสดหมดอายุแล้ว ดูผลได้ที่หน้าคะแนน'); return; }
    var s = r.s, run = s.run + '|' + s.exam, has = {}, todo = [], list = liveList(r), pane = $('modal').firstElementChild, at = o.view && o.view.body, top = at && at.getBoundingClientRect().top;
    r.list.forEach(function (a) { has[a.no] = true; }); for (var i = 1; i <= r.quiz; i++) if (!has[i]) todo.push(i);
    put(o.exam, s.exam); put(o.done, r.list.length + ' จาก ' + r.quiz + ' ข้อ ถูก ' + r.right + ' ผิด ' + (r.list.length - r.right));
    put(o.todo, todo.length ? todo.length + ' ข้อ: ' + ranges(todo) : 'ไม่มี');
    put(o.todoT, r.state === 'done' ? 'ไม่ได้ตอบ' : 'ยังไม่ตอบ');
    o.words.hidden = o.wordsT.hidden = !r.essay; put(o.words, (s.words || 0) + ' คำ (ข้อ ' + s.total + ')');
    if (o.view && o.run === run && list.length) {
      var y = pane.scrollTop; o.view.update(list, { cur: s.cur, words: s.words, state: r.state });
      if (pane.scrollTop === y && y > 0) pane.scrollTop += at.getBoundingClientRect().top - top;
    } else { // เปิดครั้งแรก หรือเด็กเริ่มสอบรอบใหม่
      var inside = o.view && o.view.contains(document.activeElement);
      if (o.view) o.view.remove();
      o.view = list.length ? o.hold.appendChild(answerView(s, list, [], { cur: s.cur, words: s.words, state: r.state, facts: o.facts })) : null; o.none.hidden = !!o.view;
      if (!o.view) o.hold.appendChild(o.facts);
      if (inside) { if (o.view) o.view.start(); else $('modal-x').focus(); }
    }
    o.run = run;
  }
  // โหมดตัวอย่าง: เด็กสมมติ 6 คน เปลี่ยนข้อเองทุก 8 วินาที โจทย์จริงจากคลัง ความคืบหน้าเดินตามเวลาที่เปิดหน้านี้
  function demoLive() {
    var now = Date.now(), t = (now - (demoLive.from = demoLive.from || now)) / 1000, beat = Math.floor(t / 4) * 4, step = Math.floor(t / 8), half = Math.floor(t / 4) % 2; // ครึ่งแรกอ่านโจทย์ ครึ่งหลังตอบแล้ว
    function kid(nick, grade, level, part, x) {
      return fetchBank(level).then(function (bank) {
        var ids = oldOrder(level, part, 1), n = Math.min(x.n + (x.moving ? half : 0), ids.length), here = Math.min(ids.length, x.n + 1), out = [], name = part === 'full' ? FULL_NAME : PART_NAMES[part];
        for (var i = 0; i < n; i++) {
          var q = bank.questions.filter(function (b) { return b.id === ids[i]; })[0]; if (!q || q.type === 'writing' || !q.choices) continue;
          var ok = i % 4 !== 2, pick = ok ? q.answer : (q.answer + 1) % q.choices.length;
          out.push((i + 1) + ':' + (q.part === 'paragraph-organization' ? pick + 1 : 'ABCDEFGH'[pick]) + ' #' + q.id + (ok ? ' ✓' : ' ✗'));
        }
        return { run: 'demo-' + nick, seq: 1, age: x.age == null ? t - beat : x.age, grade: grade, nick: nick, exam: bankOf(level)[1] + ' ' + name, part: name, total: ids.length,
          cur: here, curId: ids[here - 1], away: !!x.away, secs: x.secs, limit: x.limit, extra: x.extra || 0, words: x.words == null ? null : x.words, answers: out.join(' | '), done: !!x.done };
      });
    }
    var sentAt = 80, sent = beat >= sentAt;
    return Promise.all([
      kid('มิว', 'ป.6', 'p6', 'vocabulary', { n: 11 + step, moving: true, secs: 640 + beat, limit: 1800 }),
      kid('ต้นข้าว', 'ม.2', 'm2', 'cloze', { n: Math.min(30, 20 + step), moving: true, secs: 2085 + Math.min(beat, sentAt), limit: 2100, extra: 5, done: sent, age: sent ? t - sentAt : null }),
      kid('บีม', 'ม.4', 'triam-m4', 'full', { n: 47 + step, moving: true, secs: 2900 + beat, limit: 3600, words: 38 + Math.floor(beat / 3) }),
      kid('ฟ้า', 'ม.6', 'm6', 'reading', { n: 9, secs: 720, limit: 2400, age: 130 + t }),
      kid('ไอซ์', 'ม.6', 'm6', 'reading', { n: 14, secs: 1105, limit: 2400, age: 65 + t, away: true }),
      kid('ข้าวหอม', 'ป.6', 'p6', 'grammar', { n: 30, secs: 1310, limit: 1800, age: 420 + t, done: true })
    ]).then(function (list) { return { ok: true, rosterOn: true, list: list }; });
  }

  /* =============== ตั้งค่า =============== */
  function renderSettings() {
    $('gcal').checked = !!db.gcal; $('announce').value = db.announce || ''; $('extra-limit').value = db.extraLimit || 'ไม่จำกัด';
  }

  /* ---------- หน้าต่างลอย ---------- */
  var lastFocus = null;
  function openModal(title, body, wide) {
    lastFocus = document.activeElement;
    $('modal').classList.toggle('wide', !!wide);
    $('modal-title').textContent = title; var b = $('modal-body'); b.textContent = ''; b.appendChild(body);
    $('modal').hidden = false; $('modal').firstElementChild.scrollTop = 0;
    var first = b.querySelector('input:not([type=radio]):not([type=checkbox]), textarea, select'); if (first) setTimeout(function () { first.focus(); }, 0);
  }
  function closeModal() { $('modal').hidden = true; if (lastFocus && lastFocus.focus) lastFocus.focus(); }

  /* ---------- เริ่มต้น ---------- */
  function init() {
    load(); demoAnswers();
    $('login-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var p = $('pin').value.trim();
      if (!p) { loginError('กรุณาใส่รหัสครู'); return; }
      $('login-error').hidden = true;
      if (LIVE) { liveLogin(p); return; }
      try { sessionStorage.setItem('office.in', '1'); } catch (x) { /* ignore */ }
      enter();
    });
    $('logout').addEventListener('click', function () {
      if (LIVE) flush();
      try { sessionStorage.removeItem('office.in'); sessionStorage.removeItem('office.pin'); } catch (x) { /* ignore */ }
      setTimeout(function () { location.reload(); }, LIVE ? 600 : 0);
    });
    $('backup').addEventListener('click', function () {
      var a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(db, null, 1)], { type: 'application/json' }));
      a.download = 'สำรองห้องพักครู-' + ymd(new Date()) + '.json'; document.body.appendChild(a); a.click(); a.remove();
    });
    $('extra-limit').addEventListener('change', function () { db.extraLimit = $('extra-limit').value; save(); toast('บันทึกแล้ว'); });
    $('import-roster').addEventListener('click', importRoster);
    if (LIVE) {
      $('demo-note').textContent = 'ลืมรหัส? ตั้งใหม่ได้ที่ Google Sheet > เมนู "ห้องพักครู" > "ตั้งรหัสครู"';
      $('gcal').disabled = true; $('gcal-row').classList.add('soon');
      $('change-pin').setAttribute('data-toast', 'เปลี่ยนรหัสได้ที่ Google Sheet > เมนู "ห้องพักครู" > "ตั้งรหัสครู"');
    }
    $('side').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) go(b.getAttribute('data-page')); });
    document.addEventListener('click', function (e) {
      var g = e.target.closest && e.target.closest('[data-go]'); if (g) go(g.getAttribute('data-go'));
      var t = e.target.closest && e.target.closest('[data-toast]'); if (t) toast(t.getAttribute('data-toast'));
    });
    $('todo-form').addEventListener('submit', function (e) {
      e.preventDefault(); var v = $('todo-text').value.trim(); if (!v) return;
      db.todos.push({ id: uid(), text: v, due: $('todo-due').value, done: false }); $('todo-text').value = ''; $('todo-due').value = '';
      save(); renderTodos(); renderCal(); renderKpis();
    });
    $('cal-prev').addEventListener('click', function () { calMonth.setMonth(calMonth.getMonth() - 1); renderCal(); });
    $('cal-next').addEventListener('click', function () { calMonth.setMonth(calMonth.getMonth() + 1); renderCal(); });
    $('cal-today').addEventListener('click', function () { calMonth = new Date(); calMonth.setDate(1); calSel = ymd(new Date()); renderCal(); });
    $('add-class').addEventListener('click', function () { classForm(null); });
    $('add-student').addEventListener('click', function () { studentForm(null); });
    $('roster-q').addEventListener('input', renderRoster);
    $('print-set').addEventListener('click', printForm); $('team-pick').addEventListener('change', renderTeam);
    $('add-q').addEventListener('click', function () { questionForm(null); });
    $('csv').addEventListener('click', csv);
    $('pick-del').addEventListener('click', function () { deleteScores(picked.slice()); });
    $('pick-none').addEventListener('click', function () { picked = []; renderScores(); $('pick-all').focus(); });
    $('gcal').addEventListener('change', function () { db.gcal = $('gcal').checked; save(); renderTT(); toast(db.gcal ? 'ตัวอย่าง: จะส่งตารางสอนเข้า Google Calendar' : 'เลิกเชื่อม Google Calendar'); });
    $('announce').addEventListener('change', function () { db.announce = $('announce').value.trim(); save(); toast('บันทึกประกาศแล้ว'); });
    $('modal-x').addEventListener('click', closeModal);
    $('modal').addEventListener('click', function (e) { if (e.target === $('modal')) closeModal(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('modal').hidden) closeModal(); });
    document.addEventListener('visibilitychange', liveWake);
    renderNoteColors(); setupWB();
    try { var back = sessionStorage.getItem('office.page'); sessionStorage.removeItem('office.page'); if (back && $('page-' + back)) page = back; $('todo-text').value = sessionStorage.getItem('office.todo') || ''; sessionStorage.removeItem('office.todo'); } catch (x) { /* ignore */ }
    var inside = false, savedPin = '';
    try { inside = sessionStorage.getItem('office.in') === '1'; savedPin = sessionStorage.getItem('office.pin') || ''; } catch (x) { /* ignore */ }
    if (LIVE) { inside = false; if (savedPin) liveLogin(savedPin); }
    if (inside) enter();
  }
  window.__officeInit = init;
  init();
})();
