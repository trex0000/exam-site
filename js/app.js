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
    'reading': { name: 'Reading Comprehension', th: 'การอ่าน', min: 1.5 },
    'question-response': { name: 'Question–Response', th: 'ถาม–ตอบ', min: 1 },
    'text-completion': { name: 'Text Completion', th: 'เติมข้อความในบทความ', min: 1.5 },
    'paragraph-organization': { name: 'Paragraph Organization', th: 'เรียงประโยคเป็นย่อหน้า', min: 1.5 }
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
  var DRAFT_KEY = 'exam.drafts', DONE_KEY = 'exam.done', DRAFT_DAYS = 14;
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
  function whoKey(s, level, part) { return [s.grade, s.nick, level, part].join('|'); }
  function getDraft(s, level, part) {
    var d = s && s.nick && s.grade && readMap(DRAFT_KEY)[whoKey(s, level, part)];
    return d && d.qs && typeof d.qs === 'object' && d.n > 0 && Date.now() - d.at < DRAFT_DAYS * 864e5 ? d : null;
  }
  function dropDraft() {
    var map = readMap(DRAFT_KEY); delete map[whoKey(student, exam.levelCode, exam.part)]; writeMap(DRAFT_KEY, map, 20);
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
    if (!api || !api.hasBackend) return Promise.resolve(bank);
    return api.getPublic().then(function (pub) { return applyEdits(bank, level, (pub && pub.edits) || {}); });
  }
  function applyEdits(bank, level, edits) {
    var seen = {}, qs = [];
    bank.questions.forEach(function (q) {
      seen[q.id] = true;
      var e = edits[q.id];
      if (e && e.hidden) return;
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
  function setMinutes(set) { return Math.round(set.questions.length * partInfo(set.part).min); }

  /* ---------------- ฟอร์มชื่อและชั้น (ใช้ทั้งหน้าแรกและหน้าข้อสอบ) ---------------- */
  function setupWho(idx) {
    var grade = $('grade'), nick = $('nick'), err = $('info-error'), picked = false, roster = [], mode = 'free', savedNick = '', told = '';
    grade.appendChild(new Option('เลือกระดับชั้น', ''));
    (idx.grades || []).forEach(function (g) { grade.appendChild(new Option(g, g)); });
    try {
      var saved = JSON.parse(localStorage.getItem(STUDENT_KEY) || 'null');
      if (saved) {
        savedNick = String(saved.nick || '');
        grade.value = saved.grade || '';
        picked = !!grade.value;
      }
    } catch (e) { /* ignore */ }

    /* ช่องชื่อมี 4 แบบ (mode)
       pick  = ครูใส่รายชื่อแล้ว ต้องเลือกจากรายการ (พิมพ์เพื่อค้นหาได้ทั้งไทยและอังกฤษ)
       free  = ยังไม่มีรายชื่อในแท็บ "รายชื่อ" หรือเป็นโหมดทดลอง พิมพ์เองได้
       wait  = เปิดเว็บครั้งแรกในเครื่องนี้ กำลังโหลดรายชื่อ
       fail  = โหลดรายชื่อไม่ได้ ต้องกดลองใหม่ */
    var box = nick.parentNode, list = el('ul', 'nick-list'), help = el('p', 'nick-help'), again = button('btn ghost nick-again', 'โหลดรายชื่ออีกครั้ง', retry);
    var open = false, at = -1, shown = [];
    list.id = 'nick-list'; list.hidden = true; list.setAttribute('role', 'listbox'); list.setAttribute('aria-label', 'รายชื่อนักเรียน');
    help.id = 'nick-help'; help.setAttribute('role', 'status'); help.hidden = again.hidden = true;
    box.classList.add('nick-box'); box.appendChild(list); box.appendChild(help); box.appendChild(again);
    nick.setAttribute('aria-describedby', 'nick-help');

    function low(s) { return String(s || '').trim().replace(/\s+/g, ' ').toLowerCase(); }
    function label(r) { return [r.nick, r.en, r.emoji].filter(Boolean).join(' '); }
    function mine() { return roster.filter(function (r) { return r.grade === grade.value; }); }
    // ข้อความในช่องตรงกับนักเรียนคนไหน (ชื่อเต็มที่เลือก ชื่อไทย หรือชื่ออังกฤษที่ไม่ซ้ำใครในชั้น)
    function match() {
      var t = low(nick.value), all = mine(), en;
      if (!t) return null;
      en = all.filter(function (r) { return low(r.en) === t; });
      return all.filter(function (r) { return low(label(r)) === t || low(r.nick) === t; })[0] || (en.length === 1 ? en[0] : null);
    }
    function close() { open = false; at = -1; list.hidden = true; nick.setAttribute('aria-expanded', 'false'); nick.removeAttribute('aria-activedescendant'); }
    function focusItem(i) {
      at = i;
      each(list.querySelectorAll('[role=option]'), function (o, k) {
        o.classList.toggle('on', k === i);
        if (k === i) { nick.setAttribute('aria-activedescendant', o.id); o.scrollIntoView({ block: 'nearest' }); }
      });
      if (i < 0) nick.removeAttribute('aria-activedescendant');
    }
    function choose(r) {
      nick.value = label(r); err.textContent = '';
      nick.dispatchEvent(new Event('input', { bubbles: true })); // ให้ป้ายทำแล้ว/ทำค้างที่หน้าแรกเปลี่ยนตาม
      close();
    }
    // all = แสดงทั้งชั้น (ตอนเปิดรายการโดยที่เลือกชื่อไว้แล้ว)
    function show(all) {
      if (mode !== 'pick') return;
      var t = all ? '' : low(nick.value), now = match(), was = open;
      shown = mine().filter(function (r) { return !t || low(label(r)).indexOf(t) >= 0; });
      list.textContent = '';
      shown.forEach(function (r, i) {
        var o = el('li', now === r ? 'now' : '');
        o.id = 'nick-o' + i; o.setAttribute('role', 'option'); o.setAttribute('aria-selected', String(now === r));
        o.appendChild(el('b', null, r.nick));
        if (r.en) o.appendChild(el('span', 'en', r.en)).lang = 'en';
        if (r.emoji) o.appendChild(el('span', 'emo', r.emoji)).setAttribute('aria-hidden', 'true');
        o.addEventListener('click', function () { choose(r); });
        list.appendChild(o);
      });
      if (!shown.length) {
        var none = el('li', 'none-found', !grade.value ? 'เลือกระดับชั้นก่อน แล้วรายชื่อจะขึ้นตรงนี้' : mine().length ? 'ไม่พบชื่อนี้ในชั้น ' + grade.value + ' ถ้าไม่มีชื่อตัวเอง ให้บอกครู' : 'ชั้น ' + grade.value + ' ยังไม่มีรายชื่อ ให้บอกครูเพิ่มชื่อก่อน');
        none.setAttribute('role', 'presentation'); list.appendChild(none);
      }
      open = true; list.hidden = false; nick.setAttribute('aria-expanded', 'true');
      focusItem(shown.length && t && !now ? 0 : shown.indexOf(now));
      if (!was) reveal();
    }
    // ช่องชื่ออยู่ล่างจอหรือแป้นพิมพ์บังอยู่: ย่อรายการให้พอดีแล้วเลื่อนหน้าขึ้นให้เห็นรายชื่อ
    function reveal() {
      if (!open) return;
      var vv = window.visualViewport, top = vv ? vv.offsetTop : 0, high = vv ? vv.height : window.innerHeight, head = nick.getBoundingClientRect().bottom - box.getBoundingClientRect().top;
      list.style.maxHeight = Math.max(150, Math.min(316, high - head - 24)) + 'px';
      var over = list.getBoundingClientRect().bottom + 8 - top - high, room = box.getBoundingClientRect().top - 8 - top;
      if (over > 0 && room > 0) window.scrollBy({ top: Math.min(over, room), behavior: reduceMotion ? 'auto' : 'smooth' });
    }
    if (window.visualViewport) window.visualViewport.addEventListener('resize', reveal);
    function setMode(m) {
      mode = m;
      var pick = m === 'pick';
      box.classList.toggle('picking', pick);
      nick.disabled = m === 'wait' || m === 'fail';
      nick.placeholder = pick ? 'พิมพ์ค้นหาหรือเลือกชื่อ' : m === 'free' ? 'เช่น ต้นข้าว' : '';
      if (pick) { nick.setAttribute('role', 'combobox'); nick.setAttribute('aria-autocomplete', 'list'); nick.setAttribute('aria-controls', 'nick-list'); nick.setAttribute('aria-expanded', String(open)); }
      else { ['role', 'aria-autocomplete', 'aria-controls', 'aria-expanded'].forEach(function (a) { nick.removeAttribute(a); }); close(); }
      help.textContent = m === 'wait' ? 'กำลังโหลดรายชื่อ' : m === 'fail' ? 'โหลดรายชื่อไม่ได้ เช็กอินเทอร์เน็ตแล้วลองใหม่' : '';
      help.hidden = !help.textContent; again.hidden = m !== 'fail';
    }
    // ใช้ข้อมูลล่าสุดกับช่องชื่อ ชื่อที่เลือกหรือจำไว้ยังอยู่ถ้ายังมีในรายการ
    function use(pub) {
      var before = mode === 'pick' ? match() : null, typed = mode === 'pick' || mode === 'free' ? nick.value : '', was = open;
      if (!pub || pub.failed) { setMode(pub ? 'fail' : 'wait'); return; }
      if (mode === 'wait' || mode === 'fail') calm();
      roster = (pub.roster || []).filter(function (r) { return r && r.nick && r.grade; });
      setMode(pub.strict ? 'pick' : 'free');
      nick.value = before ? before.nick : typed || savedNick;
      if (mode === 'pick') {
        var r = match();
        if (r) nick.value = label(r); else if (!was) nick.value = '';
        if (was) show(!!r);
      }
      nick.dispatchEvent(new Event('change', { bubbles: true }));
    }
    function load() {
      if (!(window.examApi && window.examApi.hasBackend)) { use({ roster: [] }); return; }
      use(window.examApi.peekPublic());
      return window.examApi.getPublic().then(use);
    }
    // ปุ่มลองใหม่หายไประหว่างโหลด: พาโฟกัสกลับมาที่ช่องชื่อ หรือที่ปุ่มถ้ายังโหลดไม่ได้
    function retry() {
      calm();
      load().then(function () { if (document.activeElement === document.body) (mode === 'fail' ? again : nick).focus(); });
    }
    nick.addEventListener('click', function () { if (open) return; show(!!match()); });
    nick.addEventListener('focus', function () { if (mode === 'pick' && match()) nick.select(); });
    nick.addEventListener('input', function () { mark(nick, false); calm(); show(); });
    nick.addEventListener('keydown', function (e) {
      if (mode !== 'pick' || e.isComposing) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (!open) { show(!!match()); if (at < 0 && shown.length) focusItem(0); return; }
        if (shown.length) focusItem((at + (e.key === 'ArrowDown' ? 1 : at < 0 ? 0 : -1) + shown.length) % shown.length);
      } else if (e.key === 'Enter' && open) {
        e.preventDefault(); if (shown[at] || shown.length === 1) choose(shown[at] || shown[0]);
      } else if (e.key === 'Escape' && open) { e.preventDefault(); close(); }
    });
    // กันช่องเสียโฟกัสก่อนที่การกดชื่อในรายการจะทำงาน
    list.addEventListener('mousedown', function (e) { e.preventDefault(); });
    nick.addEventListener('blur', function () { close(); if (mode === 'pick') { var r = match(); if (r) nick.value = label(r); } });
    // ลบข้อความเตือนของฟอร์มนี้เมื่อเริ่มแก้ (ไม่ลบข้อความเตือนเรื่องพาร์ต)
    function calm() { if (told && err.textContent === told) err.textContent = ''; told = ''; }
    function mark(node, bad) { if (bad) node.setAttribute('aria-invalid', 'true'); else node.removeAttribute('aria-invalid'); }
    grade.addEventListener('change', function () { picked = !!grade.value; mark(grade, false); calm(); regrade(); });
    // เปลี่ยนชั้นแล้วชื่อเดิมไม่อยู่ในชั้นใหม่: ล้างช่องให้เลือกใหม่
    function regrade() {
      if (mode !== 'pick') return;
      var r = match();
      nick.value = r ? label(r) : '';
    }
    function nickNow() { var r; return mode === 'free' ? nick.value.trim() : mode === 'pick' && (r = match()) ? r.nick : ''; }
    load();

    return {
      peek: function () { return { grade: grade.value, nick: nickNow() }; },
      // เดาชั้นจากชุดข้อสอบ แต่ไม่ทับค่าที่นักเรียนเลือกเองหรือที่จำไว้
      follow: function (label) { if (!picked) { grade.value = label || ''; if (grade.selectedIndex < 0) grade.value = ''; regrade(); } },
      read: function () {
        var s = { grade: grade.value, nick: nickNow() };
        mark(nick, !s.nick); mark(grade, !s.grade);
        err.textContent = !s.grade ? 'กรุณาเลือกระดับชั้น' : s.nick ? '' : mode === 'wait' ? 'รอโหลดรายชื่อสักครู่ แล้วกดเริ่มอีกครั้ง' : mode === 'fail' ? 'ยังโหลดรายชื่อไม่ได้ กดปุ่มโหลดรายชื่ออีกครั้ง'
          : mode === 'free' ? 'กรุณากรอกชื่อเล่น' : nick.value.trim() ? 'ชื่อนี้ไม่อยู่ในรายการ เลือกชื่อจากรายการ ถ้าไม่มีให้บอกครู' : 'กรุณาเลือกชื่อจากรายการ';
        told = err.textContent;
        if (told) { (s.grade ? mode === 'fail' ? again : nick : grade).focus(); return null; }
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
    var bankNow = null, partNow = null, turn = 0, who = null;
    if (window.examApi && window.examApi.hasBackend) {
      // แสดงประกาศที่จำไว้ก่อน หน้าจะได้ไม่ขยับตอนข้อมูลใหม่มาถึง
      try { announce((JSON.parse(localStorage.getItem('pub.cache') || 'null') || {}).announce); } catch (e) { /* ignore */ }
      window.examApi.getPublic().then(function (pub) { announce(pub && pub.announce); });
    }
    function total(s) {
      sum.textContent = '';
      if (!s) { sum.appendChild(el('span', null, 'ยังไม่ได้เลือกพาร์ต')); return; }
      sum.appendChild(el('b', null, bankNow.label + ' ' + partInfo(s.part).name));
      sum.appendChild(el('span', null, s.questions.length + ' ข้อ ประมาณ ' + setMinutes(s) + ' นาที'));
      var ex = uniq(s.questions.map(function (q) { return EXAMS[q.exam]; }));
      if (ex.length) sum.appendChild(el('span', null, 'แนว ' + ex.join(', ')));
    }
    // ป้ายใต้ชื่อพาร์ต: ทำค้างไว้ / ทำแล้วพร้อมคะแนนล่าสุด ของชื่อที่กรอกอยู่
    function paintMarks() {
      if (!who || !bankNow) return;
      var s = who.peek(), done = readMap(DONE_KEY);
      each(list.querySelectorAll('.row'), function (row) {
        var p = row.querySelector('input').value, tx = row.querySelector('.tx'), old = tx.querySelector('.did');
        var d = getDraft(s, bankNow.level, p), r = s.nick && s.grade && done[whoKey(s, bankNow.level, p)];
        if (old) tx.removeChild(old);
        if (!d && !(r && r.total > 0 && r.score >= 0)) return;
        var b = el('span', 'did' + (d ? ' wait' : ''));
        b.appendChild(icon(d ? 'pen' : 'check'));
        b.appendChild(el('span', null, d ? 'ทำค้างไว้ ตอบแล้ว ' + d.n + ' ข้อ' : 'ทำแล้ว ล่าสุดได้ ' + r.score + '/' + r.total));
        tx.appendChild(b);
      });
    }
    $('nick').addEventListener('input', paintMarks);
    $('nick').addEventListener('change', paintMarks);
    $('grade').addEventListener('change', paintMarks);
    window.addEventListener('pageshow', function (e) { if (e.persisted) paintMarks(); });
    function fail(e) { list.textContent = ''; list.appendChild(el('p', 'error', e.message)); }
    function pick(b) {
      var mine = ++turn; // กดเปลี่ยนชั้นเร็วๆ ใช้เฉพาะผลของครั้งล่าสุด
      bankNow = b; partNow = null; total(null);
      try { localStorage.setItem(LEVEL_KEY, b.level); } catch (e) { /* ignore */ }
      note.textContent = b.note || '';
      $('set-title').textContent = !b.group ? 'ฝึกตามชั้น ' + b.label : b.group.indexOf(b.label) >= 0 ? b.group : b.group + ' ' + b.label;
      who.follow(b.group ? '' : b.label); // สนามสอบไม่ใช่ชั้นเรียน: ล้างชั้นที่เดาไว้ ให้นักเรียนเลือกเอง (ค่าที่เลือกหรือจำไว้ไม่ถูกทับ)
      list.textContent = '';
      list.appendChild(loadingDots());
      getJSON(b.file).then(function (bank) { return withEdits(bank, b.level); }).then(function (bank) {
        if (mine !== turn) return;
        list.textContent = '';
        setsOf(bank).forEach(function (s) {
          var info = partInfo(s.part), row = el('label', 'row'), tx = el('span', 'tx');
          row.appendChild(radio('part', s.part, false, function () { partNow = s.part; err.textContent = ''; total(s); }));
          row.appendChild(el('span', 'bub'));
          tx.appendChild(el('span', 'nm', info.name)).lang = 'en';
          tx.appendChild(el('span', 'th', info.th));
          tx.appendChild(el('span', 'mt', s.questions.length + ' ข้อ ' + setMinutes(s) + ' นาที'));
          row.appendChild(tx);
          list.appendChild(row);
        });
        paintMarks();
      }).catch(function (e) { if (mine === turn) fail(e); });
    }
    getJSON('exams/index.json').then(function (idx) {
      var banks = idx.banks || [], saved = null, groups = {};
      who = setupWho(idx);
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
      try { sessionStorage.setItem(GO_KEY, bankNow.level + '/' + partNow); } catch (e2) { /* ignore */ }
      location.href = 'exam.html?bank=' + encodeURIComponent(bankNow.level) + '&part=' + encodeURIComponent(partNow);
    });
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
    var level = qs.get('bank'), part = qs.get('part');
    if (!/^[\w-]+$/.test(level || '') || !/^[\w-]+$/.test(part || '')) return fail('ไม่พบชุดข้อสอบนี้');
    getJSON('exams/index.json').then(function (idx) {
      var b = (idx.banks || []).filter(function (x) { return x.level === level; })[0];
      if (!b) throw new Error('no bank');
      return getJSON(b.file).then(function (bank) { return withEdits(bank, b.level); }).then(function (bank) {
        var set = setsOf(bank).filter(function (s) { return s.part === part; })[0];
        if (!set) throw new Error('no part');
        setupInfo(idx, buildExam(b, bank, set));
      });
    }).catch(function () { fail('ไม่พบชุดข้อสอบนี้'); });
  }

  // แปลงชุดฝึกเป็นข้อสอบ: พาร์ตที่มีบทความแบ่งแท็บตามบทความ ที่เหลือแบ่งแท็บละ 10 ข้อ
  function buildExam(b, bank, set) {
    var info = partInfo(set.part), passages = {}, groups = [], byPassage = {};
    bank.passages.forEach(function (p) { passages[p.id] = p; });
    set.questions.forEach(function (q, i) {
      var item = {
        id: q.id, type: q.type === 'fill' ? 'fill' : 'choice', q: q.question, choices: q.choices, answer: q.answer,
        explain: q.explanation_th, passage: q.passageId ? passages[q.passageId] || null : null, part: q.part
      };
      if (item.passage) {
        if (!byPassage[q.passageId]) {
          byPassage[q.passageId] = { name: 'บทที่ ' + (Object.keys(byPassage).length + 1), questions: [] };
          groups.push(byPassage[q.passageId]);
        }
        byPassage[q.passageId].questions.push(item);
      } else {
        var gi = Math.floor(i / GROUP_SIZE);
        if (!groups[gi]) groups[gi] = { name: 'ข้อ ' + (gi * GROUP_SIZE + 1) + '–' + Math.min((gi + 1) * GROUP_SIZE, set.questions.length), questions: [] };
        groups[gi].questions.push(item);
      }
    });
    return {
      title: b.label + ' · ' + info.name, partName: info.name, level: b.label, levelCode: b.level, part: set.part, topic: info.th, group: b.group || '',
      exams: uniq(set.questions.map(function (q) { return EXAMS[q.exam]; })),
      timeLimitMin: setMinutes(set), parts: groups.filter(Boolean), count: set.questions.length
    };
  }

  function setupInfo(idx, ex) {
    exam = ex;
    document.title = ex.title + ' · ห้องเรียนเด็กRex';
    $('info-level').textContent = ex.level;
    $('info-title').textContent = ex.partName;
    $('info-topic').textContent = ex.topic;
    [['จำนวน', ex.count + ' ข้อ'], ['เวลา', 'ประมาณ ' + ex.timeLimitMin + ' นาที'], ['แนวข้อสอบ', ex.exams.join(', ')]].forEach(function (x) {
      if (!x[1]) return;
      var d = el('div'); d.appendChild(el('dt', null, x[0])); d.appendChild(el('dd', null, x[1])); $('info-facts').appendChild(d);
    });
    var who = setupWho(idx);
    if (!ex.group) who.follow(ex.level); // เดาจากระดับของชุดข้อสอบ (สนามสอบไม่ใช่ชั้นเรียน ให้นักเรียนเลือกเอง)

    var go = null;
    try { go = sessionStorage.getItem(GO_KEY); sessionStorage.removeItem(GO_KEY); } catch (e) { /* ignore */ }
    if (go === ex.levelCode + '/' + ex.part && (student = who.read())) { begin(); return; }

    $('info-form').addEventListener('submit', function (e) {
      e.preventDefault();
      if (exam.started || !(student = who.read())) return;
      begin();
    });
    show('screen-info');
    // รีเฟรชหรือเปิดลิงก์เดิมซ้ำ: ถามเลยว่าจะทำต่อไหม ไม่ต้องกดเริ่มก่อน
    var s = who.peek();
    if (getDraft(s, ex.levelCode, ex.part)) { student = s; begin(); }
  }

  // เริ่มทำข้อสอบ ถ้ามีที่ทำค้างไว้ให้เลือกก่อนว่าจะทำต่อหรือเริ่มใหม่
  function begin() {
    var d = getDraft(student, exam.levelCode, exam.part), dlg = $('dlg-resume');
    if (!d) { startExam(); return; }
    show('screen-info');
    $('resume-body').textContent = '';
    $('resume-body').appendChild(el('p', null, student.nick + ' ทำชุดนี้ค้างไว้ ตอบแล้ว ' + d.n + ' จาก ' + exam.count + ' ข้อ ใช้เวลาไป ' + fmtTime(posInt(d.secs))));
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
    var map = readMap(DRAFT_KEY), k = whoKey(student, exam.levelCode, exam.part);
    if (any && n) map[k] = { at: Date.now(), n: n, secs: elapsed(), extra: extraMin, cur: flat[cur] ? flat[cur].q.id : '', qs: qs };
    else delete map[k];
    writeMap(DRAFT_KEY, map, 20);
  }
  // คืนค่าลำดับข้อที่ค้างไว้
  function restoreDraft(d) {
    var at = 0;
    flat.forEach(function (f, i) {
      var x = d.qs[f.q.id];
      if (f.q.id === d.cur) at = i;
      if (!x || x.s !== sig(f.q)) return;
      var okA = f.q.type === 'fill' ? typeof x.a === 'string' : posInt(x.a) === x.a && x.a < f.q.choices.length;
      answers[i] = okA ? x.a : null;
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
    exam.started = true;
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
    $('ex-end-name').textContent = exam.partName;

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

    window.addEventListener('pagehide', saveDraft);
    document.addEventListener('visibilitychange', function () { if (document.hidden) saveDraft(); });

    startAt = Date.now() - (draft ? posInt(draft.secs) * 1000 : 0);
    tick();
    timerId = setInterval(tick, 1000);
    // กดปุ่มเริ่ม/ทำต่อซ้ำเร็วๆ: การกดที่เกินมาต้องไม่ไปโดนตัวเลือกที่โผล่มาใต้นิ้ว
    var opened = Date.now();
    $('screen-exam').addEventListener('click', function (e) { if (e.detail && Date.now() - opened < 500) { e.preventDefault(); e.stopPropagation(); } }, true);
    show('screen-exam');
    go(first);
  }

  // ปุ่มขนาดตัวอักษรและโหมดมืด: ตอนทำข้อสอบย้ายลงแถบเครื่องมือ หัวเว็บจะได้มีที่ให้เวลา
  function moveTools(toBar) {
    var box = document.querySelector('.head-tools'); if (!box) return;
    var link = box.querySelector('.room-link'); if (link) link.hidden = toBar;
    if (toBar) $('toolbar').insertBefore(box, $('t-opts')); else document.querySelector('header.site').appendChild(box);
  }

  function guardLeave(e) { e.preventDefault(); e.returnValue = ''; }

  function elapsed() { return Math.floor((Date.now() - startAt) / 1000); }
  function tick() {
    var sec = elapsed(), max = exam.timeLimitMin, late = !!max && sec > max * 60;
    $('timer').textContent = fmtTime(sec);
    $('timer-max').textContent = max ? (late ? ' เกิน ' : ' / ') + fmtTime(max * 60) : '';
    $('timer-box').classList.toggle('late', late);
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

  /* ---------- ปากกา: canvas ซ้อนบนเนื้อหา เลื่อนไปพร้อมกับข้อความ ---------- */
  function makePen() {
    var c = el('canvas', 'pen'), drawing = false, lastX = 0, lastY = 0;
    c.setAttribute('aria-hidden', 'true');
    function pos(e) { var r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
    c.addEventListener('pointerdown', function (e) {
      if (tool !== 'pen') return;
      e.preventDefault();
      fitPen(c);
      drawing = true; c.setPointerCapture(e.pointerId);
      var p = pos(e); lastX = p[0]; lastY = p[1];
      var g = c.getContext('2d'); g.beginPath(); g.arc(lastX, lastY, ink.penW / 2, 0, 7); g.fillStyle = penColor(); g.fill();
    });
    c.addEventListener('pointermove', function (e) {
      if (!drawing) return;
      var p = pos(e), g = c.getContext('2d');
      g.strokeStyle = penColor(); g.lineWidth = ink.penW; g.lineCap = 'round'; g.lineJoin = 'round';
      g.beginPath(); g.moveTo(lastX, lastY); g.lineTo(p[0], p[1]); g.stroke();
      lastX = p[0]; lastY = p[1]; c.dataset.ink = '1';
    });
    function end() { drawing = false; }
    c.addEventListener('pointerup', end); c.addEventListener('pointercancel', end);
    return c;
  }
  function penColor() {
    return ink.pen === 'ink' ? getComputedStyle(document.documentElement).getPropertyValue('--ink').trim() || '#26303c' : ink.pen;
  }
  function saveInk() { try { localStorage.setItem('ui.ink', JSON.stringify(ink)); } catch (e) { /* ignore */ } }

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
    tool = tool === t ? null : t;
    ['hl', 'pen'].forEach(function (k) {
      var b = $('t-' + k), on = tool === k;
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', on);
    });
    $('q-card').setAttribute('data-tool', tool || '');
    renderOpts();
    if (tool === 'pen') Array.prototype.forEach.call(document.querySelectorAll('#q-card canvas.pen'), fitPen);
    if (tool === 'hl') say('ลากคลุมข้อความเพื่อไฮไลต์ กดที่ไฮไลต์เพื่อลบ');
    if (tool === 'pen') say('วาดบนบทความหรือโจทย์ได้เลย กดปากกาอีกครั้งเพื่อเลิกวาด');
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
    $('t-pen').addEventListener('click', function () { setTool('pen'); });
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
    if (!q || q.type === 'fill') return;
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
    var blankNo = (/^\((\d+)\)$/.exec(String(q.q).trim()) || [])[1];
    var isNew = renderPassage(q.passage, blankNo);
    // บทใหม่ที่ยังไม่ได้ตอบ: จอแคบเปิดบทอ่านให้ก่อน
    if (isNew || !q.passage) passageTab(q.passage && answers[i] == null ? 0 : 1);

    var no = $('part-name');
    no.textContent = 'ข้อ ' + (i + 1);
    no.appendChild(el('span', null, q.passage ? group.name + ' ข้อที่ ' + (group.questions.indexOf(q) + 1) + ' จาก ' + group.questions.length : 'จาก ' + flat.length));
    var qn = $('question');
    qn.textContent = '';
    var qt = qNodes[i];
    if (!qt) {
      qt = qNodes[i] = el('div', 'q-text mark-zone');
      var instr = /^(Which underlined part is incorrect\?)\s*/i.exec(q.q || '');
      if (blankNo) qt.textContent = 'เลือกคำที่เหมาะสมสำหรับช่องที่ (' + blankNo + ')';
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
    next.textContent = last ? 'ส่งคำตอบ' : 'ข้อถัดไป'; if (!last) next.appendChild(icon('right'));
    $('ex-end-no').textContent = i + 1;
    refresh();

    // จอกว้างบทเดิม: อยู่ตำแหน่งเดิมในบทอ่าน ที่เหลือกลับขึ้นบน
    if (isNew || !q.passage || $('open-sheet').offsetWidth) window.scrollTo(0, 0);
    var on = q.passage && $('passage').querySelector('.blank.on');
    if (on && on.offsetWidth) {
      var r = on.getBoundingClientRect();
      if (r.top < 10 || r.bottom > window.innerHeight - 100) on.scrollIntoView({ block: 'center' });
    }
  }

  function refresh() {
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
    body.appendChild(el('p', null, blank.length || flagged.length ? 'ต้องการส่งเลยไหม' : 'ตอบครบทุกข้อแล้ว ส่งแล้วจะแก้คำตอบไม่ได้'));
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

    var groupScores = exam.parts.map(function (p) { return { name: p.name, score: 0, total: 0 }; });
    var detail = [], wrong = [], score = 0, oks = [];
    flat.forEach(function (f, i) {
      var ok = oks[i] = isCorrect(f.q, answers[i]);
      var gs = groupScores[f.part];
      gs.total++; if (ok) { gs.score++; score++; }
      detail.push((i + 1) + ':' + answerKey(f.q, answers[i]) + (ok ? ' ✓' : ' ✗'));
      if (!ok) wrong.push('ข้อ ' + (i + 1) + ' ตอบ ' + answerLabel(f.q, answers[i]) + ' → เฉลย ' + answerLabel(f.q, f.q.answer, true));
    });

    var pct = Math.round(100 * score / flat.length);
    $('res-set').textContent = exam.level + ' ' + exam.partName;
    $('res-who').textContent = student.nick + ' ชั้น ' + student.grade;
    $('res-total').textContent = 'จาก ' + flat.length + ' ข้อ';
    $('res-cheer').textContent = pct >= 80 ? 'เก่งมาก!' : pct >= 50 ? 'ดีแล้ว พยายามต่อนะ' : 'ไม่เป็นไร ลองทบทวนแล้วทำใหม่นะ';
    $('res-pct').textContent = pct + '%';
    $('res-time').textContent = fmtTime(secs) + (extraMin ? ' (ขอเพิ่ม ' + extraMin + ' นาที)' : '');
    groupScores.forEach(function (g) {
      var d = el('div'); d.appendChild(el('dt', null, g.name)); d.appendChild(el('dd', null, g.score + '/' + g.total)); $('res-parts').appendChild(d);
    });
    renderReview(oks, flat.length - score);
    show('screen-result');
    celebrate(score, pct);

    // 1 การส่ง = 1 แถวใน Sheet (ชุดหนึ่งคือพาร์ตเดียว)
    lastPayload = {
      grade: student.grade, nick: student.nick,
      exam: exam.level + ' ' + exam.partName, timeUsed: fmtTime(secs) + (extraMin ? ' (ขอเพิ่ม +' + extraMin + ' นาที)' : ''),
      parts: [{ part: exam.partName, score: score, total: flat.length, answers: detail.join(' | '), wrong: wrong.join(' ; ') || '-' }]
    };
    send();
    dropDraft(); // ส่งแล้ว (คะแนนอยู่ในคิวของ api.js) ไม่ต้องเก็บที่ทำค้าง
    var done = readMap(DONE_KEY);
    done[whoKey(student, exam.levelCode, exam.part)] = { at: Date.now(), score: score, total: flat.length };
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

  // กระดาษคำตอบที่ตรวจแล้ว + รายการเฉลย กรองดูเฉพาะข้อที่ต้องทบทวนได้
  function renderReview(oks, wrongCount) {
    var only = wrongCount > 0, list = $('review'), filter = $('filter');
    [['ข้อที่ต้องทบทวน ' + wrongCount, true], ['ทุกข้อ ' + flat.length, false]].forEach(function (x) {
      filter.appendChild(button('', x[0], function () { only = x[1]; draw(); }));
    });
    flat.forEach(function (f, i) {
      var q = f.q, r = button('omr-r ' + (oks[i] ? 'ok' : 'no'), null, function () { if (oks[i]) only = false; draw(i); });
      r.setAttribute('aria-label', 'ดูเฉลยข้อ ' + (i + 1) + (oks[i] ? ' ถูก' : ' ผิด'));
      r.appendChild(el('span', 'omr-n', i + 1));
      if (q.type === 'fill') r.appendChild(el('span', 'omr-fill', answers[i] || ''));
      else q.choices.forEach(function (_, c) { r.appendChild(el('span', 'o' + (c === answers[i] ? ' mine' : '') + (c === q.answer && !oks[i] ? ' key' : ''), choiceKey(q, c))); });
      r.appendChild(icon(oks[i] ? 'check' : 'x'));
      $('res-omr').appendChild(r);
    });
    function tag(ok, text) { var t = el('span', 'tag'); t.appendChild(icon(ok ? 'check' : 'x')); t.appendChild(document.createTextNode(text)); return t; }
    function item(f, i) {
      var q = f.q, a = answers[i], it = el('li', 'it'), h = el('h3', null, 'ข้อ ' + (i + 1));
      it.id = 'it' + i; it.tabIndex = -1;
      var v = tag(oks[i], oks[i] ? 'ถูก' : a == null ? 'ไม่ได้ตอบ' : 'ผิด'); v.className = 'verdict ' + (oks[i] ? 'ok' : 'no');
      h.appendChild(v);
      if (q.passage) h.appendChild(el('span', 'from', exam.parts[f.part].name + (q.passage.title ? ' ' + q.passage.title : '')));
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
      if (q.explain) { var w = el('div', 'why'); w.appendChild(el('b', null, 'คำอธิบาย')); w.appendChild(document.createTextNode(q.explain)); it.appendChild(w); }
      return it;
    }
    function draw(focus) {
      each(filter.children, function (b, n) { b.setAttribute('aria-pressed', String((n === 0) === only)); });
      list.textContent = '';
      flat.forEach(function (f, i) { if (!only || !oks[i]) list.appendChild(item(f, i)); });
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
  function send() {
    var retry = $('retry');
    retry.hidden = true;
    status('', null, 'กำลังส่งคะแนนให้ครู...');
    window.saveScore(lastPayload).then(function (r) {
      status('ok', 'check', r && r.demo ? 'โหมดทดลอง (ยังไม่ได้ตั้งค่า Google Sheet)' : 'ส่งคะแนนให้ครูแล้ว');
    }).catch(function () {
      status('bad', 'x', 'ส่งไม่สำเร็จ เก็บคะแนนไว้ในเครื่องแล้ว จะลองส่งใหม่อัตโนมัติเมื่อเปิดเว็บครั้งหน้า');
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
          try { localStorage.setItem(STUDENT_KEY, JSON.stringify(student)); sessionStorage.setItem(GO_KEY, exam.levelCode + '/' + exam.part); } catch (e) { /* ignore */ }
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
          if (!left) { status('ok', 'check', 'ส่งคะแนนให้ครูแล้ว'); retry.hidden = true; }
          else status('bad', 'x', 'ยังส่งไม่สำเร็จ คะแนนยังเก็บไว้ในเครื่อง ลองใหม่เมื่อมีอินเทอร์เน็ต');
        });
      });

      initExam();
    }
  });
})();
