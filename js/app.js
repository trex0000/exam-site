/* app.js — โหลดคลังโจทย์ (data/*.json), แสดงข้อสอบ, จับเวลา, ตรวจคำตอบ
   (โค้ดส่งคะแนนอยู่ใน api.js เท่านั้น) */
(function () {
  'use strict';

  var STUDENT_KEY = 'exam.student';
  var LEVEL_KEY = 'exam.lastLevel';
  var GO_KEY = 'exam.go'; // กดเริ่มจากหน้าแรกแล้ว ไม่ต้องกรอกชื่อซ้ำ (ใช้ครั้งเดียว)
  // ชื่อพาร์ตที่แสดงในเว็บ + นาทีต่อข้อ
  var PARTS = {
    'vocabulary': { name: 'Vocabulary', th: 'คำศัพท์', min: 1 },
    'grammar': { name: 'Grammar', th: 'ไวยากรณ์', min: 1 },
    'conversation': { name: 'Conversation', th: 'บทสนทนา', min: 1 },
    'cloze': { name: 'Cloze Test', th: 'เติมคำในบทความ', min: 1.5 },
    'error': { name: 'Error Identification', th: 'หาจุดผิด', min: 1 },
    'reading': { name: 'Reading Comprehension', short: 'Reading', th: 'การอ่าน', min: 1.5 },
    'question-response': { name: 'Question–Response', th: 'ถาม–ตอบ', min: 1 },
    'text-completion': { name: 'Text Completion', th: 'เติมข้อความในบทความ', min: 1.5 },
    'paragraph-organization': { name: 'Paragraph Organization', th: 'เรียงประโยคเป็นย่อหน้า', min: 1.5 },
    'writing': { name: 'Writing', th: 'เขียนตอบ', min: 12 },
    'full': { name: 'ข้อสอบเต็มชุด', th: 'ทำทุกพาร์ตต่อกันในครั้งเดียว', min: 1.5 } // ชุดที่มี full:true ใน exams/index.json (ชื่อนี้ใช้ในชีต ต้องตรงกับ FULL_NAME ใน teacher.js)
  };
  var EXAMS = { 'entrance-m1': 'สอบเข้า ม.1', 'entrance-m4': 'สอบเข้า ม.4', 'tgat1': 'TGAT1', 'a-level-eng': 'A-Level', 'practice': 'ฝึกเสริม' };
  var GROUP_SIZE = 10; // พาร์ตที่ไม่มีบทความ แบ่งแท็บละ 10 ข้อ

  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function icon(n) { return window.uiIcon(n); }
  function button(cls, text, fn) {
    var b = el('button', cls, text);
    b.type = 'button';
    if (fn) b.addEventListener('click', fn);
    return b;
  }
  function each(list, fn) { Array.prototype.forEach.call(list, fn); }
  function show(id) {
    ['loading', 'screen-info', 'screen-exam', 'screen-result', 'screen-error'].forEach(function (s) {
      var n = $(s); if (n) n.hidden = (s !== id);
    });
    document.body.setAttribute('data-view', id.replace('screen-', ''));
    if (id !== 'screen-exam') document.body.classList.remove('two'); // หน้าอื่นเลื่อนทั้งหน้าตามปกติ
    window.scrollTo(0, 0);
  }
  // ข้อความแจ้งสั้นๆ ด้านล่างจอ
  var sayTimer = null;
  function say(msg) {
    var n = $('say'); if (!n) return;
    n.textContent = msg; n.classList.add('on');
    clearTimeout(sayTimer); sayTimer = setTimeout(function () { n.classList.remove('on'); }, 2800);
  }

  function fmtTime(sec) {
    var m = Math.floor(sec / 60), s = sec % 60;
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  }
  function getJSON(url) {
    return fetch(url, { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error('โหลด ' + url + ' ไม่ได้ (' + r.status + ')');
      return r.json();
    });
  }
  function partInfo(p) { return PARTS[p] || { name: p, th: '', min: 1 }; }
  function uniq(arr) { return arr.filter(function (x, i) { return x && arr.indexOf(x) === i; }); }

  /* ---------- จำในเครื่องของนักเรียน: ข้อสอบที่ทำค้าง และคะแนนล่าสุดของแต่ละพาร์ต ----------
     แยกตามชื่อเล่น+ชั้น เพราะเครื่องเดียวอาจใช้กันหลายคน */
  var DRAFT_KEY = 'exam.drafts', DONE_KEY = 'exam.done', SEEN_KEY = 'exam.seen', DRAFT_DAYS = 14, DRAFT_MAX = 40;
  // ข้อมูลในเครื่องอาจเสีย: ข้ามรายการที่ใช้ไม่ได้ หน้าเว็บต้องไม่พังตาม
  function readMap(k) {
    var v, good = {};
    try { v = JSON.parse(localStorage.getItem(k) || '{}'); } catch (e) { return good; }
    if (v && typeof v === 'object') Object.keys(v).forEach(function (x) { if (v[x] && typeof v[x] === 'object') good[x] = v[x]; });
    return good;
  }
  function posInt(x) { return typeof x === 'number' && x > 0 && isFinite(x) ? Math.floor(x) : 0; }
  // เก็บเฉพาะรายการล่าสุดไม่เกิน max รายการ
  function writeMap(k, map, max) {
    var keep = {};
    Object.keys(map).sort(function (a, b) { return (map[b].at || 0) - (map[a].at || 0); }).slice(0, max).forEach(function (x) { keep[x] = map[x]; });
    try { localStorage.setItem(k, JSON.stringify(keep)); } catch (e) { /* ignore */ }
  }
  // part ในเครื่อง = "ช่องเก็บ" ของการสอบแบบนั้น: พาร์ตเฉยๆ (สุ่ม หรือคลังที่ไม่ต้องสุ่ม), พาร์ต:all (ทำทั้งหมด), topic:หัวข้อ (แบบฝึก)
  function whoKey(s, level, part) { return [s.grade, s.nick, level, part].join('|'); }
  function slotOf(part, mode) { return part + (mode === 'all' ? ':all' : ''); }
  function getDraft(s, level, part) {
    var d = s && s.nick && s.grade && readMap(DRAFT_KEY)[whoKey(s, level, part)];
    return d && d.qs && typeof d.qs === 'object' && d.n > 0 && Date.now() - d.at < DRAFT_DAYS * 864e5 ? d : null;
  }
  function dropDraft() {
    var map = readMap(DRAFT_KEY); delete map[whoKey(student, exam.levelCode, exam.slot)]; writeMap(DRAFT_KEY, map, DRAFT_MAX);
  }

  // ปรับคำตอบแบบเติมคำให้เทียบกันได้: ไม่สนตัวพิมพ์ ช่องว่างซ้ำ และจุดท้าย
  function norm(s) {
    return String(s == null ? '' : s).trim().toLowerCase()
      .replace(/[’‘`]/g, "'").replace(/\s+/g, ' ').replace(/[.!?]+$/, '');
  }

  // แบ่งคลังโจทย์ของชั้นหนึ่งเป็นชุดฝึก: 1 พาร์ต = 1 ชุด (ตามลำดับในไฟล์)
  // รวมโจทย์ที่ครูแก้/ซ่อน/เพิ่มในห้องพักครู เข้ากับคลังจากไฟล์ JSON
  function withEdits(bank, level) {
    var api = window.examApi;
    if (!api || !api.hasBackend) return Promise.resolve(applyEdits(bank, level, {}));
    return api.getPublic().then(function (pub) { return applyEdits(bank, level, (pub && pub.edits) || {}); });
  }
  function applyEdits(bank, level, edits) {
    var seen = {}, qs = [];
    bank.questions.forEach(function (q) {
      seen[q.id] = true;
      var e = edits[q.id];
      if (e && 'hidden' in e ? e.hidden : q.hidden) return; // hidden ในไฟล์ = ข้อแบบเก่าที่เลิกใช้ เก็บไว้ให้ครูเปิดดูคะแนนเก่า ครูกดเลิกซ่อนได้
      qs.push(e ? Object.assign({}, q, e) : q);
    });
    Object.keys(edits).forEach(function (id) {
      var e = edits[id];
      if (seen[id] || e.hidden || e.level !== level || !e.question || !Array.isArray(e.choices)) return;
      qs.push(Object.assign({ id: id, level: level, exam: 'practice' }, e));
    });
    return { passages: bank.passages || [], questions: qs };
  }

  function setsOf(bank) {
    var order = [], by = {};
    bank.questions.forEach(function (q) {
      if (!by[q.part]) { by[q.part] = []; order.push(q.part); }
      by[q.part].push(q);
    });
    return order.map(function (p) { return { part: p, questions: by[p] }; });
  }
  function setMinutes(set) { return set.minutes || Math.round(set.questions.length * partInfo(set.part).min); }
  // จำนวนข้อที่สุ่มต่อครั้ง (pick ใน exams/index.json) · 0 = คลังมีไม่เกินนั้น ทำทุกข้อแบบเดิม ไม่ต้องให้เลือก
  function pickOf(b, set) { var n = set.parts ? 0 : posInt((b.pick || {})[set.part]); return set.questions.length > n ? n : 0; }
  function sized(set, n) { return { part: set.part, minutes: set.minutes, questions: { length: n } }; }

  /* ---------- สุ่มข้อสอบ: เลือกเป็นหน่วย (ทั้งบท หรือข้อเดี่ยว) ---------- */
  function unitsOf(qs) {
    var out = [], by = {};
    qs.forEach(function (q) {
      if (q.passageId && by[q.passageId]) { by[q.passageId].push(q); return; }
      var u = [q]; out.push(u); if (q.passageId) by[q.passageId] = u;
    });
    return out;
  }
  // ง่ายไปยากตามค่าเฉลี่ยของหน่วย ระดับเดียวกันสลับลำดับ
  function easyFirst(units) {
    return units.map(function (u) { return { u: u, d: u.reduce(function (n, q) { return n + (q.difficulty || 2); }, 0) / u.length, r: Math.random() }; })
      .sort(function (a, b) { return a.d - b.d || a.r - b.r; }).reduce(function (all, x) { return all.concat(x.u); }, []);
  }
  // ได้ n ข้อพอดี โดยรวมแล้วเป็นข้อที่เคยเจอน้อยครั้งที่สุด ที่เหลือสุ่ม · ถ้าหาพอดีไม่ได้ ใช้จำนวนที่ใกล้สุด
  function pickSet(qs, n, seen) {
    var units = unitsOf(qs), cap = n, best = [{ cost: 0 }], d;
    units.forEach(function (u) { cap = Math.max(cap, n + u.length); });
    units.forEach(function (u) {
      var c = Math.random() * u.length + u.reduce(function (s, q) { return s + 1000 * Math.min(posInt(seen[q.id]), 20); }, 0);
      for (var s = cap; s >= u.length; s--) {
        var b = best[s - u.length];
        if (b && (!best[s] || b.cost + c < best[s].cost)) best[s] = { cost: b.cost + c, prev: b, u: u };
      }
    });
    for (d = 0; d <= cap; d++) {
      var end = (d < n && best[n - d]) || best[n + d], got = [];
      if (end && end.u) { for (; end.u; end = end.prev) got.push(end.u); return easyFirst(got); }
    }
    return qs;
  }
  // แบบฝึกตามหัวข้อ: ข้อที่เพิ่งผิดก่อน แล้วข้อที่เคยเจอน้อยที่สุด
  var DRILL_MAX = 10;
  function pickDrill(qs, wrong, seen) {
    var got = qs.map(function (q) { return { q: q, c: wrong.indexOf(q.id) >= 0 ? -1 : posInt(seen[q.id]), r: Math.random() }; })
      .sort(function (a, b) { return a.c - b.c || a.r - b.r; }).slice(0, DRILL_MAX).map(function (x) { return x.q; });
    return easyFirst(unitsOf(got));
  }
  // จำนวนครั้งที่นักเรียนคนนี้เคยเจอแต่ละข้อในเครื่องนี้ { รหัสข้อ: ครั้ง }
  function seenOf(s, level) { var r = readMap(SEEN_KEY)[whoKey(s, level, '')]; return r && r.q && typeof r.q === 'object' ? r.q : {}; }
  function addSeen(s, level, ids) {
    if (!ids.length) return;
    var map = readMap(SEEN_KEY), k = whoKey(s, level, ''), q = seenOf(s, level);
    ids.forEach(function (id) { q[id] = posInt(q[id]) + 1; });
    map[k] = { at: Date.now(), q: q };
    writeMap(SEEN_KEY, map, 60);
  }

  function shortName(p) { return partInfo(p).short || partInfo(p).name; }
  // ชุดที่นักเรียนเลือกทำได้: ปกติ 1 พาร์ต = 1 ชุด ส่วนชุด full:true รวมทุกพาร์ตเป็นชุดเดียว จับเวลาตาม minutes
  function setsFor(b, bank) {
    var sets = setsOf(bank);
    if (!b.full || !sets.length) return sets;
    var parts = sets.filter(function (s) { return s.part !== 'writing'; }).concat(sets.filter(function (s) { return s.part === 'writing'; }));
    parts.forEach(function (s) { s.questions = byPassage(s.questions); });
    return [{ part: 'full', minutes: b.minutes, parts: parts, questions: parts.reduce(function (all, s) { return all.concat(s.questions); }, []) }];
  }
  // ข้อที่ใช้บทเดียวกันอยู่ติดกัน ที่เหลือคงลำดับในไฟล์ (ต้องตรงกับ fullOrder ใน teacher.js)
  function byPassage(qs) {
    var seen = {}, out = [];
    qs.forEach(function (q) {
      if (!q.passageId) { out.push(q); return; }
      if (seen[q.passageId]) return;
      seen[q.passageId] = true;
      out = out.concat(qs.filter(function (x) { return x.passageId === q.passageId; }));
    });
    return out;
  }
  // นับคำอังกฤษ: well-known, don't และ 10:30 นับเป็น 1 คำ
  function wordCount(s) { return (String(s || '').match(/[\p{L}\p{M}\p{N}]+(?:['’.:\-][\p{L}\p{M}\p{N}]+)*/gu) || []).length; }
  function goalText(q) { return q.minWords && q.maxWords ? q.minWords + '–' + q.maxWords + ' คำ' : ''; }

  /* ---------------- ฟอร์มชื่อและชั้น (ใช้ทั้งหน้าแรกและหน้าข้อสอบ) ---------------- */
  function setupWho(idx) {
    var nick = $('nick'), err = $('info-error'), picked = false, roster = [], mode = 'free', savedNick = '', savedGrade = '', told = '', now = '', sel = null;
    var grades = idx.grades || [];
    try {
      var saved = JSON.parse(localStorage.getItem(STUDENT_KEY) || 'null');
      if (saved) {
        savedNick = String(saved.nick || '');
        now = grades.indexOf(saved.grade) >= 0 ? saved.grade : '';
        picked = !!now; savedGrade = now;
      }
    } catch (e) { /* ignore */ }

    /* ปุ่มเดียวเปิดหน้าต่างเลือกชื่อ ชั้นเป็นแท็บด้านบน เนื้อในมี 4 แบบ (mode)
       pick  = ครูใส่รายชื่อแล้ว แตะเลือกจากตารางชื่อของชั้นนั้น
       free  = ยังไม่มีรายชื่อในแท็บ "รายชื่อ" หรือเป็นโหมดทดลอง พิมพ์ชื่อเองได้
       wait  = เปิดเว็บครั้งแรกในเครื่องนี้ กำลังโหลดรายชื่อ
       fail  = โหลดรายชื่อไม่ได้ ต้องกดลองใหม่ */
    var open = $('who-open'), help = el('p', 'nick-help'), on = false, since = 0, closing = 0, slide = null, cells = [], view = ''; // view = แท็บชั้นที่กำลังเปิดดู ยังไม่ใช่ชั้นที่เลือก (now) จนกว่าจะแตะชื่อ
    var d = el('dialog', 'book'), head = el('div', 'dlg-h'), title = el('h2', null, 'เลือกชื่อ'), shut = button('tool', '', hide);
    var tabs = el('div', 'bk-tabs'), page = el('div', 'bk-page'), msg = el('p', 'bk-msg'), again = button('btn ghost', 'โหลดรายชื่ออีกครั้ง', retry), list = el('ul', 'bk-list');
    var free = el('form', 'bk-free'), freeLab = el('label', null, 'ชื่อเล่น'), done = el('button', 'btn', 'ใช้ชื่อนี้');
    help.id = 'nick-help'; help.setAttribute('role', 'status'); open.parentNode.appendChild(help);
    open.setAttribute('aria-labelledby', 'who-lab who-open'); open.setAttribute('aria-describedby', 'nick-help'); open.setAttribute('aria-haspopup', 'dialog');
    d.id = 'dlg-who'; title.id = 'who-h'; d.setAttribute('aria-labelledby', 'who-h');
    shut.setAttribute('aria-label', 'ปิด'); shut.appendChild(icon('x')); head.appendChild(title); head.appendChild(shut);
    tabs.setAttribute('role', 'tablist'); tabs.setAttribute('aria-label', 'ระดับชั้น');
    page.id = 'who-page'; page.setAttribute('role', 'tabpanel'); page.tabIndex = -1; msg.setAttribute('role', 'status');
    list.id = 'who-list'; list.setAttribute('role', 'listbox'); list.setAttribute('aria-label', 'รายชื่อนักเรียน');
    freeLab.htmlFor = 'nick'; done.type = 'submit'; free.noValidate = true;
    [freeLab, nick, done].forEach(function (n) { free.appendChild(n); }); nick.hidden = false;
    [msg, again, list, free].forEach(function (n) { page.appendChild(n); });
    [head, tabs, page].forEach(function (n) { d.appendChild(n); });
    document.body.appendChild(d);
    grades.forEach(function (g, i) {
      var t = button('', g, function () { setGrade(i); });
      t.id = 'who-t' + i; t.setAttribute('role', 'tab'); t.setAttribute('aria-controls', 'who-page'); tabs.appendChild(t);
    });

    function low(s) { return String(s || '').trim().replace(/\s+/g, ' ').toLowerCase(); }
    function label(r) { return [r.nick, r.en, r.emoji].filter(Boolean).join(' '); }
    function mine(g) { return roster.filter(function (r) { return r.grade === g; }); }
    // ชื่อที่จำไว้หรือพิมพ์ไว้ตรงกับนักเรียนคนไหนในชั้น (ชื่อเต็มที่เลือก ชื่อไทย หรือชื่ออังกฤษที่ไม่ซ้ำใคร)
    function find(text) {
      var t = low(text), all = mine(now), en;
      if (!t) return null;
      en = all.filter(function (r) { return low(r.en) === t; });
      return all.filter(function (r) { return low(label(r)) === t; })[0] || all.filter(function (r) { return low(r.nick) === t; })[0] || (en.length === 1 ? en[0] : null);
    }
    function nameOf(box, r) {
      box.appendChild(el('span', 'emo', r.emoji || '')).setAttribute('aria-hidden', 'true');
      var t = box.appendChild(el('span', 'pk-t'));
      t.appendChild(el('b', null, r.nick));
      if (r.en) { t.appendChild(document.createTextNode(' ')); t.appendChild(el('span', 'en', r.en)).lang = 'en'; }
    }
    function noNames(g) { return 'ชั้น ' + g + ' ยังไม่มีรายชื่อ ให้บอกครูเพิ่มชื่อก่อน'; }
    function empty(g) { return mode === 'pick' && !!g && !mine(g).length; }
    function setSel(r) { sel = r || null; if (mode === 'pick') nick.value = sel ? label(sel) : ''; }
    // หน้าปุ่ม: ชื่อกับชั้นที่เลือก หรือคำบอกว่าต้องทำอะไร · fresh = เพิ่งเลือก ให้ค่าเลื่อนเข้ามา
    function paint(fresh) {
      var v = el('span', 'pk-v'), t, name = nickNow();
      open.textContent = ''; open.appendChild(v); open.appendChild(icon('right'));
      if (sel && mode === 'pick') nameOf(v, sel);
      else { t = v.appendChild(el('span', 'pk-t')); t.appendChild(el('b', null, name || 'เลือกชื่อ')); }
      v.lastChild.appendChild(el('small', null, name ? (now ? 'ชั้น ' + now : 'ยังไม่ได้เลือกชั้น') : mode === 'wait' ? 'กำลังโหลดรายชื่อ' : 'แตะเพื่อเลือกชั้นและชื่อ'));
      if (fresh && !reduceMotion && v.animate) v.animate([{ opacity: 0, transform: 'translateY(-6px)' }, { opacity: 1, transform: 'none' }], { duration: 200, easing: 'cubic-bezier(.22, 1, .36, 1)' });
      help.textContent = mode === 'fail' ? 'โหลดรายชื่อไม่ได้ เช็กอินเทอร์เน็ตแล้วลองใหม่' : empty(now) ? noNames(now) : '';
      help.hidden = !help.textContent;
    }
    // เนื้อในหน้าต่าง: แท็บชั้น แล้วตามด้วยรายชื่อ ช่องพิมพ์ หรือข้อความ
    function draw() {
      var at = grades.indexOf(view), held = list.contains(document.activeElement) ? cells.indexOf(document.activeElement) : -1, all = mode === 'pick' ? mine(view) : [], most = 0;
      each(tabs.children, function (t, i) { t.setAttribute('aria-selected', String(i === at)); t.tabIndex = i === Math.max(0, at) ? 0 : -1; });
      if (at >= 0) page.setAttribute('aria-labelledby', 'who-t' + at);
      msg.textContent = mode === 'wait' ? 'กำลังโหลดรายชื่อ' : mode === 'fail' ? 'โหลดรายชื่อไม่ได้ เช็กอินเทอร์เน็ตแล้วลองใหม่' : !view ? 'แตะเลือกชั้นด้านบนก่อน' : empty(view) ? noNames(view) : '';
      msg.hidden = !msg.textContent; again.hidden = mode !== 'fail'; free.hidden = mode !== 'free'; list.hidden = !all.length;
      // ความสูงคงที่ตามชั้นที่มีคนมากสุด สลับชั้นแล้วหน้าต่างไม่กระโดด
      if (mode === 'pick') grades.forEach(function (g) { most = Math.max(most, mine(g).length); });
      page.style.setProperty('--r3', Math.max(3, Math.ceil(most / 3))); page.style.setProperty('--r2', Math.max(3, Math.ceil(most / 2)));
      list.textContent = '';
      cells = all.map(function (r, i) {
        var n = el('li');
        n.setAttribute('role', 'option'); n.setAttribute('aria-selected', String(r === sel)); n.tabIndex = -1;
        n.who = r; nameOf(n, r); n.appendChild(icon('check'));
        // แตะซ้ำเร็วๆ: ชื่อที่เพิ่งขึ้นมาใต้นิ้วต้องไม่ถูกเลือกไปด้วย
        n.addEventListener('click', function (e) { if (!(e.detail && Date.now() - since < 300)) take(r); });
        list.appendChild(n); return n;
      });
      if (cells.length) cells[Math.max(0, all.indexOf(sel))].tabIndex = 0;
      if (held >= 0) { if (cells.length) goTo(Math.min(held, cells.length - 1)); else focusTab(); }
    }
    function goTo(i) { cells.forEach(function (n, k) { n.tabIndex = k === i ? 0 : -1; }); cells[i].focus(); }
    function focusTab() { tabs.children[Math.max(0, grades.indexOf(view))].focus(); }
    // เปลี่ยนแท็บชั้น = เปิดดูรายชื่อเท่านั้น ไม่เลือกใครให้เอง (ชื่อซ้ำข้ามชั้นคะแนนจะเข้าผิดคน)
    function setGrade(i) {
      var was = grades.indexOf(view);
      if (i === was) return;
      view = grades[i]; since = Date.now(); calm();
      if (mode === 'free') settle();
      draw(); page.scrollTop = 0;
      if (slide) slide.cancel();
      if (!reduceMotion && page.animate) slide = page.animate([{ opacity: 0, transform: 'translateX(' + (i > was ? 14 : -14) + 'px)' }, { opacity: 1, transform: 'none' }], { duration: 200, easing: 'cubic-bezier(.22, 1, .36, 1)' });
    }
    // ใช้ชั้นที่เปิดดูเป็นชั้นที่เลือก: พิมพ์ชื่อเองใช้ทันที แบบรายชื่อใช้ตอนปิดเฉพาะเมื่อยังไม่มีคนที่เลือกไว้
    function settle() {
      if (view === now || (mode !== 'free' && sel)) return;
      now = view; picked = true; if (mode !== 'free') savedNick = '';
      paint(); nick.dispatchEvent(new Event('change', { bubbles: true })); // ให้ป้ายทำแล้ว/ทำค้างที่หน้าแรกเปลี่ยนตาม
    }
    function take(r) {
      if (!on) return;
      now = savedGrade = r.grade; picked = true; savedNick = label(r); setSel(r); mark(false); err.textContent = ''; paint(true);
      cells.forEach(function (n, i) { n.setAttribute('aria-selected', String(cells[i].who === r)); });
      nick.dispatchEvent(new Event('input', { bubbles: true }));
      hide();
    }
    // เปิดและปิดเป็น transition ของ class on จึงกดสลับกลางคันได้ ปิดจริงเมื่อเลื่อนจบ
    function show() {
      clearTimeout(closing);
      if (!d.open) { view = now; draw(); if (d.showModal) d.showModal(); else d.setAttribute('open', ''); }
      d.getBoundingClientRect(); d.classList.add('on'); on = true; since = Date.now(); fit();
      var i = mine(view).indexOf(sel);
      if (mode === 'pick' && i >= 0) goTo(i); else focusTab();
    }
    function hide() {
      if (!on) return;
      on = false; d.classList.remove('on'); settle();
      closing = setTimeout(function () { if (d.close) d.close(); else d.removeAttribute('open'); }, reduceMotion ? 0 : 190);
    }
    // แป้นพิมพ์มือถือ (เฉพาะตอนพิมพ์ชื่อเอง): ยกแผ่นขึ้นเหนือแป้น
    function fit() { var v = window.visualViewport; if (v) d.style.setProperty('--kb', Math.max(0, Math.round(window.innerHeight - v.height * v.scale - v.offsetTop)) + 'px'); }
    if (window.visualViewport) window.visualViewport.addEventListener('resize', function () { if (on) fit(); });
    open.addEventListener('click', show);
    d.addEventListener('close', function () { clearTimeout(closing); on = false; d.classList.remove('on'); settle(); open.focus({ preventScroll: true }); });
    d.addEventListener('cancel', function (e) { e.preventDefault(); hide(); });
    d.addEventListener('click', function (e) { if (e.target === d && Date.now() - since > 300) hide(); }); // แตะพื้นหลัง
    tabs.addEventListener('keydown', function (e) {
      var k = e.key, n = grades.length, i = Array.prototype.indexOf.call(tabs.children, document.activeElement), to = k === 'ArrowRight' ? (i + 1) % n : k === 'ArrowLeft' ? (i + n - 1) % n : k === 'Home' ? 0 : k === 'End' ? n - 1 : -1;
      if (k === 'ArrowDown' && cells.length) { e.preventDefault(); goTo(Math.max(0, mine(view).indexOf(sel))); }
      if (to >= 0) { e.preventDefault(); setGrade(to); tabs.children[to].focus(); }
    });
    list.addEventListener('keydown', function (e) {
      var k = e.key, n = cells.length, i = cells.indexOf(document.activeElement), c = cells.filter(function (x) { return x.offsetTop === cells[0].offsetTop; }).length, to = null;
      if (i < 0) return;
      if (k === 'ArrowRight') to = i + 1; else if (k === 'ArrowLeft') to = i - 1;
      else if (k === 'ArrowDown') to = i + c < n ? i + c : i; else if (k === 'ArrowUp') to = i - c;
      else if (k === 'PageDown') to = Math.min(n - 1, i + c * 4); else if (k === 'PageUp') to = Math.max(0, i - c * 4);
      else if (k === 'Home') to = 0; else if (k === 'End') to = n - 1;
      else if (k === 'Enter' || k === ' ') { e.preventDefault(); if (!e.repeat) take(cells[i].who); return; }
      if (to == null) return;
      e.preventDefault();
      if (to < 0 && k === 'ArrowUp') focusTab(); else goTo(Math.max(0, Math.min(n - 1, to)));
    });
    free.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!now) { msg.textContent = 'แตะเลือกชั้นด้านบนก่อน'; msg.hidden = false; focusTab(); }
      else if (!nick.value.trim()) { nick.setAttribute('aria-invalid', 'true'); nick.focus(); }
      else { mark(false); err.textContent = ''; paint(true); hide(); }
    });

    // ใช้ข้อมูลล่าสุดกับช่องชื่อ ชื่อที่เลือกหรือจำไว้ยังอยู่ถ้ายังมีในรายการ
    function use(pub) {
      var typed = mode === 'pick' || mode === 'free' ? nick.value : '';
      if (!pub || pub.failed) { setSel(null); mode = pub ? 'fail' : 'wait'; paint(); if (d.open) draw(); return; }
      if (mode === 'wait' || mode === 'fail') calm();
      roster = (pub.roster || []).filter(function (r) { return r && r.nick && r.grade; });
      mode = pub.strict ? 'pick' : 'free';
      if (mode === 'pick') setSel(find(typed || (now === savedGrade ? savedNick : '')) || (sel && find(sel.nick))); else nick.value = sel ? sel.nick : typed || savedNick;
      if (mode === 'free' && d.open) settle();
      paint(); if (d.open) draw();
      nick.dispatchEvent(new Event('change', { bubbles: true }));
    }
    function load() {
      if (!(window.examApi && window.examApi.hasBackend)) { use({ roster: [] }); return; }
      use(window.examApi.peekPublic());
      return window.examApi.getPublic().then(use);
    }
    // ปุ่มลองใหม่หายไประหว่างโหลด: พาโฟกัสไปที่แท็บชั้น
    function retry() {
      calm();
      load().then(function () { if (on && !d.contains(document.activeElement) || document.activeElement === d) focusTab(); });
    }
    nick.addEventListener('input', function () { nick.removeAttribute('aria-invalid'); if (mode === 'free') { calm(); paint(); } });
    // ลบข้อความเตือนของฟอร์มนี้เมื่อเริ่มแก้ (ไม่ลบข้อความเตือนเรื่องพาร์ต)
    function calm() { if (told && err.textContent === told) err.textContent = ''; told = ''; }
    function mark(bad) { if (bad) open.setAttribute('aria-invalid', 'true'); else open.removeAttribute('aria-invalid'); }
    function nickNow() { return mode === 'free' ? nick.value.trim() : mode === 'pick' && sel ? sel.nick : ''; }
    paint(); load();

    return {
      peek: function () { return { grade: now, nick: nickNow() }; },
      // เดาชั้นจากชุดข้อสอบ แต่ไม่ทับค่าที่นักเรียนเลือกเองหรือที่จำไว้
      follow: function (label) { if (!picked) { now = grades.indexOf(label) >= 0 ? label : ''; paint(); } },
      read: function () {
        var s = { grade: now, nick: nickNow() };
        mark(!s.grade || !s.nick);
        err.textContent = !s.grade ? 'กรุณาเลือกระดับชั้น' : s.nick ? '' : mode === 'wait' ? 'รอโหลดรายชื่อสักครู่ แล้วกดเริ่มอีกครั้ง' : mode === 'fail' ? 'ยังโหลดรายชื่อไม่ได้ กดช่องเลือกชื่อแล้วโหลดอีกครั้ง'
          : mode === 'free' ? 'กรุณากรอกชื่อเล่น' : mine(now).length ? 'กรุณาเลือกชื่อ' : noNames(now);
        told = err.textContent;
        if (told) { open.focus(); return null; }
        try { localStorage.setItem(STUDENT_KEY, JSON.stringify(s)); } catch (e) { /* ignore */ }
        return s;
      }
    };
  }

  /* ---------------- หน้าแรก ---------------- */
  function radio(name, value, on, fn) {
    var i = el('input', 'sr');
    i.type = 'radio'; i.name = name; i.value = value; i.checked = on;
    i.addEventListener('change', fn);
    return i;
  }
  function announce(text) {
    var box = $('announce');
    box.textContent = ''; box.hidden = !text;
    if (text) { box.appendChild(el('b', null, 'ประกาศจากครู')); box.appendChild(el('span', null, text)); }
  }
  function initHome() {
    var tabs = $('level-tabs'), list = $('exam-list'), note = $('level-note'), sum = $('sum'), err = $('info-error');
    var bankNow = null, partNow = null, setNow = null, mode = '', turn = 0, who = null;
    if (window.examApi && window.examApi.hasBackend) {
      // แสดงประกาศที่จำไว้ก่อน หน้าจะได้ไม่ขยับตอนข้อมูลใหม่มาถึง
      try { announce((JSON.parse(localStorage.getItem('pub.cache') || 'null') || {}).announce); } catch (e) { /* ignore */ }
      window.examApi.getPublic().then(function (pub) { announce(pub && pub.announce); });
    }
    function total(s) {
      sum.textContent = ''; setNow = s;
      var n = s && pickOf(bankNow, s);
      if (!n) mode = '';
      modeBox(n, s && s.questions.length, mode, function (m) { mode = m; total(setNow); });
      if (!s) { sum.appendChild(el('span', null, 'ยังไม่ได้เลือกพาร์ต')); return; }
      sum.appendChild(el('b', null, bankNow.label + ' ' + partInfo(s.part).name));
      var now = n && mode !== 'all' ? sized(s, n) : s;
      sum.appendChild(el('span', null, now.questions.length + ' ข้อ ' + (s.minutes ? '' : 'ประมาณ ') + setMinutes(now) + ' นาที'));
      var ex = uniq(s.questions.map(function (q) { return EXAMS[q.exam]; }));
      if (ex.length) sum.appendChild(el('span', null, 'แนว ' + ex.join(', ')));
    }
    // ป้ายใต้ชื่อพาร์ต: ทำค้างไว้ / ทำแล้วพร้อมคะแนนล่าสุด ของชื่อที่กรอกอยู่
    function paintMarks() {
      if (!who || !bankNow) return;
      var s = who.peek(), done = readMap(DONE_KEY);
      each(list.querySelectorAll('.row'), function (row) {
        var p = row.querySelector('input').value, tx = row.querySelector('.tx'), old = tx.querySelector('.did');
        // สุ่มกับทำทั้งหมดเก็บแยกกัน ป้ายบอกอันล่าสุด
        var d = [p, slotOf(p, 'all')].map(function (x) { return getDraft(s, bankNow.level, x); }).sort(newest)[0];
        var r = s.nick && s.grade && [p, slotOf(p, 'all')].map(function (x) { return done[whoKey(s, bankNow.level, x)]; }).sort(newest)[0];
        if (old) tx.removeChild(old);
        if (!d && !(r && r.total > 0 && r.score >= 0)) return;
        var b = el('span', 'did' + (d ? ' wait' : ''));
        b.appendChild(icon(d ? 'pen' : 'check'));
        b.appendChild(el('span', null, d ? 'ทำค้างไว้ ตอบแล้ว ' + d.n + ' ข้อ' : 'ทำแล้ว ล่าสุดได้ ' + r.score + '/' + r.total + (r.pt > 0 ? ' ครั้งก่อน ' + r.ps + '/' + r.pt : '')));
        tx.appendChild(b);
      });
    }
    function newest(a, b) { return ((b && b.at) || 0) - ((a && a.at) || 0); }
    // เลือกพาร์ต: ปกติสุ่ม ถ้าค้างแบบทำทั้งหมดไว้อย่างเดียว ให้เลือกแบบนั้นไว้
    function choose(s) {
      var me = who.peek();
      partNow = s.part;
      mode = !getDraft(me, bankNow.level, s.part) && getDraft(me, bankNow.level, slotOf(s.part, 'all')) ? 'all' : 'pick';
      total(s);
    }
    function paintWho() { paintMarks(); paintMe(); paintRex(); }
    function paintRex() { try { if (who && window.rexBox) window.rexBox.home(who.peek()); } catch (e) { /* กล่อง Rex เสียก็ไม่กระทบหน้าแรก */ } }
    $('nick').addEventListener('input', paintWho);
    $('nick').addEventListener('change', paintWho);
    window.addEventListener('pageshow', function (e) { if (e.persisted) paintWho(); });

    /* ความก้าวหน้าของชื่อที่เลือกอยู่: ควรเสริมเรื่องไหน และข้อที่เคยผิด (js/progress.js จำในเครื่องนี้) */
    var labels = {}, meTurn = 0;
    function drillGo(level, id) {
      if (!who.read()) return;
      try { sessionStorage.setItem(GO_KEY, level + '/topic:' + id); } catch (e) { /* ignore */ }
      location.href = 'exam.html?bank=' + encodeURIComponent(level) + '&topic=' + encodeURIComponent(id);
    }
    function scoreText(x) { return 'ถูก ' + x.ok + ' จาก ' + x.n + ' ข้อ' + (x.was != null ? ' เดิม ' + Math.round(x.was * 100) + '%' : ''); }
    function topicRow(x, drill) {
      var li = el('li', 'me-r'), t = el('div', 'me-n');
      t.appendChild(el('b', null, x.name)).lang = 'en'; t.appendChild(el('span', null, x.th));
      li.appendChild(t); li.appendChild(el('span', 'me-s', scoreText(x)));
      if (drill && labels[x.level]) { var b = button('btn ghost', 'ฝึก', function () { drillGo(x.level, x.id); }); b.setAttribute('aria-label', 'ฝึก ' + x.name); li.appendChild(b); }
      return li;
    }
    function dueSets(s) {
      var due = window.examProgress.due(s);
      return Object.keys(due).filter(function (l) { return labels[l]; }).map(function (l) { return { level: l, n: due[l].length }; }).sort(function (a, b) { return b.n - a.n; });
    }
    function paintMe() {
      var box = $('me'), s = who && who.peek(), mine = ++meTurn;
      if (!s || !s.nick || !s.grade || !window.examProgress || !window.examProgress.read(s).runs.length) { box.hidden = true; return; }
      getTopics().then(function (topics) {
        if (mine !== meTurn) return;
        if (!topics) { box.hidden = true; return; }
        var r = window.examProgress.topics(s, function (i) { return window.examRecommend.groupOf(i, topics); }), sets = dueSets(s), n = sets.reduce(function (a, x) { return a + x.n; }, 0);
        box.textContent = ''; box.hidden = false;
        box.appendChild(el('h2', null, r.weak.length ? s.nick + ' ควรเสริมตอนนี้' : 'ความก้าวหน้าของ ' + s.nick));
        if (r.weak.length) { var ul = box.appendChild(el('ul')); r.weak.slice(0, 3).forEach(function (x) { ul.appendChild(topicRow(x, true)); }); }
        else box.appendChild(el('p', 'note', r.better.length || r.ok.length ? 'ช่วงนี้ไม่มีหัวข้อที่ต้องรีบเสริม' : 'ทำข้อสอบเพิ่มอีกหน่อย เว็บจะบอกได้ว่าควรเสริมเรื่องไหน'));
        var acts = box.appendChild(el('div', 'me-a'));
        if (n) acts.appendChild(button('btn', 'ทบทวนข้อที่เคยผิด ' + n + ' ข้อ' + (n > DRILL_MAX ? ' รอบละไม่เกิน ' + DRILL_MAX : ''), function () { if (sets.length === 1) drillGo(sets[0].level, BOOK); else openMe(s, r, sets); }));
        acts.appendChild(button('btn ghost', 'ดูทุกหัวข้อ', function () { openMe(s, r, sets); }));
      });
    }
    function openMe(s, r, sets) {
      var dlg = $('dlg-me'), body = $('me-body'); body.textContent = '';
      $('me-h').textContent = 'ความก้าวหน้าของ ' + s.nick;
      function part(title, note, list) {
        if (!list.length) return;
        body.appendChild(el('h3', null, title)); if (note) body.appendChild(el('p', 'note', note));
        var ul = body.appendChild(el('ul')); list.forEach(function (n) { ul.appendChild(n); });
      }
      var rows = function (drill) { return function (x) { return topicRow(x, drill); }; };
      part('ข้อที่เคยผิด', 'ตอบถูก 2 วันไม่ซ้ำกัน ข้อนั้นจะออกจากรายการ', sets.map(function (x) {
        var li = el('li', 'me-r'), t = el('div', 'me-n'); t.appendChild(el('b', null, labels[x.level])); li.appendChild(t); li.appendChild(el('span', 'me-s', x.n + ' ข้อ'));
        var b = button('btn ghost', 'ทบทวน', function () { drillGo(x.level, BOOK); }); b.setAttribute('aria-label', 'ทบทวนข้อที่เคยผิด ' + labels[x.level]); li.appendChild(b); return li;
      }));
      part('ควรเสริม', '', r.weak.map(rows(true)));
      part('ดีขึ้นแล้ว', '', r.better.map(rows(false)));
      part('ทำได้ดี', '', r.ok.map(rows(false)));
      part('ข้อมูลยังน้อย', 'ทำไม่ถึง 5 ข้อ ยังบอกไม่ได้ว่าถนัดหรือไม่', r.few.map(rows(true)));
      body.appendChild(el('p', 'note me-foot', 'นับจากประมาณ 10 ข้อล่าสุดของแต่ละหัวข้อ รวมแบบฝึก ข้อมูลนี้เก็บในเครื่องนี้เท่านั้น เปลี่ยนเครื่องแล้วจะไม่เห็น'));
      openDlg(dlg); $('me-h').focus();
    }
    $('dlg-me').addEventListener('click', function (e) { if (e.target === this || e.target.closest('[data-close]')) closeDlg(this); });
    function fail(e) { list.textContent = ''; list.appendChild(el('p', 'error', e.message)); }
    function pick(b) {
      var mine = ++turn; // กดเปลี่ยนชั้นเร็วๆ ใช้เฉพาะผลของครั้งล่าสุด
      bankNow = b; partNow = null; total(null);
      try { localStorage.setItem(LEVEL_KEY, b.level); } catch (e) { /* ignore */ }
      note.textContent = b.note || '';
      $('set-title').textContent = b.full ? b.label : !b.group ? 'ฝึกตามชั้น ' + b.label : b.group.indexOf(b.label) >= 0 ? b.group : b.group + ' ' + b.label;
      who.follow(b.group ? '' : b.label); // สนามสอบไม่ใช่ชั้นเรียน: ล้างชั้นที่เดาไว้ ให้นักเรียนเลือกเอง (ค่าที่เลือกหรือจำไว้ไม่ถูกทับ)
      list.textContent = '';
      list.appendChild(loadingDots());
      getJSON(b.file).then(function (bank) { return withEdits(bank, b.level); }).then(function (bank) {
        if (mine !== turn) return;
        list.textContent = '';
        setsFor(b, bank).forEach(function (s) {
          var info = partInfo(s.part), row = el('label', 'row' + (s.parts ? ' full' : '')), tx = el('span', 'tx');
          row.appendChild(radio('part', s.part, !!s.parts, function () { err.textContent = ''; choose(s); }));
          if (s.parts) choose(s); // มีรายการเดียว เลือกให้เลย
          row.appendChild(el('span', 'bub'));
          var nm = tx.appendChild(el('span', 'nm', info.name)); if (!s.parts) nm.lang = 'en';
          tx.appendChild(el('span', 'th', info.th));
          var one = sized(s, pickOf(b, s) || s.questions.length);
          tx.appendChild(el('span', 'mt', one.questions.length + ' ข้อ ' + setMinutes(one) + ' นาที'));
          if (s.parts) { tx.appendChild(partList(s.parts)); if (hasWriting(s.parts)) tx.appendChild(el('span', 'full-note', WRITE_NOTE)); }
          row.appendChild(tx);
          list.appendChild(row);
        });
        paintMarks();
      }).catch(function (e) { if (mine === turn) fail(e); });
    }
    getJSON('exams/index.json').then(function (idx) {
      var banks = idx.banks || [], saved = null, groups = {};
      banks.forEach(function (b) { labels[b.level] = b.label; });
      who = setupWho(idx); paintMe(); paintRex();
      try { saved = localStorage.getItem(LEVEL_KEY); } catch (e) { /* ignore */ }
      var start = banks.filter(function (b) { return b.level === saved; })[0] || banks[0];
      // ดัชนีขอบซ้ายแบ่งกลุ่มตาม "group" ชุดที่ไม่มีอยู่ในกลุ่มฝึกตามชั้น
      function groupOf(name) {
        if (groups[name]) return groups[name];
        var mine = banks.filter(function (b) { return (b.group || '') === name; });
        var g = el('div', 'lg'), row = groups[name] = el('div', 'lg-tabs'), title = name || 'ฝึกตามชั้น';
        g.setAttribute('role', 'group'); g.setAttribute('aria-label', title);
        // กลุ่มที่มีชุดเดียวและชื่อชุดบอกหัวข้ออยู่แล้ว ไม่ต้องเขียนชื่อซ้ำ
        if (mine.length === 1 && title.indexOf(mine[0].label) >= 0) g.classList.add('solo');
        else g.appendChild(el('p', 'lg-t', title.replace(/^ข้อสอบเข้า/, 'สอบเข้า\u200b'))).setAttribute('aria-hidden', 'true');
        // ชื่อชุดเป็นคำยาว (ชื่อโรงเรียน): ใช้ปุ่มกว้างขึ้น และบนมือถือตัดเป็นหลายแถว
        if (mine.some(function (b) { return b.label.split(' ').some(function (w) { return w.length > 7; }); }) && mine.length > 1) g.classList.add('names');
        g.appendChild(row);
        tabs.appendChild(g);
        return row;
      }
      banks.forEach(function (b) {
        var l = el('label', 'lv');
        l.appendChild(radio('level', b.level, b === start, function () { pick(b); }));
        l.appendChild(el('span', null, b.label.replace(' ', '\n')));
        groupOf(b.group || '').appendChild(l);
      });
      if (start) pick(start); else list.textContent = 'ยังไม่มีชุดข้อสอบ';
    }).catch(fail);
    // จอที่ฟอร์มอยู่ใต้รายการ: แตะเลือกพาร์ตแล้วเลื่อนให้เห็นปุ่มเริ่ม (ไม่เลื่อนตอนใช้คีย์บอร์ด)
    list.addEventListener('click', function (e) {
      var side = document.querySelector('.side');
      if (e.detail && e.target.type !== 'radio' && e.target.closest('.row') && side.offsetTop > list.offsetTop) side.scrollIntoView({ block: 'nearest', behavior: reduceMotion ? 'auto' : 'smooth' });
    });
    $('home-form').addEventListener('submit', function (e) {
      e.preventDefault();
      if (!who) return;
      if (!partNow) {
        err.textContent = 'เลือกพาร์ตก่อน 1 พาร์ต';
        var first = list.querySelector('input'); if (first) first.focus();
        return;
      }
      if (!who.read()) return;
      try { sessionStorage.setItem(GO_KEY, bankNow.level + '/' + slotOf(partNow, mode)); } catch (e2) { /* ignore */ }
      location.href = 'exam.html?bank=' + encodeURIComponent(bankNow.level) + '&part=' + encodeURIComponent(partNow) + (mode === 'all' ? '&n=all' : '');
    });
  }

  // ชุดเต็ม: รายชื่อพาร์ตตามลำดับที่ทำ พร้อมจำนวนข้อ (ใช้ทั้งหน้าแรกและหน้าก่อนเริ่ม)
  var WRITE_NOTE = 'ส่วน Writing เว็บเพิ่มเองเพื่อให้ฝึกเขียน ครูเป็นคนตรวจ ไม่รวมในคะแนนปรนัย', FULL_NOTE = 'โจทย์แต่งใหม่ตามแนว ไม่ใช่ข้อสอบจริง';
  function hasWriting(parts) { return parts.some(function (s) { return s.part === 'writing'; }); }
  function partList(parts) {
    var box = el('span', 'plist');
    parts.forEach(function (s) {
      var x = el('span', 'pl');
      x.appendChild(el('b', null, shortName(s.part))).lang = 'en';
      x.appendChild(el('span', null, s.questions.length + ' ข้อ'));
      box.appendChild(x);
    });
    return box;
  }

  // สุ่มหรือทำทั้งหมด (ใช้ทั้งหน้าแรกและหน้าก่อนเริ่ม) n = 0 คือไม่ต้องเลือก
  function modeBox(n, all, mode, fn) {
    var box = $('mode'), opts = $('mode-opts');
    box.hidden = !n;
    if (!n) { opts.textContent = ''; return; }
    if (opts.getAttribute('data-n') !== n + '/' + all || !opts.firstChild) {
      opts.setAttribute('data-n', n + '/' + all); opts.textContent = '';
      [['pick', 'สุ่ม ' + n + ' ข้อ'], ['all', 'ทำทั้งหมด ' + all + ' ข้อ']].forEach(function (x) {
        var l = el('label', 'md'); l.appendChild(radio('mode', x[0], false, function () { opts.fn(x[0]); }));
        l.appendChild(el('span', 'bub')); l.appendChild(el('span', 'md-t', x[1])); opts.appendChild(l);
      });
    }
    opts.fn = fn;
    each(opts.querySelectorAll('input'), function (i) { i.checked = i.value === (mode === 'all' ? 'all' : 'pick'); });
  }

  function loadingDots() {
    var d = el('div', 'loading');
    d.appendChild(el('i')); d.appendChild(el('i')); d.appendChild(el('i'));
    return d;
  }

  /* ---------------- หน้าข้อสอบ ---------------- */
  var exam, flat = [], answers = [], cur = 0, startAt = 0, timerId = null, student = null, lastPayload = null, shownPassage = null;
  // เครื่องมือระหว่างทำข้อสอบ: ไฮไลต์ ปากกา ตัดตัวเลือก ปักธง
  var tool = null, flags = [], outs = [], passageNodes = {}, qNodes = [], penNodes = [], docBound = false, extraMin = 0;
  // สีและขนาดของปากกา/ไฮไลต์ (จำไว้ในเครื่อง)
  var PEN_COLORS = [['แดง', '#d64535'], ['น้ำเงิน', '#2f62c9'], ['เขียว', '#2e8b57'], ['ดำ', 'ink']];
  var PEN_SIZES = [['เล็ก', 2], ['กลาง', 4], ['ใหญ่', 7]];
  var HL_COLORS = [['เหลือง', 'rgba(250, 214, 92, .6)'], ['เขียว', 'rgba(140, 215, 140, .55)'], ['ชมพู', 'rgba(245, 150, 190, .5)'], ['ฟ้า', 'rgba(130, 190, 245, .5)']];
  var HL_SIZES = [['บาง', '38%'], ['กลาง', '62%'], ['เต็ม', '100%']];
  var ink = { pen: '#d64535', penW: 4, hl: 'rgba(250, 214, 92, .6)', hlH: '100%' };
  try { var savedInk = JSON.parse(localStorage.getItem('ui.ink') || 'null'); if (savedInk) for (var ik in ink) if (savedInk[ik] != null) ink[ik] = savedInk[ik]; } catch (e) { /* ignore */ }

  function fail(msg) { $('error-text').textContent = msg; show('screen-error'); }

  function initExam() {
    var qs = new URLSearchParams(location.search);
    var level = qs.get('bank'), drill = qs.get('topic'), part = drill || qs.get('part');
    if (!/^[\w-]+$/.test(level || '') || !/^[\w-]+$/.test(part || '')) return fail('ไม่พบชุดข้อสอบนี้');
    getJSON('exams/index.json').then(function (idx) {
      var b = (idx.banks || []).filter(function (x) { return x.level === level; })[0];
      if (!b) throw new Error('no bank');
      return getJSON(b.file).then(function (raw) { return withEdits(raw, b.level).then(function (bank) {
        src = { b: b, bank: bank, raw: raw, wrong: [] };
        if (drill) return openDrill(idx, drill);
        var set = setsFor(b, bank).filter(function (s) { return s.part === part; })[0];
        if (!set) throw new Error(b.full ? 'full only' : 'no part');
        src.set = set; src.pick = pickOf(b, set);
        setMode(src.pick ? (qs.get('n') === 'all' ? 'all' : 'pick') : '');
        setupInfo(idx);
      }); });
    }).catch(function (e) { fail(e.message === 'full only' ? 'ชุดนี้ทำแยกพาร์ตไม่ได้ ให้เลือก "ข้อสอบเต็มชุด" จากหน้าแรก' : e.message === 'no book' ? 'วันนี้ไม่มีข้อที่เคยผิดให้ทบทวนในชุดนี้แล้ว' : e.message === 'no drill' ? 'ยังเปิดแบบฝึกหัวข้อนี้ไม่ได้ ลองใหม่อีกครั้ง หรือเลือกข้อสอบจากหน้าแรก' : 'ไม่พบชุดข้อสอบนี้'); });
  }

  /* src = ที่มาของข้อสอบหน้านี้ { b, bank, raw, set, pick, mode, drill, wrong }
     mode: '' ทำทุกข้อแบบเดิม · 'pick' สุ่ม · 'all' ทำทั้งหมด · 'drill' แบบฝึกตามหัวข้อ (ไม่ส่งคะแนนให้ครู) */
  var src = null, topicsReq = null, LEARN_KEY = 'exam.learn';
  function getTopics() {
    return topicsReq || (topicsReq = getJSON('data/topics.json').catch(function () { topicsReq = null; return null; }));
  }
  function setMode(m) {
    var set = src.set, n = m === 'pick' ? pickSet(set.questions, src.pick, {}).length : set.questions.length;
    src.mode = m;
    exam = buildExam(src.b, src.bank, { part: set.part, minutes: set.minutes, parts: set.parts, questions: set.questions.slice(0, n) });
  }
  function inGroup(id, topics) { return src.bank.questions.filter(function (q) { var g = q.type !== 'writing' && window.examRecommend.groupOf(q, topics); return g && g.id === id; }); }
  // ผลสอบล่าสุดในแท็บนี้ ใช้เลือกข้อที่เพิ่งผิด และบอกหัวข้อที่เหลือหลังฝึกเสร็จ
  function readLearn() {
    try { var v = JSON.parse(sessionStorage.getItem(LEARN_KEY)); return v && v.level === src.b.level && Array.isArray(v.items) ? v : null; } catch (e) { return null; }
  }
  function writeLearn(v) { try { sessionStorage.setItem(LEARN_KEY, JSON.stringify(v)); } catch (e) { /* ignore */ } }
  // ทบทวนข้อที่เคยผิด (js/progress.js) ใช้ระบบแบบฝึกเดิม: ?bank=<ชุด>&topic=wrong-book
  var BOOK = 'wrong-book';
  function bookOf(s) {
    var ids = (s && window.examProgress && window.examProgress.due(s)[src.b.level]) || [];
    return src.set.questions.filter(function (q) { return ids.indexOf(q.id) >= 0; });
  }
  function openBook(idx) {
    var s = null, n;
    try { s = JSON.parse(localStorage.getItem(STUDENT_KEY)); } catch (e) { /* ignore */ }
    src.mode = 'drill'; src.drill = { id: BOOK, name: 'ข้อที่เคยผิด', th: 'ตอบถูก 2 วันไม่ซ้ำกัน ข้อนั้นจะออกจากรายการ' };
    src.set = { part: 'topic:' + BOOK, questions: src.bank.questions.filter(function (q) { return q.type !== 'writing'; }) };
    if (s && window.examProgress) window.examProgress.prune(s, src.b.level, src.set.questions.map(function (q) { return q.id; }));
    n = bookOf(s).length;
    if (!n && !getDraft(s, src.b.level, src.set.part)) throw new Error('no book');
    exam = buildExam(src.b, src.bank, { part: src.set.part, questions: src.set.questions.slice(0, Math.min(DRILL_MAX, n || 1)) });
    setupInfo(idx);
  }
  function openDrill(idx, id) {
    if (id === BOOK) return openBook(idx);
    return getTopics().then(function (topics) {
      var g = topics && topics.groups.filter(function (x) { return x.id === id; })[0], qs = g ? inGroup(id, topics) : [], last = readLearn();
      if (!qs.length) throw new Error('no drill');
      src.mode = 'drill'; src.drill = g;
      src.set = { part: 'topic:' + id, questions: qs };
      if (last) src.wrong = last.items.filter(function (x) { return x.ok === false; }).map(function (x) { return x.id; });
      exam = buildExam(src.b, src.bank, { part: src.set.part, questions: qs.slice(0, DRILL_MAX) });
      setupInfo(idx);
    });
  }
  // ข้อที่จะได้ทำจริง: ชุดเดิมถ้าทำค้างไว้ ไม่อย่างนั้นสุ่มใหม่
  function chosen(draft) {
    var set = src.set, by = {}, base;
    if (src.mode !== 'pick' && src.mode !== 'drill') return set.questions;
    if (draft && Array.isArray(draft.ids)) {
      set.questions.forEach(function (q) { by[q.id] = q; });
      return draft.ids.map(function (id) { return by[id]; }).filter(Boolean);
    }
    if (draft) { // ทำค้างไว้ก่อนเพิ่มคลัง: ข้อชุดเดิมคือข้อแรกๆ ของไฟล์ กับข้อที่ครูเพิ่มเอง
      base = oldIds(); src.raw.questions.forEach(function (q) { by[q.id] = true; });
      return set.questions.filter(function (q) { return base.indexOf(q.id) >= 0 || !by[q.id] || draft.qs[q.id]; });
    }
    if (src.drill && src.drill.id === BOOK) return pickDrill(bookOf(student), [], {});
    return src.mode === 'drill' ? pickDrill(set.questions, src.wrong, seenOf(student, src.b.level)) : pickSet(set.questions, src.pick, seenOf(student, src.b.level));
  }
  function oldIds() { return src.raw.questions.filter(function (q) { return q.part === src.set.part; }).slice(0, src.pick).map(function (q) { return q.id; }); }
  // เคยทำพาร์ตนี้จบก่อนมีระบบสุ่ม (บันทึกเก่าไม่มี v): ถือว่าเคยเจอข้อชุดเดิมแล้ว
  function noteOldRun() {
    if (src.mode !== 'pick') return;
    var map = readMap(DONE_KEY), r = map[whoKey(student, src.b.level, src.set.part)], seen = seenOf(student, src.b.level);
    if (!r || r.v) return;
    r.v = 2; writeMap(DONE_KEY, map, 300);
    addSeen(student, src.b.level, oldIds().filter(function (id) { return !seen[id]; }));
  }

  // แปลงชุดฝึกเป็นข้อสอบ: พาร์ตที่มีบทความแบ่งแท็บตามบทความ ที่เหลือแบ่งแท็บละ 10 ข้อ
  function buildExam(b, bank, set) {
    var info = partInfo(set.part), passages = {}, groups = [], byPassage = {}, single = null, at = 0, drill = src.drill;
    bank.passages.forEach(function (p) { passages[p.id] = p; });
    function toItem(q) {
      var item = {
        id: q.id, type: q.type === 'fill' || q.type === 'writing' ? q.type : 'choice', q: q.question, choices: q.choices, answer: q.answer,
        explain: q.explanation_th, passage: q.passageId ? passages[q.passageId] || null : null, part: q.part, topic: q.topic
      };
      if (item.type === 'writing') { item.minWords = q.minWords; item.maxWords = q.maxWords; item.points = q.points; item.rubric = q.rubric_th || []; item.sample = q.sample; }
      return item;
    }
    // ชุดเต็ม: 1 แท็บ = 1 พาร์ต
    if (set.parts) groups = set.parts.map(function (s) { return { name: shortName(s.part), questions: s.questions.map(toItem) }; });
    else if (drill) groups = [{ name: '', questions: set.questions.map(toItem) }];
    else set.questions.forEach(function (q) {
      var item = toItem(q);
      if (item.passage) {
        if (!byPassage[q.passageId]) {
          byPassage[q.passageId] = { name: 'บทที่ ' + (Object.keys(byPassage).length + 1), questions: [] };
          groups.push(byPassage[q.passageId]);
        }
        byPassage[q.passageId].questions.push(item);
      } else {
        if (!single || single.questions.length >= GROUP_SIZE) groups.push(single = { name: '', questions: [] });
        single.questions.push(item);
      }
    });
    groups.forEach(function (g) { if (!g.name && !drill) g.name = 'ข้อ ' + (at + 1) + '–' + (at + g.questions.length); at += g.questions.length; });
    return {
      title: b.label + ' · ' + (drill ? 'ฝึก ' + drill.name : info.name), partName: drill ? 'ฝึก ' + drill.name : info.name, level: b.label, levelCode: b.level, slot: slotOf(set.part, src.mode), topic: drill ? drill.th : info.th, group: b.group || '',
      exams: uniq(set.questions.map(function (q) { return EXAMS[q.exam]; })),
      timeLimitMin: drill ? 0 : setMinutes(set), parts: groups, count: set.questions.length, full: set.parts || null
    };
  }

  function setupInfo(idx) {
    var ex = exam;
    document.title = ex.title + ' · ห้องเรียนเด็กRex';
    $('info-level').textContent = ex.level;
    $('info-title').textContent = ex.partName;
    if (ex.full || src.drill) { $('info-title').lang = 'th'; $('info-title').className = 'th-title'; }
    $('info-topic').textContent = ex.topic;
    function facts() {
      $('info-facts').textContent = '';
      [['จำนวน', exam.count + ' ข้อ'], ['เวลา', src.drill ? 'ไม่จำกัด' : (exam.full ? '' : 'ประมาณ ') + exam.timeLimitMin + ' นาที'], src.drill ? ['คะแนน', DRILL_NOTE] : ['แนวข้อสอบ', exam.exams.join(', ')]].forEach(function (x) {
        if (!x[1]) return;
        var d = el('div'); d.appendChild(el('dt', null, x[0])); d.appendChild(el('dd', null, x[1])); $('info-facts').appendChild(d);
      });
    }
    function paintMode() { facts(); modeBox(src.pick, src.set.questions.length, src.mode, function (m) { setMode(m); paintMode(); }); }
    paintMode();
    if (ex.full) {
      var pd = el('div'); pd.appendChild(el('dt', null, 'พาร์ต')); pd.appendChild(el('dd')).appendChild(partList(ex.full)); $('info-facts').appendChild(pd);
      $('info-facts').parentNode.appendChild(el('p', 'full-note', FULL_NOTE + (hasWriting(ex.full) ? ' ' + WRITE_NOTE : '')));
    }
    var who = setupWho(idx);
    if (!ex.group) who.follow(ex.level); // เดาจากระดับของชุดข้อสอบ (สนามสอบไม่ใช่ชั้นเรียน ให้นักเรียนเลือกเอง)

    var go = null;
    try { go = sessionStorage.getItem(GO_KEY); sessionStorage.removeItem(GO_KEY); } catch (e) { /* ignore */ }
    if (go === ex.levelCode + '/' + ex.slot && (student = who.read())) { begin(); return; }

    $('info-form').addEventListener('submit', function (e) {
      e.preventDefault();
      if (exam.started || !(student = who.read())) return;
      begin();
    });
    show('screen-info');
    // รีเฟรชหรือเปิดลิงก์เดิมซ้ำ: ถามเลยว่าจะทำต่อไหม ไม่ต้องกดเริ่มก่อน
    var s = who.peek();
    if (getDraft(s, ex.levelCode, ex.slot)) { student = s; begin(); }
  }

  // เริ่มทำข้อสอบ ถ้ามีที่ทำค้างไว้ให้เลือกก่อนว่าจะทำต่อหรือเริ่มใหม่
  function begin() {
    var d = getDraft(student, exam.levelCode, exam.slot), dlg = $('dlg-resume'), left;
    if (d && !chosen(d).some(function (q) { return d.qs[q.id]; })) { dropDraft(); d = null; } // ข้อที่ค้างไว้เลิกใช้หมดแล้ว เริ่มใหม่เลย
    left = d ? chosen(d).length : 0;
    // ลิงก์ในแถบที่อยู่ตรงกับแบบที่ทำ รีเฟรชแล้วจะได้กลับมาที่เดิม
    if (src.pick) history.replaceState(null, '', location.pathname + '?bank=' + src.b.level + '&part=' + src.set.part + (src.mode === 'all' ? '&n=all' : ''));
    if (!left && src.drill && src.drill.id === BOOK && !bookOf(student).length) { show('screen-info'); $('info-error').textContent = 'ชื่อนี้ไม่มีข้อที่เคยผิดให้ทบทวนในชุดนี้'; return; }
    if (!left) { startExam(); return; }
    show('screen-info');
    $('resume-body').textContent = '';
    $('resume-body').appendChild(el('p', null, student.nick + ' ทำชุดนี้ค้างไว้ ตอบแล้ว ' + d.n + ' จาก ' + left + ' ข้อ ใช้เวลาไป ' + fmtTime(posInt(d.secs))));
    $('resume-body').appendChild(el('p', 'sub-note', 'เวลาจะเดินต่อจากเดิม ส่วนไฮไลต์และลายปากกาไม่ได้เก็บไว้'));
    function choose(keep) { return function () { if (exam.started) return; closeDlg(dlg); if (!keep) dropDraft(); startExam(keep ? d : null); }; }
    $('resume-go').onclick = choose(true);
    $('resume-new').onclick = choose(false);
    dlg.onclick = function (e) { if (e.target === dlg || e.target.closest('[data-close]')) closeDlg(dlg); };
    openDlg(dlg);
    $('resume-go').focus();
  }

  // ลายเซ็นของโจทย์: ถ้าครูแก้โจทย์หรือตัวเลือกระหว่างนั้น คำตอบเดิมของข้อนั้นจะไม่ถูกนำกลับมา
  function sig(q) {
    var t = q.q + '\n' + (q.choices || []).join('\n'), h = 0;
    for (var i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0;
    return h;
  }
  function saveDraft() {
    if (!exam || !exam.started || exam.sent || !flat.length) return;
    var qs = {}, n = 0, any = false;
    flat.forEach(function (f, i) {
      var cut = outs[i] ? Object.keys(outs[i]).filter(function (c) { return outs[i][c]; }).map(Number) : [];
      if (answers[i] == null && !flags[i] && !cut.length) return;
      if (answers[i] != null) n++;
      any = true;
      qs[f.q.id] = { a: answers[i], f: flags[i] ? 1 : 0, o: cut, s: sig(f.q) };
    });
    var map = readMap(DRAFT_KEY), k = whoKey(student, exam.levelCode, exam.slot);
    if (any && n) map[k] = { ids: flat.map(function (f) { return f.q.id; }), at: Date.now(), n: n, secs: elapsed(), extra: extraMin, cur: flat[cur] ? flat[cur].q.id : '', qs: qs };
    else delete map[k];
    writeMap(DRAFT_KEY, map, DRAFT_MAX);
  }
  // ระหว่างพิมพ์ข้อเขียน: เก็บร่างหลังหยุดพิมพ์ครู่หนึ่ง (ปิดหน้าหรือเปลี่ยนข้อก็เก็บให้อยู่แล้ว)
  var WRITE_MAX = 3000, draftTimer = null;
  function saveDraftSoon() { clearTimeout(draftTimer); draftTimer = setTimeout(saveDraft, 400); }
  // คืนค่าลำดับข้อที่ค้างไว้
  function restoreDraft(d) {
    var at = 0;
    flat.forEach(function (f, i) {
      var x = d.qs[f.q.id];
      if (f.q.id === d.cur) at = i;
      if (!x || x.s !== sig(f.q)) return;
      var okA = f.q.type !== 'choice' ? typeof x.a === 'string' : posInt(x.a) === x.a && x.a < f.q.choices.length;
      answers[i] = !okA ? null : f.q.type === 'writing' ? x.a.slice(0, WRITE_MAX) : x.a;
      flags[i] = !!x.f;
      if (Array.isArray(x.o) && x.o.length) { outs[i] = {}; x.o.forEach(function (c) { outs[i][c] = true; }); }
    });
    extraMin = posInt(d.extra);
    exam.timeLimitMin = (exam.timeLimitMin || 0) + extraMin;
    if (extraMin) $('extra').title = 'เพิ่มเวลาแล้ว ' + extraMin + ' นาที';
    return at;
  }

  function openDlg(d) { if (d.open) return; if (d.showModal) d.showModal(); else d.setAttribute('open', ''); }
  function closeDlg(d) { if (!d.open && !d.hasAttribute('open')) return; if (d.close) d.close(); else d.removeAttribute('open'); if (d.id === 'dlg-sheet') $('aside').appendChild($('ans')); }

  function startExam(draft) {
    noteOldRun();
    if (src.mode === 'pick' || src.drill) exam = buildExam(src.b, src.bank, { part: src.set.part, questions: chosen(draft) });
    exam.started = true;
    met = {}; if (draft) Object.keys(draft.qs).forEach(function (id) { met[id] = true; });
    flat = [];
    exam.parts.forEach(function (p, pi) {
      p.questions.forEach(function (q) { flat.push({ part: pi, q: q }); });
    });
    answers = flat.map(function () { return null; });
    extraMin = 0;
    flags = []; outs = []; qNodes = []; penNodes = []; passageNodes = {}; tool = null; shownPassage = null;
    cur = -1;
    var first = draft ? restoreDraft(draft) : 0;
    $('exam-title').textContent = exam.level + ' ' + exam.partName;
    $('exam-who').textContent = student.nick + ' ' + student.grade;
    document.body.classList.toggle('full-exam', !!exam.full);
    if (src.drill) { // แบบฝึก: บอกบนจอว่าไม่ส่งครู ไม่จับเวลา ปุ่มใช้คำว่าตรวจแทนส่ง
      $('drill-note').hidden = false; $('extra').hidden = true;
      $('submit').textContent = $('send-h').textContent = $('send-ok').textContent = SEND = 'ตรวจคำตอบ';
      each(document.querySelectorAll('.redo'), function (b) { b.textContent = src.drill.id === BOOK ? 'ทบทวนข้อที่เหลือ' : 'ฝึกหัวข้อนี้อีกครั้ง'; });
    }
    $('qnav').style.setProperty('--rows', Math.ceil(flat.length / 2));

    // แท็บบท/ช่วงข้อ และกระดาษคำตอบ: กดเลขเพื่อไปข้อนั้น หรือฝนวงได้เลย
    $('tabs').hidden = $('res-parts').hidden = exam.parts.length < 2; // ช่วงเดียวทั้งชุด ไม่ต้องมีแท็บ
    exam.parts.forEach(function (p, pi) {
      $('tabs').appendChild(button('', p.name, function () {
        for (var i = 0; i < flat.length; i++) if (flat[i].part === pi) { closeDlg($('dlg-sheet')); go(i); break; }
      }));
    });
    flat.forEach(function (f, i) {
      var r = el('div', 'omr-r');
      r.appendChild(button('omr-n', String(i + 1), function () { closeDlg($('dlg-sheet')); go(i); }));
      if (f.q.type === 'fill') r.appendChild(el('span', 'omr-fill'));
      else if (f.q.type === 'writing') r.appendChild(button('omr-w', '', function () { closeDlg($('dlg-sheet')); go(i); }));
      else f.q.choices.forEach(function (_, c) {
        var b = button('o', choiceKey(f.q, c), function () { pick(c, i); });
        b.setAttribute('aria-label', 'ข้อ ' + (i + 1) + ' ตอบ ' + choiceKey(f.q, c));
        r.appendChild(b);
      });
      $('qnav').appendChild(r);
    });
    $('open-sheet').addEventListener('click', function () {
      $('dlg-sheet-in').appendChild($('ans')); openDlg($('dlg-sheet'));
      var c = $('qnav').children[cur]; if (c) c.scrollIntoView({ block: 'center' });
    });
    $('dlg-sheet').addEventListener('close', function () { $('aside').appendChild($('ans')); });
    each(document.querySelectorAll('dialog'), function (d) {
      d.addEventListener('click', function (e) { if (e.target === d || e.target.closest('[data-close]')) closeDlg(d); });
    });
    // จอกว้างขึ้นขณะเปิดกระดาษคำตอบ (เช่นหมุนแท็บเล็ต) กระดาษคำตอบข้างโจทย์ต้องกลับมาอยู่ที่เดิม
    window.addEventListener('resize', function () { if ($('dlg-sheet').open && getComputedStyle($('open-sheet')).display === 'none') closeDlg($('dlg-sheet')); });
    each($('ptabs').children, function (b, n) { b.addEventListener('click', function () { passageTab(n); }); });
    $('prev').addEventListener('click', function () { go(cur - 1); });
    $('next').addEventListener('click', function () { if (cur === flat.length - 1) submit(); else go(cur + 1); });
    $('submit').addEventListener('click', submit);
    $('send-ok').addEventListener('click', finish);
    // จำนวนครั้งที่ขอเพิ่มเวลาได้ (ครูตั้งในห้องพักครู)
    var extraMax = Infinity;
    if (window.examApi && window.examApi.hasBackend) window.examApi.getPublic().then(function (pub) {
      var lim = (pub && pub.extraLimit) || 'ไม่จำกัด';
      if (lim === 'ปิด') { $('extra').hidden = true; extraMax = 0; }
      else if (/^\d+/.test(lim)) extraMax = parseInt(lim, 10);
      if (extraMax && extraMin / 5 >= extraMax) $('extra').disabled = true;
    });
    $('extra').addEventListener('click', function () {
      // เพิ่มเวลาครั้งละ 5 นาที (ครูเห็นในชีตว่าเพิ่มไปเท่าไร)
      if (extraMin / 5 >= extraMax) return;
      extraMin += 5;
      var last = extraMin / 5 >= extraMax;
      if (last) $('extra').disabled = true;
      exam.timeLimitMin = (exam.timeLimitMin || 0) + 5;
      $('extra').title = 'เพิ่มเวลาแล้ว ' + extraMin + ' นาที';
      say('เพิ่มเวลาแล้วรวม ' + extraMin + ' นาที' + (last ? ' ครบจำนวนที่ครูให้แล้ว' : ''));
      tick(); saveDraft();
      var tb = $('timer-box');
      tb.classList.remove('bump'); void tb.offsetWidth; tb.classList.add('bump');
    });
    setupTools();
    moveTools(true);
    window.addEventListener('beforeunload', guardLeave);

    window.addEventListener('pagehide', function () { saveDraft(); liveAway(true); });
    document.addEventListener('visibilitychange', function () { if (document.hidden) saveDraft(); liveAway(document.hidden); });
    window.addEventListener('pageshow', function (e) { if (e.persisted) liveAway(document.hidden); });

    startAt = Date.now() - (draft ? posInt(draft.secs) * 1000 : 0);
    tick();
    timerId = setInterval(tick, 1000);
    // กดปุ่มเริ่ม/ทำต่อซ้ำเร็วๆ: การกดที่เกินมาต้องไม่ไปโดนตัวเลือกที่โผล่มาใต้นิ้ว
    calmTaps('screen-exam');
    show('screen-exam');
    go(first);
    // เริ่มส่งหลังเปิดข้อแรกแล้ว ครูจะได้เห็นเลขข้อถูกตั้งแต่ครั้งแรก
    live = !src.drill && window.examApi && window.examApi.live ? window.examApi.live(liveState) : null;
    $('live-note').hidden = !live || !window.examApi.hasBackend;
  }

  // ปุ่มขนาดตัวอักษรและโหมดมืด: ตอนทำข้อสอบย้ายลงแถบเครื่องมือ หัวเว็บจะได้มีที่ให้เวลา
  var met = {}, DRILL_NOTE = 'แบบฝึกนี้ไม่ส่งคะแนนให้ครู';
  // จดข้อที่เพิ่งเจอ (ครั้งละ 1 ต่อการสอบ) ไว้เลือกข้อใหม่ก่อนในรอบหน้า
  function meet(ids) {
    ids = ids.filter(function (id) { return !met[id]; }); ids.forEach(function (id) { met[id] = true; });
    addSeen(student, exam.levelCode, ids);
  }
  function moveTools(toBar) {
    var box = document.querySelector('.head-tools'); if (!box) return;
    var link = box.querySelector('.room-link'); if (link) link.hidden = toBar;
    if (toBar) $('toolbar').insertBefore(box, $('t-opts')); else document.querySelector('header.site').appendChild(box);
  }

  function calmTaps(id) {
    var opened = Date.now();
    $(id).addEventListener('click', function (e) { if (e.detail && Date.now() - opened < 500) { e.preventDefault(); e.stopPropagation(); } }, true);
  }
  function guardLeave(e) { e.preventDefault(); e.returnValue = ''; }

  function elapsed() { return Math.floor((Date.now() - startAt) / 1000); }
  // ข้อมูลที่ครูเห็นในหน้า "ดูสด" ของห้องพักครู รูปแบบคำตอบเดียวกับที่ลงชีต มีเฉพาะข้อที่ตอบแล้ว
  var live = null;
  function liveState() {
    var list = [], words = null;
    flat.forEach(function (f, i) {
      if (f.q.type === 'writing') { words = (words || 0) + (answers[i] == null ? 0 : wordCount(answers[i])); return; }
      if (answers[i] != null) list.push((i + 1) + ':' + answerKey(f.q, answers[i]) + ' #' + f.q.id + (isCorrect(f.q, answers[i]) ? ' ✓' : ' ✗'));
    });
    return { grade: student.grade, nick: student.nick, exam: exam.level + ' ' + exam.partName, part: exam.partName, total: flat.length, cur: cur + 1, curId: flat[cur] ? flat[cur].q.id : '',
      secs: elapsed(), limit: Math.round((exam.timeLimitMin || 0) * 60), extra: extraMin, words: words, answers: list.join(' | ') };
  }
  // เด็กปัดทิ้ง ปิดหน้า หรือสลับไปแอปอื่น: บอกครูทันที กลับมาแล้วส่งต่อเอง
  function liveAway(gone) { if (live) { try { live.away(gone); } catch (e) { live = null; } } }
  function tick() {
    var sec = elapsed(), max = exam.timeLimitMin, late = !!max && sec > max * 60;
    $('timer').textContent = fmtTime(sec);
    $('timer-max').textContent = max ? (late ? ' เกิน ' : ' / ') + fmtTime(max * 60) : '';
    $('timer-box').classList.toggle('late', late);
    if (live) { try { live.tick(); } catch (e) { live = null; } } // ดูสดพังต้องไม่กวนการสอบ
    if (sec % 10 === 0) saveDraft(); // เวลาที่ใช้ไป เผื่อเครื่องดับกะทันหัน
  }

  // แสดงข้อความที่มี [คำ] เป็นเส้นใต้ และ (n) ___ เป็นช่องว่างมีหมายเลข
  function richText(target, text, activeBlank) {
    var re = /\[([^\]]+)\]|\((\d+)\)\s*_{2,}/g, last = 0, m;
    text = String(text || '');
    while ((m = re.exec(text))) {
      if (m.index > last) target.appendChild(document.createTextNode(text.slice(last, m.index)));
      if (m[1] != null) target.appendChild(el('u', 'ul', m[1]));
      else target.appendChild(el('span', 'blank' + (String(activeBlank) === m[2] ? ' on' : ''), '(' + m[2] + ')'));
      last = re.lastIndex;
    }
    if (last < text.length) target.appendChild(document.createTextNode(text.slice(last)));
  }

  // บทอ่านที่มีตารางข้อมูล (บรรทัดติดกันที่คั่นช่องด้วย " | ") แสดงเป็นตารางจริง
  function passageText(target, text) {
    var buf = [], table = [];
    function flushText() { var s = buf.join('\n').replace(/^\n+|\n+$/g, ''); if (s) { var d = el('div'); richText(d, s); target.appendChild(d); } buf = []; }
    function flushTable() {
      if (table.length < 2) { buf = buf.concat(table); table = []; return; }
      flushText();
      var t = el('table', 'p-table'), body = el('tbody');
      table.forEach(function (line, i) {
        var tr = el('tr');
        line.split(' | ').forEach(function (c, k) { var cell = el(i && k ? 'td' : 'th', null, c.trim()); if (!(i && k)) cell.scope = i ? 'row' : 'col'; tr.appendChild(cell); });
        if (i) body.appendChild(tr); else { var h = el('thead'); h.appendChild(tr); t.appendChild(h); }
      });
      t.appendChild(body); target.appendChild(t); table = [];
    }
    if (String(text || '').indexOf(' | ') < 0) { richText(target, text); return; }
    String(text).split('\n').forEach(function (line) {
      if (line.split(' | ').length > 2) table.push(line); else { flushTable(); buf.push(line); }
    });
    flushTable(); flushText();
  }

  // จอแคบ: สลับระหว่างบทอ่าน (0) กับคำถาม (1)
  function passageTab(n) {
    var card = $('q-card');
    card.setAttribute('data-tab', n ? 'q' : 'p');
    each($('ptabs').children, function (b, k) { b.setAttribute('aria-pressed', String(k === n)); });
    each(card.querySelectorAll('canvas.pen'), fitPen);
  }

  // คืนค่า true เมื่อเปลี่ยนบทอ่าน
  function renderPassage(p, activeBlank) {
    var box = $('passage'), card = $('q-card'), isNew = shownPassage !== (p ? p.id : null);
    card.classList.toggle('has-p', !!p);
    document.body.classList.toggle('two', !!p); // จอกว้าง: บทอ่านกับคำถามเลื่อนแยกกัน (ดู .two ใน student.css)
    box.hidden = !p;
    shownPassage = p ? p.id : null;
    if (!p) return isNew;
    // สร้างบทความครั้งเดียวแล้วเก็บไว้ ไฮไลต์และลายปากกาจึงยังอยู่เมื่อกลับมาข้อเดิม
    var inner = passageNodes[p.id];
    if (!inner) {
      inner = passageNodes[p.id] = el('div', 'p-inner mark-zone');
      inner.lang = 'en';
      if (p.title) inner.appendChild(el('div', 'p-title', p.title));
      var t = el('div', 'p-text');
      passageText(t, p.text);
      inner.appendChild(t);
      inner.appendChild(makePen());
    }
    if (box.firstChild !== inner) { box.textContent = ''; box.appendChild(inner); }
    each(inner.querySelectorAll('.blank'), function (b) { b.classList.toggle('on', b.textContent === '(' + activeBlank + ')'); });
    fitPen(inner.querySelector('canvas.pen'));
    return isNew;
  }

  // จอนี้แสดงบทอ่านกับคำถามเป็นสองช่องที่เลื่อนแยกกันอยู่หรือไม่ (ขนาดจอกำหนดใน student.css ที่เดียว)
  function twoPane() { return document.body.classList.contains('two') && getComputedStyle($('passage')).overflowY === 'auto'; }
  // บทที่ยาวกว่าช่อง: กด Tab มาที่บทอ่านแล้วเลื่อนด้วยปุ่มขึ้นลงได้
  function paneFocus() {
    var box = $('passage');
    if (twoPane() && box.scrollHeight > box.clientHeight + 1) box.tabIndex = 0; else box.removeAttribute('tabindex');
  }

  /* ---------- ปากกา: canvas ซ้อนบนเนื้อหา เลื่อนไปพร้อมกับข้อความ ---------- */
  function makePen() {
    var c = el('canvas', 'pen');
    c.setAttribute('aria-hidden', 'true');
    c.addEventListener('pointerdown', function (e) {
      if (tool !== 'pen') return;
      e.preventDefault();
      // กำลังเขียนด้วยปากกา แล้วฝ่ามือแตะจอ: ไม่ถือเป็นนิ้วที่สอง
      if (stroke && stroke.type === 'pen' && e.pointerType === 'touch') return;
      if (e.isPrimary) fingers = {}; // นิ้วแรกเสมอ ล้างของเก่าเผื่อเครื่องไม่แจ้งตอนยกนิ้ว
      fingers[e.pointerId] = e.clientY;
      if (Object.keys(fingers).length > 1) { stroke = null; pan = { y: midY(), on: false }; return; }
      pan = null;
      fitPen(c);
      stroke = { c: c, id: e.pointerId, type: e.pointerType, at: Date.now(), pts: [penPos(c, e)], inked: false };
      if (e.pointerType !== 'touch') inkStroke();
      try { c.setPointerCapture(e.pointerId); } catch (err) { /* นิ้วยกไปแล้ว */ }
    });
    c.addEventListener('pointermove', function (e) {
      if (pan && e.pointerId in fingers) { fingers[e.pointerId] = e.clientY; panMove(c); return; }
      if (!stroke || stroke.c !== c || e.pointerId !== stroke.id) return;
      if (e.pointerType === 'mouse' && !e.buttons) { stroke = null; return; }
      var p = penPos(c, e), a = stroke.pts[0];
      stroke.pts.push(p);
      // นิ้ว: รอครู่เดียวก่อนลงหมึก ถ้ามีนิ้วที่สองตามมาแปลว่าจะเลื่อนหน้า จะได้ไม่มีรอยติด
      if (stroke.inked || (Date.now() - stroke.at > 60 && Math.abs(p[0] - a[0]) + Math.abs(p[1] - a[1]) > 3)) inkStroke();
    });
    c.addEventListener('pointerup', function (e) {
      if (stroke && stroke.c === c && e.pointerId === stroke.id) { if (!stroke.inked) inkStroke(); stroke = null; }
      delete fingers[e.pointerId];
      pan = null; // เหลือนิ้วเดียว: ต้องยกแล้วแตะใหม่จึงจะวาดต่อ
    });
    // เบราว์เซอร์รับช่วงไปเลื่อนหรือซูมหน้า
    c.addEventListener('pointercancel', function (e) {
      if (stroke && e.pointerId === stroke.id) stroke = null;
      delete fingers[e.pointerId]; pan = null;
    });
    return c;
  }
  // เส้นที่กำลังเขียน (ทีละเส้น นิ้วเดียว) / นิ้วที่แตะกระดานอยู่ / การเลื่อนด้วยสองนิ้ว
  var stroke = null, fingers = {}, pan = null;
  function penPos(c, e) { var r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
  // ลงหมึกจุดที่ค้างไว้ทั้งหมด แตะเฉยๆ ได้จุดหนึ่งจุด
  function inkStroke() {
    var g = stroke.c.getContext('2d'), p = stroke.pts, i;
    if (!stroke.inked) { g.beginPath(); g.arc(p[0][0], p[0][1], ink.penW / 2, 0, 7); g.fillStyle = penColor(); g.fill(); }
    if (p.length > 1) {
      g.strokeStyle = penColor(); g.lineWidth = ink.penW; g.lineCap = 'round'; g.lineJoin = 'round';
      g.beginPath(); g.moveTo(p[0][0], p[0][1]);
      for (i = 1; i < p.length; i++) g.lineTo(p[i][0], p[i][1]);
      g.stroke();
    }
    stroke.pts = [p[p.length - 1]]; stroke.inked = true; stroke.c.dataset.ink = '1';
  }
  function midY() { var k = Object.keys(fingers), s = 0; k.forEach(function (x) { s += fingers[x]; }); return s / k.length; }
  // ปกติเบราว์เซอร์เลื่อนด้วยสองนิ้วให้เอง (แล้วส่ง pointercancel มา) เครื่องที่ไม่เลื่อนให้ เลื่อนเองตรงนี้
  function panMove(c) {
    var y = midY(), d = pan.y - y;
    if (!pan.on && Math.abs(d) < 24) return;
    pan.on = true; pan.y = y;
    if (twoPane()) c.closest('.p-box, .q-box').scrollTop += d; else window.scrollBy(0, d);
  }
  function penColor() {
    return ink.pen === 'ink' ? getComputedStyle(document.documentElement).getPropertyValue('--ink').trim() || '#26303c' : ink.pen;
  }
  function saveInk() { try { localStorage.setItem('ui.ink', JSON.stringify(ink)); } catch (e) { /* ignore */ } }

  // เบราว์เซอร์ไม่ส่ง click บางครั้ง (เพิ่งตวัดเส้นเร็วๆ หรือมีนิ้ว/ฝ่ามือวางค้างบนจอ)
  // ถ้ายกนิ้วบนปุ่มแล้ว click ไม่มาใน 0.35 วินาที ให้ปุ่มทำงานเอง
  function sureTap(b, fn) {
    var wait = null;
    b.addEventListener('click', function (e) { clearTimeout(wait); fn(e); });
    b.addEventListener('pointerup', function (e) {
      if (e.pointerType === 'mouse' || !b.contains(document.elementFromPoint(e.clientX, e.clientY))) return;
      clearTimeout(wait); wait = setTimeout(function () { if (b.isConnected) fn(e); }, 350);
    });
  }

  // แถบเลือกสี/ขนาด แสดงเมื่อเปิดปากกาหรือไฮไลต์
  function renderOpts() {
    var box = $('t-opts');
    $('t-hl').querySelector('.sw').style.background = ink.hl;
    $('t-pen').querySelector('.sw').style.background = penColor();
    box.textContent = '';
    box.hidden = !tool;
    if (!tool) return;
    var isPen = tool === 'pen';
    var colors = isPen ? PEN_COLORS : HL_COLORS, sizes = isPen ? PEN_SIZES : HL_SIZES;
    var cKey = isPen ? 'pen' : 'hl', sKey = isPen ? 'penW' : 'hlH';
    box.appendChild(el('span', 'opt-label', 'สี'));
    colors.forEach(function (c) {
      var b = el('button', 'swatch' + (ink[cKey] === c[1] ? ' on' : ''));
      b.type = 'button'; b.title = c[0]; b.setAttribute('aria-label', 'สี' + c[0]);
      b.style.setProperty('--sw', c[1] === 'ink' ? 'var(--ink)' : c[1]);
      b.addEventListener('click', function () { ink[cKey] = c[1]; saveInk(); renderOpts(); });
      box.appendChild(b);
    });
    box.appendChild(el('span', 'opt-label', 'ขนาด'));
    sizes.forEach(function (z) {
      var b = el('button', 'size-btn' + (ink[sKey] === z[1] ? ' on' : ''));
      b.type = 'button'; b.title = z[0]; b.setAttribute('aria-label', 'ขนาด' + z[0]);
      var dot = el('i', isPen ? 'size-dot' : 'size-bar');
      if (isPen) { dot.style.width = dot.style.height = (z[1] * 2 + 2) + 'px'; dot.style.background = penColor(); }
      else { dot.style.height = z[1]; dot.style.background = ink.hl; }
      b.appendChild(dot);
      b.addEventListener('click', function () { ink[sKey] = z[1]; saveInk(); renderOpts(); });
      box.appendChild(b);
    });
    // ทางออกที่เห็นชัด อยู่บนจอเสมอเพราะแถบเครื่องมือเกาะขอบบน
    var stop = button('t-stop', null);
    sureTap(stop, function (e) { setTool(tool); if (e.type === 'click' && !e.detail) $('t-' + (isPen ? 'pen' : 'hl')).focus(); });
    stop.appendChild(icon('x')); stop.appendChild(el('span', null, isPen ? 'เลิกวาด' : 'เลิกไฮไลต์'));
    box.appendChild(stop);
  }
  // ปรับขนาด canvas ให้เท่าเนื้อหา โดยไม่ลบลายเส้นเดิม
  function fitPen(c) {
    if (!c || !c.parentNode) return;
    var dpr = window.devicePixelRatio || 1, w = c.parentNode.offsetWidth, h = c.parentNode.offsetHeight;
    if (!w || !h || (c._w === w && c._h === h)) return;
    var old = null;
    if (c.width && c.dataset.ink) { old = document.createElement('canvas'); old.width = c.width; old.height = c.height; old.getContext('2d').drawImage(c, 0, 0); }
    c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); c._w = w; c._h = h;
    c.style.width = w + 'px'; c.style.height = h + 'px';
    var g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (old) g.drawImage(old, 0, 0, old.width / dpr, old.height / dpr);
  }
  function clearPen(c) { if (c) { c.getContext('2d').clearRect(0, 0, c.width, c.height); delete c.dataset.ink; } }

  /* ---------- ไฮไลต์: ห่อข้อความที่เลือกด้วย <mark> ---------- */
  function zoneOf(node) {
    while (node && node !== document.body) {
      if (node.classList && node.classList.contains('mark-zone')) return node;
      node = node.parentNode;
    }
    return null;
  }
  function highlightSelection() {
    var sel = window.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) return false;
    var range = sel.getRangeAt(0), zone = zoneOf(range.commonAncestorContainer);
    if (!zone) return false;
    var walker = document.createTreeWalker(zone, NodeFilter.SHOW_TEXT, null), nodes = [], n;
    while ((n = walker.nextNode())) if (range.intersectsNode(n) && n.nodeValue.trim()) nodes.push(n);
    nodes.forEach(function (t) {
      if (t.parentNode.closest && t.parentNode.closest('mark.hl')) return;
      var start = t === range.startContainer ? range.startOffset : 0;
      var end = t === range.endContainer ? range.endOffset : t.nodeValue.length;
      if (end <= start) return;
      if (end < t.nodeValue.length) t.splitText(end);
      if (start > 0) t = t.splitText(start);
      var m = document.createElement('mark'); m.className = 'hl';
      m.style.setProperty('--hc', ink.hl); m.style.setProperty('--hh', ink.hlH);
      t.parentNode.insertBefore(m, t); m.appendChild(t);
    });
    sel.removeAllRanges();
    return nodes.length > 0;
  }
  function unmark(m) {
    var parent = m.parentNode;
    while (m.firstChild) parent.insertBefore(m.firstChild, m);
    parent.removeChild(m); parent.normalize();
  }

  function setTool(t) {
    var bar = $('toolbar'), card = $('q-card'), stuck = bar.classList.contains('stick') && window.pageYOffset > 0 && bar.getBoundingClientRect().top <= 0, y = card.getBoundingClientRect().top;
    tool = tool === t ? null : t;
    stroke = pan = null; fingers = {};
    ['hl', 'pen'].forEach(function (k) {
      var b = $('t-' + k), on = tool === k;
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', on);
    });
    $('q-card').setAttribute('data-tool', tool || '');
    bar.classList.toggle('stick', !!tool); // เปิดเครื่องมืออยู่: แถบเกาะขอบบน เลื่อนไปไหนก็กดเลิกได้
    renderOpts();
    if (stuck) window.scrollBy(0, card.getBoundingClientRect().top - y); // แถบเตี้ยลง เนื้อหาต้องอยู่ที่เดิม
    if (tool === 'pen') Array.prototype.forEach.call(document.querySelectorAll('#q-card canvas.pen'), fitPen);
    if (tool === 'hl') say('ลากคลุมข้อความเพื่อไฮไลต์ กดที่ไฮไลต์เพื่อลบ');
    if (tool === 'pen') say((window.matchMedia('(pointer: coarse)').matches ? 'วาดด้วยนิ้วเดียว เลื่อนหน้าด้วยสองนิ้ว ' : 'วาดบนบทความหรือโจทย์ได้เลย ') + 'เสร็จแล้วกด "เลิกวาด"');
  }

  function setupTools() {
    var bar = $('toolbar');
    renderOpts();
    // กันปุ่มแย่งโฟกัส จะได้ไม่ทำให้ข้อความที่ลากเลือกไว้หายก่อนไฮไลต์
    bar.addEventListener('mousedown', function (e) { if (e.target.closest('button')) e.preventDefault(); });
    $('t-hl').addEventListener('click', function () {
      if (highlightSelection()) { if (tool !== 'hl') setTool('hl'); return; }
      setTool('hl');
    });
    sureTap($('t-pen'), function () { setTool('pen'); });
    $('t-clear').addEventListener('click', function () {
      var card = $('q-card');
      Array.prototype.forEach.call(card.querySelectorAll('mark.hl'), unmark);
      Array.prototype.forEach.call(card.querySelectorAll('canvas.pen'), clearPen);
      say('ล้างไฮไลต์และลายปากกาของข้อ ' + (cur + 1) + ' แล้ว');
    });
    $('t-flag').addEventListener('click', function () { flags[cur] = !flags[cur]; refresh(); });
    var card = $('q-card');
    function afterSelect() { if (tool === 'hl') setTimeout(highlightSelection, 0); }
    card.addEventListener('mouseup', afterSelect);
    card.addEventListener('touchend', afterSelect);
    card.addEventListener('click', function (e) {
      var m = e.target.closest && e.target.closest('mark.hl');
      if (m && tool === 'hl' && window.getSelection().isCollapsed) unmark(m);
    });
    if (docBound) return; // ผูกกับ document ครั้งเดียวพอ
    docBound = true;
    window.addEventListener('resize', function () {
      Array.prototype.forEach.call(document.querySelectorAll('#q-card canvas.pen'), fitPen);
      paneFocus();
    });
    document.addEventListener('keydown', onKey);
    var selTimer = null;
    document.addEventListener('selectionchange', function () {
      // มือถือ: ลากเลือกด้วยนิ้วแล้วปล่อย จะไฮไลต์ให้หลังหยุดลากครู่หนึ่ง
      if (tool !== 'hl' || !('ontouchstart' in window)) return;
      clearTimeout(selTimer); selTimer = setTimeout(highlightSelection, 700);
    });
  }

  function onKey(e) {
    if ($('screen-exam').hidden || document.querySelector('dialog[open]') || e.ctrlKey || e.metaKey || e.altKey) return;
    var t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
    var q = flat[cur] && flat[cur].q, k = e.key;
    if (k === 'ArrowRight') { go(cur + 1); e.preventDefault(); return; }
    if (k === 'ArrowLeft') { go(cur - 1); e.preventDefault(); return; }
    if (k === 'f' || k === 'F') { flags[cur] = !flags[cur]; refresh(); return; }
    if (!q || q.type !== 'choice') return;
    var idx = '1234'.indexOf(k);
    if (idx < 0 && q.part !== 'paragraph-organization') idx = 'abcd'.indexOf(k.toLowerCase());
    if (idx >= 0 && idx < q.choices.length) { pick(idx); e.preventDefault(); }
  }

  function pick(ci, i) {
    if (i == null) i = cur;
    answers[i] = ci;
    if (i === cur) paintChoices();
    refresh();
  }
  function paintChoices() {
    each($('answer-area').querySelectorAll('.choice'), function (x, ci) {
      var on = answers[cur] === ci, out = !!(outs[cur] && outs[cur][ci]), cutBtn = x.querySelector('.cut'), label = choiceKey(flat[cur].q, ci);
      x.classList.toggle('sel', on); x.classList.toggle('out', out);
      x.querySelector('.pick').setAttribute('aria-pressed', on);
      cutBtn.textContent = ''; cutBtn.appendChild(icon(out ? 'undo' : 'x'));
      cutBtn.setAttribute('aria-pressed', out);
      cutBtn.title = out ? 'เอาตัวเลือกนี้กลับมา' : 'ตัดตัวเลือกนี้ออก';
      cutBtn.setAttribute('aria-label', cutBtn.title + ' (' + label + ')');
    });
  }

  function go(i) {
    if (i < 0 || i >= flat.length) return;
    cur = i;
    var item = flat[i], q = item.q, group = exam.parts[item.part];
    meet([q.id]);
    var blankNo = (/^\((\d+)\)$/.exec(String(q.q).trim()) || [])[1];
    var isNew = renderPassage(q.passage, blankNo);
    $('q-card').classList.toggle('is-w', q.type === 'writing');
    // บทใหม่ที่ยังไม่ได้ตอบ: จอแคบเปิดบทอ่านให้ก่อน
    if (isNew || !q.passage) passageTab(q.passage && answers[i] == null ? 0 : 1);

    var no = $('part-name');
    no.textContent = 'ข้อ ' + (i + 1);
    no.appendChild(el('span', null, exam.full ? group.name + ' ข้อที่ ' + (group.questions.indexOf(q) + 1) + ' จาก ' + group.questions.length : q.passage && group.name ? group.name + ' ข้อที่ ' + (group.questions.indexOf(q) + 1) + ' จาก ' + group.questions.length : 'จาก ' + flat.length));
    var qn = $('question');
    qn.textContent = '';
    var qt = qNodes[i];
    if (!qt) {
      qt = qNodes[i] = el('div', 'q-text mark-zone');
      var instr = /^(Which underlined part is incorrect\?)\s*/i.exec(q.q || '');
      if (blankNo) qt.textContent = ((q.choices || []).some(function (c) { c = String(c).trim(); return /[.?!]$/.test(c) || c.split(/\s+/).length > 4; }) ? 'เลือกข้อความ' : 'เลือกคำ') + 'ที่เหมาะสมสำหรับช่องที่ (' + blankNo + ')';
      else if (instr) {
        qt.appendChild(el('span', 'q-instr', 'ส่วนที่ขีดเส้นใต้ส่วนใดผิด'));
        richText(qt, q.q.slice(instr[0].length));
      } else richText(qt, q.q);
    }
    qn.appendChild(qt);
    var letterChoices = q.part === 'paragraph-organization';

    var area = $('answer-area');
    area.textContent = '';
    if (q.type === 'fill') {
      var inp = el('input', 'fill-input');
      inp.placeholder = 'พิมพ์คำตอบ';
      inp.setAttribute('aria-label', 'คำตอบข้อ ' + (i + 1));
      inp.autocomplete = 'off';
      inp.setAttribute('autocapitalize', 'off');
      inp.value = answers[i] || '';
      inp.addEventListener('input', function () { answers[i] = inp.value.trim() ? inp.value : null; refresh(); });
      inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') go(cur + 1); });
      area.appendChild(inp);
      setTimeout(function () { inp.focus(); }, 0);
    } else if (q.type === 'writing') {
      area.appendChild(writeBox(q, i));
    } else {
      q.choices.forEach(function (c, ci) {
        var row = el('div', 'choice'), b = button('pick', null, function () { pick(ci); });
        // เรียงย่อหน้า: ตัวเลือกเป็นตัวอักษรประโยคอยู่แล้ว จึงใช้เลข 1–4 แทน A–D กันสับสน
        b.appendChild(el('span', 'k', choiceKey(q, ci)));
        b.appendChild(el('span', 'c-text', letterChoices ? 'ประโยค ' + c : c));
        row.appendChild(b);
        // ตัดตัวเลือกที่มั่นใจว่าผิดออก (ขีดฆ่า) — ช่วยคิดแบบตัดช้อยส์
        row.appendChild(button('cut', null, function () { outs[i] = outs[i] || {}; outs[i][ci] = !outs[i][ci]; paintChoices(); saveDraft(); }));
        area.appendChild(row);
      });
      paintChoices();
    }
    var body = $('q-body'), oldPen = body.querySelector(':scope > canvas.pen');
    var pen = penNodes[i] || (penNodes[i] = makePen());
    if (oldPen !== pen) { if (oldPen) body.removeChild(oldPen); body.appendChild(pen); }
    pen._w = 0; fitPen(pen);
    var last = i === flat.length - 1, next = $('next');
    $('prev').disabled = i === 0;
    next.textContent = last ? SEND : 'ข้อถัดไป'; if (!last) next.appendChild(icon('right'));
    refresh(); followSheet();

    // สองช่องเลื่อนแยกกัน: คำถามเริ่มบนสุดทุกข้อ บทเดิมค้างตำแหน่งที่อ่านอยู่
    var two = twoPane(), box = $('passage');
    if (two) { document.querySelector('.q-box').scrollTop = 0; if (isNew) box.scrollTop = 0; }
    paneFocus();
    // จอกว้างบทเดิม: อยู่ตำแหน่งเดิมในบทอ่าน ที่เหลือกลับขึ้นบน
    if (isNew || !q.passage || $('open-sheet').offsetWidth) window.scrollTo(0, 0);
    var on = q.passage && $('passage').querySelector('.blank.on');
    if (on && on.offsetWidth) {
      var r = on.getBoundingClientRect(), f = box.getBoundingClientRect();
      if (two) { if (r.top < f.top + 10 || r.bottom > f.bottom - 10) box.scrollTop += (r.top + r.bottom - f.top - f.bottom) / 2; }
      else if (r.top < 10 || r.bottom > window.innerHeight - 100) on.scrollIntoView({ block: 'center' });
    }
  }

  // ข้อเขียน: ช่องพิมพ์ + จำนวนคำเทียบเป้า (เตือนอย่างเดียว ส่งได้เสมอ)
  function writeBox(q, i) {
    var box = el('div', 'w-area'), head = el('div', 'w-head'), lab = el('label', null, 'คำตอบของคุณ'), cnt = el('p', 'w-cnt'), hint = el('p', 'w-hint'), ta = el('textarea', 'w-text');
    ta.id = 'w-text'; lab.htmlFor = 'w-text'; cnt.id = 'w-cnt'; hint.id = 'w-hint';
    ta.lang = 'en'; ta.rows = 10; ta.maxLength = WRITE_MAX; ta.placeholder = 'พิมพ์คำตอบภาษาอังกฤษที่นี่';
    ta.setAttribute('aria-describedby', 'w-cnt w-hint');
    // ไม่ให้เครื่องแก้คำผิดหรือเดาคำให้ เพราะเป็นข้อสอบเขียน
    [['spellcheck', 'false'], ['autocorrect', 'off'], ['autocapitalize', 'off'], ['autocomplete', 'off'], ['data-gramm', 'false']].forEach(function (a) { ta.setAttribute(a[0], a[1]); });
    ta.value = answers[i] || '';
    function paint() {
      var n = wordCount(ta.value), left = WRITE_MAX - ta.value.length, goal = goalText(q), ok = goal && n >= q.minWords && n <= q.maxWords;
      cnt.textContent = ''; cnt.appendChild(el('b', null, n)); cnt.appendChild(document.createTextNode(' คำ' + (goal ? ' เป้าหมาย ' + goal : '')));
      hint.classList.toggle('ok', !!ok);
      hint.textContent = left <= 0 ? 'ครบ ' + WRITE_MAX + ' ตัวอักษรแล้ว พิมพ์เพิ่มไม่ได้' : left < 200 ? 'พิมพ์ได้อีก ' + left + ' ตัวอักษร'
        : !goal || !n ? 'กลับมาแก้ได้จนกว่าจะส่งคำตอบ' : ok ? 'จำนวนคำอยู่ในเป้าหมายแล้ว' : n < q.minWords ? 'เขียนอีกอย่างน้อย ' + (q.minWords - n) + ' คำ' : 'เกินเป้าหมาย ' + (n - q.maxWords) + ' คำ ยังส่งได้ แต่ลองตัดให้สั้นลง';
    }
    ta.addEventListener('input', function () {
      var had = answers[i] != null;
      answers[i] = ta.value.trim() ? ta.value : null;
      paint();
      if (had !== (answers[i] != null)) refresh(); else saveDraftSoon();
    });
    // แป้นพิมพ์มือถือเด้งขึ้น: ย่อช่องให้พอดีที่เหลือ แล้วเลื่อนให้เห็นทั้งช่องและจำนวนคำ
    var vv = window.visualViewport;
    function fit() {
      if (!ta.isConnected) { vv.removeEventListener('resize', fit); document.body.classList.remove('kb'); return; }
      var kb = document.activeElement === ta && window.innerHeight - vv.height > 120;
      ta.style.maxHeight = kb ? Math.max(96, vv.height - head.offsetHeight - 24) + 'px' : '';
      ta.style.minHeight = ta.style.maxHeight;
      document.body.classList.toggle('kb', kb); // เพิ่มที่ว่างท้ายหน้า ให้เลื่อนช่องพิมพ์ขึ้นพ้นแป้นพิมพ์ได้
      if (kb) window.scrollBy(0, box.getBoundingClientRect().top - vv.offsetTop - 8);
    }
    if (vv) { vv.addEventListener('resize', fit); ta.addEventListener('focus', fit); ta.addEventListener('blur', fit); }
    head.appendChild(lab); head.appendChild(cnt);
    box.appendChild(head); box.appendChild(ta); box.appendChild(hint);
    paint();
    return box;
  }

  // กระดาษคำตอบชุดยาวเลื่อนในตัวเอง: ให้เห็นแถวของข้อที่ทำอยู่เสมอ
  function followSheet() {
    var nav = $('qnav'), row = nav.children[cur];
    if (row && nav.scrollHeight <= nav.clientHeight + 1) nav = $('aside'); // จอเตี้ย: ทั้งแถบขวาเลื่อนแทน
    if (!row || nav.scrollHeight <= nav.clientHeight + 1) return;
    var a = nav.getBoundingClientRect(), b = row.getBoundingClientRect();
    if (b.top < a.top) nav.scrollTop -= a.top - b.top + 32; else if (b.bottom > a.bottom) nav.scrollTop += b.bottom - a.bottom + 32;
  }

  function refresh() {
    clearTimeout(draftTimer);
    var done = answers.filter(function (a) { return a != null; }).length;
    $('bar').style.transform = 'scaleX(' + (done / flat.length) + ')';
    var cnt = $('answered');
    cnt.textContent = 'ตอบแล้ว '; cnt.appendChild(el('b', null, done)); cnt.appendChild(document.createTextNode(' จาก ' + flat.length + ' ข้อ'));
    $('answered-m').textContent = done + '/' + flat.length;
    each($('qnav').children, function (r, i) {
      r.className = 'omr-r' + (i === cur ? ' c' : '') + (flags[i] ? ' f' : '');
      var n = r.firstChild;
      n.setAttribute('aria-label', 'ไปข้อ ' + (i + 1) + (answers[i] == null ? ' ยังไม่ตอบ' : ' ตอบแล้ว') + (flags[i] ? ' ปักธงไว้' : ''));
      if (i === cur) n.setAttribute('aria-current', 'true'); else n.removeAttribute('aria-current');
      if (flat[i].q.type === 'fill') r.lastChild.textContent = answers[i] || '';
      else if (flat[i].q.type === 'writing') {
        r.lastChild.textContent = answers[i] == null ? 'ยังไม่เขียน' : 'เขียนแล้ว';
        r.lastChild.classList.toggle('on', answers[i] != null);
      }
      else each(r.querySelectorAll('.o'), function (o, c) { o.setAttribute('aria-pressed', String(answers[i] === c)); });
    });
    var fb = $('t-flag');
    fb.setAttribute('aria-pressed', !!flags[cur]);
    fb.querySelector('.lbl').textContent = flags[cur] ? 'ปักธงแล้ว' : 'ปักธง';
    each($('tabs').children, function (b, pi) {
      var all = true;
      flat.forEach(function (f, i) { if (f.part === pi && answers[i] == null) all = false; });
      b.className = flat[cur].part === pi ? 'on' : '';
      if (all !== !!b.querySelector('.ic')) {
        if (all) b.appendChild(icon('check')); else b.removeChild(b.querySelector('.ic'));
      }
      b.setAttribute('aria-label', exam.parts[pi].name + (all ? ' ตอบครบแล้ว' : ''));
    });
    saveDraft();
  }

  function isCorrect(q, a) {
    if (q.type === 'writing') return null; // ครูตรวจเอง ไม่ถูกและไม่ผิด
    if (a == null) return false;
    if (q.type === 'fill') {
      var accepted = Array.isArray(q.answer) ? q.answer : [q.answer];
      return accepted.some(function (x) { return norm(x) === norm(a); });
    }
    return a === q.answer;
  }
  // ตัวอักษรของตัวเลือก (A–D หรือ 1–4 สำหรับเรียงประโยค) ใช้ในชีตให้สั้นอ่านง่าย
  function choiceKey(q, a) { return q.part === 'paragraph-organization' ? String(a + 1) : String.fromCharCode(65 + a); }
  function answerKey(q, a) {
    if (a == null) return '-';
    return q.type === 'fill' ? String(a).trim() : choiceKey(q, a);
  }
  function answerLabel(q, a, isKey) {
    if (a == null) return '(ไม่ได้ตอบ)';
    if (q.type === 'fill') return isKey ? (Array.isArray(a) ? a[0] : a) : String(a).trim();
    return choiceKey(q, a) + ') ' + q.choices[a];
  }
  // ถามก่อนส่งทุกครั้ง พร้อมบอกข้อที่ยังไม่ตอบและข้อที่ปักธง กดเลขเพื่อกลับไปข้อนั้น
  var SEND = 'ส่งคำตอบ';
  function submit() {
    if (exam.sent) return;
    var body = $('send-body'), blank = [], flagged = [];
    flat.forEach(function (_, i) { if (answers[i] == null) blank.push(i); if (flags[i]) flagged.push(i); });
    closeDlg($('dlg-sheet'));
    body.textContent = '';
    function nums(text, list) {
      if (!list.length) return;
      body.appendChild(el('p', null, text + ' ' + list.length + ' ข้อ'));
      var box = el('div', 'nums');
      list.forEach(function (i) {
        var b = button('', String(i + 1), function () { closeDlg($('dlg-send')); go(i); });
        b.setAttribute('aria-label', 'ไปข้อ ' + (i + 1)); box.appendChild(b);
      });
      body.appendChild(box);
    }
    nums('ยังไม่ได้ตอบ', blank); nums('ปักธงไว้', flagged);
    flat.forEach(function (f, i) {
      var n = wordCount(answers[i]), q = f.q;
      if (q.type === 'writing' && answers[i] != null && goalText(q) && (n < q.minWords || n > q.maxWords)) body.appendChild(el('p', null, 'ข้อ ' + (i + 1) + ' Writing เขียนไว้ ' + n + ' คำ เป้าหมาย ' + goalText(q)));
    });
    body.appendChild(el('p', null, blank.length || flagged.length ? 'ต้องการ' + SEND.replace('คำตอบ', '') + 'เลยไหม' : 'ตอบครบทุกข้อแล้ว ' + SEND.replace('คำตอบ', '') + 'แล้วจะแก้คำตอบไม่ได้'));
    openDlg($('dlg-send'));
  }

  function finish() {
    if (exam.sent) return; // กดซ้ำเร็วๆ ต้องไม่ส่งสองครั้ง
    exam.sent = true;
    closeDlg($('dlg-send'));
    clearInterval(timerId);
    window.removeEventListener('beforeunload', guardLeave);
    moveTools(false);
    var secs = elapsed();
    if (live) { try { live.done(); } catch (e) { /* ไม่กระทบการส่งคะแนน */ } }

    var groupScores = exam.parts.map(function (p) { return { name: p.name, score: 0, total: 0, wait: false }; });
    var detail = [], wrong = [], essays = [], score = 0, max = 0, oks = []; // max = คะแนนเต็มเฉพาะข้อที่เว็บตรวจได้
    flat.forEach(function (f, i) {
      var ok = oks[i] = isCorrect(f.q, answers[i]);
      var gs = groupScores[f.part];
      if (ok === null) {
        gs.wait = true;
        detail.push((i + 1) + ':' + (answers[i] == null ? '-' : 'เขียน') + ' #' + f.q.id + ' ✎');
        // " ; " เป็นตัวคั่นรายการในชีต ห้ามอยู่ในข้อความนักเรียน
        essays.push(('Writing (' + wordCount(answers[i]) + ' คำ) ' + (answers[i] == null ? '-' : answers[i].trim())).replace(/ (?:; )+/g, ', '));
        return;
      }
      max++; gs.total++; if (ok) { gs.score++; score++; }
      // "1:A #p6-voc-0001 ✓" รหัสข้อทำให้ห้องพักครูเปิดโจทย์ถูกข้อแม้เป็นชุดสุ่ม (อ่านที่ readAnswers ใน teacher.js)
      detail.push((i + 1) + ':' + answerKey(f.q, answers[i]) + ' #' + f.q.id + (ok ? ' ✓' : ' ✗'));
      if (!ok) wrong.push('ข้อ ' + (i + 1) + ' ตอบ ' + answerLabel(f.q, answers[i]) + ' → เฉลย ' + answerLabel(f.q, f.q.answer, true));
    });

    if (exam.full) wrong.unshift('คะแนนรายพาร์ต ' + groupScores.filter(function (g) { return g.total; }).map(function (g) { return g.name + ' ' + g.score + '/' + g.total; }).join(', '));
    wrong = wrong.concat(essays);
    var pct = max ? Math.round(100 * score / max) : 0;
    $('res-set').textContent = exam.level + ' ' + exam.partName;
    $('res-who').textContent = student.nick + ' ชั้น ' + student.grade;
    $('res-total').textContent = 'จาก' + (essays.length ? 'ปรนัย ' : ' ') + max + ' ข้อ';
    $('res-cheer').textContent = pct >= 80 ? 'เก่งมาก!' : pct >= 50 ? 'ดีแล้ว พยายามต่อนะ' : 'ไม่เป็นไร ลองทบทวนแล้วทำใหม่นะ';
    $('res-pct').textContent = pct + '%';
    $('res-time').textContent = fmtTime(secs) + (extraMin ? ' (ขอเพิ่ม ' + extraMin + ' นาที)' : '');
    groupScores.forEach(function (g) {
      var d = el('div'); d.appendChild(el('dt', null, g.name)); d.appendChild(el('dd', g.wait ? 'wait' : null, g.wait ? 'รอครูตรวจ' : g.score + '/' + g.total)); $('res-parts').appendChild(d);
    });
    renderReview(oks, max - score, essays.length);
    meet(flat.map(function (f) { return f.q.id; }));
    var items = flat.map(function (f, i) { return { id: f.q.id, topic: f.q.topic, part: f.q.part, ok: oks[i] }; });
    var prev = window.examProgress && window.examProgress.add(student, { level: exam.levelCode, slot: exam.slot, name: exam.level + ' ' + exam.partName, score: score, max: max, drill: !!src.drill }, items);
    var done = readMap(DONE_KEY), last = done[whoKey(student, exam.levelCode, exam.slot)];
    if (!prev && !src.drill && last && last.total > 0 && last.score >= 0) prev = { score: last.score, total: last.total }; // เคยทำก่อนมีบันทึกนี้
    if (prev && !src.drill && max) {
      var same = prev.total === max, a = same ? prev.score : Math.round(100 * prev.score / prev.total), b = same ? score : pct, unit = same ? ' ข้อ' : '%';
      $('res-prev').hidden = false;
      $('res-prev').textContent = 'ครั้งก่อน ' + a + unit + ' ครั้งนี้ ' + b + unit + (b > a ? ' ดีขึ้น ' + (b - a) + unit : b === a ? ' เท่าเดิม' : '');
    }
    renderLearn(items, score, max);
    calmTaps('screen-result'); // กดส่งซ้ำเร็วๆ ต้องไม่ไปโดนปุ่มในหน้าผล
    show('screen-result');
    celebrate(score, pct);
    if (src.drill) { status('', 'book', DRILL_NOTE + (window.rexBox ? window.rexBox.drill(student) : '')); dropDraft(); return; }

    // 1 การส่ง = 1 แถวใน Sheet (ชุดหนึ่งคือพาร์ตเดียว)
    lastPayload = {
      grade: student.grade, nick: student.nick,
      exam: exam.level + ' ' + exam.partName, timeUsed: fmtTime(secs) + (extraMin ? ' (ขอเพิ่ม +' + extraMin + ' นาที)' : ''),
      parts: [{ part: exam.partName, score: score, total: max, answers: detail.join(' | '), wrong: wrong.join(' ; ') || '-' }]
    };
    send();
    dropDraft(); // ส่งแล้ว (คะแนนอยู่ในคิวของ api.js) ไม่ต้องเก็บที่ทำค้าง
    done[whoKey(student, exam.levelCode, exam.slot)] = { at: Date.now(), score: score, total: max, v: 2, ps: prev ? prev.score : 0, pt: prev ? prev.total : 0 };
    writeMap(DONE_KEY, done, 300);
  }

  /* ---------- แอนิเมชันหน้าผลคะแนน ---------- */
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function celebrate(score, pct) {
    var out = $('res-score');
    if (reduceMotion) { out.textContent = score; }
    else {
      var t0 = null, dur = 1200;
      var step = function (t) {
        if (!t0) t0 = t;
        var k = Math.min(1, (t - t0) / dur);
        out.textContent = Math.round(score * (1 - Math.pow(1 - k, 4)));
        if (k < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }
    // พลุออกตอนตัวเลขคะแนนนับเกือบถึง
    if (pct >= 50 && !reduceMotion) setTimeout(function () { confetti(pct >= 80 ? 110 : 45); }, 600);
  }

  function confetti(n) {
    var cv = document.createElement('canvas');
    cv.id = 'confetti';
    document.body.appendChild(cv);
    var ctx = cv.getContext('2d'), dpr = window.devicePixelRatio || 1;
    var W = cv.width = innerWidth * dpr, H = cv.height = innerHeight * dpr;
    var css = getComputedStyle(document.documentElement);
    var colors = ['--accent', '--deep', '--tint-2', '--c2', '--c3'].map(function (v) {
      return css.getPropertyValue(v).trim();
    }).filter(Boolean);
    var ps = [];
    for (var i = 0; i < n; i++) {
      ps.push({
        x: W / 2 + (Math.random() - .5) * W * .3, y: H * .35,
        vx: (Math.random() - .5) * 18 * dpr, vy: (-Math.random() * 16 - 6) * dpr,
        w: (6 + Math.random() * 8) * dpr, h: (4 + Math.random() * 6) * dpr,
        r: Math.random() * 6, vr: (Math.random() - .5) * .4, c: colors[i % colors.length]
      });
    }
    var start = performance.now();
    (function frame(t) {
      ctx.clearRect(0, 0, W, H);
      ps.forEach(function (p) {
        p.vy += .45 * dpr; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r);
        ctx.fillStyle = p.c; ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      });
      if (t - start < 3200) requestAnimationFrame(frame); else cv.remove();
    })(start);
  }

  /* ---------- ควรเรียนต่อ: ทุกหัวข้อที่มีข้อผิด ผิดมากอยู่บน กดเปิดอ่านทีละหัวข้อ ---------- */
  function renderLearn(items, score, max) {
    var last = src.drill && readLearn(), old = {}, v;
    if (last) { // ฝึกเสร็จ: ปรับผลของข้อที่ฝึก ส่วนหัวข้ออื่นยังมาจากการสอบครั้งก่อน
      items.forEach(function (x) { old[x.id] = x; });
      last.items.forEach(function (x) { if (old[x.id]) { x.ok = old[x.id].ok; delete old[x.id]; } });
      v = { level: last.level, set: last.set, items: last.items.concat(items.filter(function (x) { return old[x.id]; }).map(function (x) { return { id: x.id, topic: x.topic, part: x.part, ok: x.ok, extra: true }; })) };
    } else v = { level: exam.levelCode, set: src.drill ? '' : exam.level + ' ' + exam.partName, items: items };
    writeLearn(v);
    getTopics().then(function (topics) {
      if (!topics || !window.examRecommend) return;
      var box = $('learn'), list = $('learn-list'), rec = window.examRecommend.recommend(items, topics), rest = [];
      if (last) rest = window.examRecommend.recommend(last.items.filter(function (x) { return !x.extra; }), topics).filter(function (g) { return g.id !== src.drill.id; });
      rest = rest.filter(function (g) { return !rec.some(function (r) { return r.id === g.id; }); });
      if (!rec.length && !rest.length) return;
      // พลาดหัวข้อละข้อเดียว รวมเป็นบรรทัดเดียว ไม่นับเป็นหัวข้อที่ต้องเรียน
      var weak = rec.concat(rest).filter(function (g) { return !g.strong; }).map(function (g) { return g.name; }), few = $('learn-few');
      rec = rec.filter(function (g) { return g.strong; }); rest = rest.filter(function (g) { return g.strong; });
      box.hidden = false; list.textContent = ''; few.textContent = '';
      few.hidden = !weak.length; $('learn-head').hidden = !rec.length && !rest.length;
      if (weak.length) { few.appendChild(document.createTextNode('พลาดหัวข้อละข้อเดียว: ')); few.appendChild(el('span', null, weak.join(', '))).lang = 'en'; }
      $('learn-note').textContent = (rec.length + rest.length) + ' หัวข้อ' + (rec.length + rest.length > 1 ? ' เรียงจากข้อที่ผิดมากไปน้อย' : '') + ' แบบฝึกไม่ส่งคะแนนให้ครู';
      rec.concat(rest).forEach(function (g, i) {
        var mine = i < rec.length, d = el('details', 'lt'), s = el('summary'), b = el('div', 'lt-b'), n = Math.min(DRILL_MAX, inGroup(g.id, topics).length);
        d.open = !i;
        s.appendChild(el('b', 'lt-n', g.name)).lang = 'en';
        s.appendChild(el('span', 'lt-th', g.th));
        s.appendChild(el('span', 'lt-w', 'ผิด ' + g.wrong + ' จาก ' + g.total + ' ข้อ' + (mine ? '' : ' ใน ' + last.set)));
        b.appendChild(el('p', null, g.tip));
        b.appendChild(el('p', 'lt-ex', g.example)).lang = 'en';
        if (mine && !src.drill) b.appendChild(el('p', 'lt-gain', 'ถ้าเก็บหัวข้อนี้ได้ครบ คะแนนครั้งนี้จะเป็น ' + (score + g.gain) + '/' + max + ' เพิ่ม ' + g.gain + ' คะแนน'));
        if (g.slides && /^https:\/\/www\.canva\.com\//.test(g.slides.url)) { // สไลด์สอนของหัวข้อนี้ เปิดแท็บใหม่ หน้าผลสอบจึงไม่หาย
          var a = el('a', 'btn ghost', 'ดูสไลด์ ' + g.slides.title); a.href = g.slides.url; a.target = '_blank'; a.rel = 'noopener noreferrer';
          a.setAttribute('aria-label', 'ดูสไลด์ ' + g.slides.title + ' เปิดแท็บใหม่'); b.appendChild(a);
        }
        if (n) b.appendChild(button('btn ghost', 'ฝึกหัวข้อนี้ ' + n + ' ข้อ', function () { goDrill(g.id); }));
        d.appendChild(s); d.appendChild(b); list.appendChild(d);
      });
    });
  }
  function goDrill(id) {
    try { localStorage.setItem(STUDENT_KEY, JSON.stringify(student)); sessionStorage.setItem(GO_KEY, exam.levelCode + '/topic:' + id); } catch (e) { /* ignore */ }
    var url = 'exam.html?bank=' + encodeURIComponent(exam.levelCode) + '&topic=' + encodeURIComponent(id);
    if (src.drill && src.drill.id === id) location.reload(); else location.href = url;
  }

  // กระดาษคำตอบที่ตรวจแล้ว + รายการเฉลย กรองดูเฉพาะข้อที่ต้องทบทวนได้
  function renderReview(oks, wrongCount, essayCount) {
    var flagged = flat.filter(function (_, i) { return flags[i]; }).length, sure = flat.every(function (_, i) { return !flags[i] || !oks[i]; });
    var view = wrongCount > 0 ? 'todo' : sure ? 'all' : 'flag', list = $('review'), filter = $('filter');
    [['ข้อที่ต้องทบทวน ' + wrongCount, 'todo'], ['ทุกข้อ ' + flat.length, 'all']].concat(flagged ? [['ปักธงไว้ ' + flagged, 'flag']] : [], essayCount ? [['Writing', 'essay']] : []).forEach(function (x) {
      filter.appendChild(button('', x[0], function () { view = x[1]; draw(); })).setAttribute('data-v', x[1]);
    });
    flat.forEach(function (f, i) {
      var q = f.q, essay = oks[i] === null, r = button('omr-r ' + (essay ? 'wait' : oks[i] ? 'ok' : 'no'), null, function () { if (!fits(i)) view = essay ? 'essay' : 'all'; draw(i); });
      r.setAttribute('aria-label', 'ดูเฉลยข้อ ' + (i + 1) + (essay ? ' รอครูตรวจ' : oks[i] ? ' ถูก' : ' ผิด'));
      r.appendChild(el('span', 'omr-n', i + 1));
      if (essay) { r.appendChild(el('span', 'omr-fill', 'รอครูตรวจ')); $('res-omr').appendChild(r); return; }
      if (q.type === 'fill') r.appendChild(el('span', 'omr-fill', answers[i] || ''));
      else q.choices.forEach(function (_, c) { r.appendChild(el('span', 'o' + (c === answers[i] ? ' mine' : '') + (c === q.answer && !oks[i] ? ' key' : ''), choiceKey(q, c))); });
      r.appendChild(icon(oks[i] ? 'check' : 'x'));
      $('res-omr').appendChild(r);
    });
    function fits(i) { return view === 'all' || view === 'flag' && !!flags[i] || view !== 'flag' && (view === 'essay' ? oks[i] === null : oks[i] === false); }
    function tag(ok, text) { var t = el('span', 'tag'); t.appendChild(icon(ok ? 'check' : 'x')); t.appendChild(document.createTextNode(text)); return t; }
    // เฉลยข้อเขียน: คำตอบของนักเรียน เกณฑ์ และคำตอบตัวอย่าง (ข้อความนักเรียนใส่ด้วย textContent เท่านั้น)
    function essayItem(f, i) {
      var q = f.q, a = answers[i], it = el('li', 'it'), h = el('h3', null, 'ข้อ ' + (i + 1)), v = el('span', 'verdict wait');
      it.id = 'it' + i; it.tabIndex = -1;
      v.appendChild(icon('pen')); v.appendChild(document.createTextNode(a == null ? 'ไม่ได้เขียน' : 'รอครูตรวจ')); h.appendChild(v);
      h.appendChild(el('span', 'from', exam.parts[f.part].name + ' ไม่รวมในคะแนนปรนัย'));
      it.appendChild(h);
      it.appendChild(el('div', 'rv-q rv-w', q.q));
      function block(title, text, cls) { it.appendChild(el('h4', null, title)); var d = it.appendChild(el('div', cls, text)); d.lang = 'en'; }
      block('คำตอบของคุณ' + (a == null ? '' : ' ' + wordCount(a) + ' คำ'), a == null ? '(ไม่ได้เขียน)' : a, 'essay mine');
      if (q.rubric.length) {
        it.appendChild(el('h4', null, 'เกณฑ์ให้คะแนน' + (q.points ? ' เต็ม ' + q.points + ' คะแนน' : '')));
        var ul = it.appendChild(el('ul', 'rubric')); q.rubric.forEach(function (x) { ul.appendChild(el('li', null, x)); });
      }
      if (q.sample) block('คำตอบตัวอย่าง ' + wordCount(q.sample) + ' คำ', q.sample, 'essay');
      if (q.explain) it.appendChild(why(q.explain));
      return it;
    }
    function why(text) { var w = el('div', 'why'); w.appendChild(el('b', null, 'คำอธิบาย')); w.appendChild(document.createTextNode(text)); return w; }
    function item(f, i) {
      if (oks[i] === null) return essayItem(f, i);
      var q = f.q, a = answers[i], it = el('li', 'it'), h = el('h3', null, 'ข้อ ' + (i + 1));
      it.id = 'it' + i; it.tabIndex = -1;
      var v = tag(oks[i], oks[i] ? 'ถูก' : a == null ? 'ไม่ได้ตอบ' : 'ผิด'); v.className = 'verdict ' + (oks[i] ? 'ok' : 'no');
      h.appendChild(v);
      if (flags[i]) { var fl = h.appendChild(el('span', 'verdict flagged')); fl.appendChild(icon('flag')); fl.appendChild(document.createTextNode(oks[i] ? 'ถูก แต่ไม่แน่ใจ' : 'ปักธงไว้')); }
      if (q.passage) h.appendChild(el('span', 'from', (exam.parts[f.part].name + ' ' + (q.passage.title || '')).trim()));
      else if (exam.full) h.appendChild(el('span', 'from', exam.parts[f.part].name));
      it.appendChild(h);
      var qt = el('div', 'rv-q');
      if (/^\(\d+\)$/.test(String(q.q).trim())) qt.textContent = 'ช่องที่ ' + q.q; else richText(qt, q.q);
      it.appendChild(qt);
      var ul = el('ul', 'rv-c');
      if (q.type === 'fill') {
        [[oks[i], 'คำตอบของคุณ', a == null ? '(ไม่ได้ตอบ)' : a], [true, 'เฉลย', Array.isArray(q.answer) ? q.answer[0] : q.answer]].forEach(function (x, n) {
          if (n && oks[i]) return;
          var li = el('li', x[0] ? 'is-key' : 'is-miss'); li.appendChild(el('span', 'c-text', x[2])); li.appendChild(tag(x[0], x[1])); ul.appendChild(li);
        });
      } else q.choices.forEach(function (c, ci) {
        var key = ci === q.answer, miss = ci === a && !key, li = el('li', key ? 'is-key' : miss ? 'is-miss' : '');
        li.appendChild(el('span', 'k', choiceKey(q, ci)));
        li.appendChild(el('span', 'c-text', q.part === 'paragraph-organization' ? 'ประโยค ' + c : c));
        if (key) li.appendChild(tag(true, ci === a ? 'คำตอบของคุณ ถูก' : 'เฉลย'));
        if (miss) li.appendChild(tag(false, 'คำตอบของคุณ ผิด'));
        ul.appendChild(li);
      });
      it.appendChild(ul);
      if (q.explain) it.appendChild(why(q.explain));
      return it;
    }
    function draw(focus) {
      each(filter.children, function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-v') === view)); });
      list.textContent = '';
      flat.forEach(function (f, i) { if (fits(i)) list.appendChild(item(f, i)); });
      if (!list.children.length) list.appendChild(el('li', 'none', 'ตอบถูกทุกข้อ ไม่มีข้อที่ต้องทบทวน'));
      var n = focus != null && $('it' + focus);
      if (n) { n.scrollIntoView({ block: 'start', behavior: reduceMotion ? 'auto' : 'smooth' }); n.focus({ preventScroll: true }); }
    }
    draw();
  }

  function status(cls, ic, text) {
    var st = $('save-status');
    st.className = 'status ' + cls; st.textContent = '';
    st.appendChild(ic ? icon(ic) : el('i', 'dot'));
    st.appendChild(el('span', null, text));
  }
  var kept = true, NOT_KEPT = 'ยังส่งคะแนนไม่ได้ และเครื่องนี้เก็บคะแนนไว้ไม่ได้ อย่าเพิ่งปิดหน้านี้ เช็กอินเทอร์เน็ตแล้วกดลองส่งอีกครั้ง';
  // กล่อง Rex (js/rexbox.js): บอก EXP ของชุดนี้ หลังส่งคะแนนสำเร็จเท่านั้น
  function countExp() { try { if (window.rexBox) window.rexBox.result(student, lastPayload.exam); } catch (e) { /* ไม่กระทบหน้าผล */ } }
  function send() {
    var retry = $('retry');
    retry.hidden = true;
    status('', null, 'กำลังส่งคะแนนให้ครู...');
    window.saveScore(lastPayload).then(function (r) {
      status('ok', 'check', r && r.demo ? 'โหมดทดลอง (ยังไม่ได้ตั้งค่า Google Sheet)' : 'ส่งคะแนนให้ครูแล้ว');
      countExp();
    }).catch(function (e) {
      kept = !e || e.kept !== false;
      status('bad', 'x', kept ? 'ส่งไม่สำเร็จ เก็บคะแนนไว้ในเครื่องแล้ว จะลองส่งใหม่อัตโนมัติเมื่อเปิดเว็บครั้งหน้า' : NOT_KEPT);
      if (!kept) window.addEventListener('beforeunload', guardLeave);
      retry.hidden = false;
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    var page = document.body.getAttribute('data-page');
    if (window.retryPendingScores) window.retryPendingScores();
    if (page === 'home') initHome();
    if (page === 'exam') {
      each(document.querySelectorAll('.redo'), function (b) {
        b.addEventListener('click', function () {
          // จำชื่อของคนที่เพิ่งทำ เผื่อแท็บอื่นในเครื่องเดียวกันเปลี่ยนชื่อไประหว่างนั้น
          try { localStorage.setItem(STUDENT_KEY, JSON.stringify(student)); sessionStorage.setItem(GO_KEY, exam.levelCode + '/' + exam.slot); } catch (e) { /* ignore */ }
          location.reload();
        });
      });
      $('retry').addEventListener('click', function () {
        var retry = $('retry');
        if (!window.retryPendingScores || retry.disabled) return;
        retry.disabled = true;
        status('', null, 'กำลังส่งคะแนนให้ครู...');
        window.retryPendingScores().then(function (left) {
          retry.disabled = false;
          if (!left) { status('ok', 'check', 'ส่งคะแนนให้ครูแล้ว'); countExp(); retry.hidden = true; window.removeEventListener('beforeunload', guardLeave); }
          else status('bad', 'x', !kept ? NOT_KEPT : 'ยังส่งไม่สำเร็จ คะแนนยังเก็บไว้ในเครื่อง ลองใหม่เมื่อมีอินเทอร์เน็ต');
        });
      });
      // เน็ตกลับมาแล้ว ส่งคะแนนที่ค้างให้เลย
      window.addEventListener('online', function () { if (!$('retry').hidden) $('retry').click(); });

      initExam();
    }
  });
})();
