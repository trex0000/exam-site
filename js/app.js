/* app.js — โหลดคลังโจทย์ (data/*.json), แสดงข้อสอบ, จับเวลา, ตรวจคำตอบ
   (โค้ดส่งคะแนนอยู่ใน api.js เท่านั้น) */
(function () {
  'use strict';

  var STUDENT_KEY = 'exam.student';
  var LEVEL_KEY = 'exam.lastLevel';
  // ดีเลย์การ์ดหน้าแรก: ห่างกันน้อยลงเรื่อยๆ และจบภายใน ~300ms
  var CARD_DELAYS = [60, 110, 150, 180, 200, 215, 225, 230];

  // ชื่อพาร์ตที่แสดงในเว็บ + ไอคอน + นาทีต่อข้อ
  var PARTS = {
    'vocabulary': { name: 'Vocabulary', th: 'คำศัพท์', icon: '🔤', min: 1 },
    'grammar': { name: 'Grammar', th: 'ไวยากรณ์', icon: '🧩', min: 1 },
    'conversation': { name: 'Conversation', th: 'บทสนทนา', icon: '💬', min: 1 },
    'cloze': { name: 'Cloze Test', th: 'เติมคำในบทความ', icon: '📝', min: 1.5 },
    'error': { name: 'Error Identification', th: 'หาจุดผิด', icon: '🔍', min: 1 },
    'reading': { name: 'Reading Comprehension', th: 'การอ่าน', icon: '📖', min: 1.5 },
    'question-response': { name: 'Question–Response', th: 'ถาม–ตอบ', icon: '🗨️', min: 1 },
    'text-completion': { name: 'Text Completion', th: 'เติมข้อความในบทความ', icon: '🧾', min: 1.5 },
    'paragraph-organization': { name: 'Paragraph Organization', th: 'เรียงประโยคเป็นย่อหน้า', icon: '🧱', min: 1.5 }
  };
  var EXAMS = { 'entrance-m1': 'สอบเข้า ม.1', 'tgat1': 'TGAT1', 'a-level-eng': 'A-Level', 'practice': 'ฝึกเสริม' };
  var GROUP_SIZE = 10; // พาร์ตที่ไม่มีบทความ แบ่งแท็บละ 10 ข้อ

  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function show(id) {
    ['loading', 'screen-info', 'screen-exam', 'screen-result', 'screen-error'].forEach(function (s) {
      var n = $(s); if (n) n.hidden = (s !== id);
    });
    window.scrollTo(0, 0);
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
  function partInfo(p) { return PARTS[p] || { name: p, th: '', icon: '⭐', min: 1 }; }
  function uniq(arr) { return arr.filter(function (x, i) { return x && arr.indexOf(x) === i; }); }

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

  /* ---------------- หน้าแรก ---------------- */
  function initHome() {
    var tabs = $('level-tabs'), list = $('exam-list'), note = $('level-note');
    if (window.examApi && window.examApi.hasBackend) window.examApi.getPublic().then(function (pub) {
      if (!pub || !pub.announce) return;
      var bar = el('div', 'announce card rise-sm');
      bar.appendChild(el('b', null, '📣 ประกาศจากครู'));
      bar.appendChild(el('span', null, pub.announce));
      var hero = $('quote'); if (hero) hero.parentNode.insertBefore(bar, hero.nextSibling);
    });
    getJSON('exams/index.json').then(function (idx) {
      var banks = idx.banks || [];
      var saved = localStorage.getItem(LEVEL_KEY);
      var start = banks.filter(function (b) { return b.level === saved; })[0] || banks[0];
      tabs.textContent = '';
      banks.forEach(function (b) {
        var t = el('button', null, b.label);
        t.type = 'button';
        t.setAttribute('role', 'tab');
        t.addEventListener('click', function () { pick(b); });
        b.tab = t;
        tabs.appendChild(t);
      });
      function pick(b) {
        banks.forEach(function (x) { x.tab.classList.toggle('on', x === b); x.tab.setAttribute('aria-selected', x === b); });
        try { localStorage.setItem(LEVEL_KEY, b.level); } catch (e) { /* ignore */ }
        note.textContent = b.note || '';
        list.textContent = '';
        list.appendChild(loadingDots());
        getJSON(b.file).then(function (bank) { return withEdits(bank, b.level); }).then(function (bank) {
          list.textContent = '';
          setsOf(bank).forEach(function (s, i) {
            var info = partInfo(s.part);
            var a = el('a', 'card exam-card rise');
            a.href = 'exam.html?bank=' + encodeURIComponent(b.level) + '&part=' + encodeURIComponent(s.part);
            a.style.setProperty('--d', (CARD_DELAYS[i] != null ? CARD_DELAYS[i] : 230) + 'ms');
            a.appendChild(el('div', 'num-big', (i < 9 ? '0' : '') + (i + 1)));
            a.appendChild(el('div', 'badge', info.icon));
            uniq(s.questions.map(function (q) { return EXAMS[q.exam]; })).forEach(function (x) { a.appendChild(el('span', 'tag alt', x)); });
            a.appendChild(el('h3', null, info.name));
            a.appendChild(el('div', 'meta', info.th + ' · ' + s.questions.length + ' ข้อ · ประมาณ ' + setMinutes(s) + ' นาที'));
            var go = el('div', 'go', 'เริ่มทำ ');
            go.appendChild(el('span', null, '→'));
            a.appendChild(go);
            list.appendChild(a);
          });
        }).catch(function (err) { list.textContent = ''; list.appendChild(el('p', 'error', err.message)); });
      }
      if (start) pick(start); else list.textContent = 'ยังไม่มีชุดข้อสอบ';
    }).catch(function (err) {
      list.textContent = '';
      list.appendChild(el('p', 'error', err.message));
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
      title: b.label + ' · ' + info.name, partName: info.name, level: b.label, levelCode: b.level, topic: info.th, icon: info.icon,
      exams: uniq(set.questions.map(function (q) { return EXAMS[q.exam]; })),
      timeLimitMin: setMinutes(set), parts: groups.filter(Boolean), count: set.questions.length
    };
  }

  function setupInfo(idx, ex) {
    exam = ex;
    document.title = ex.title + ' · ห้องเรียนเด็กRex';
    var tg = $('info-tags');
    tg.appendChild(el('span', 'tag alt', ex.level));
    ex.exams.forEach(function (x) { tg.appendChild(el('span', 'tag', x)); });
    $('info-title').textContent = ex.partName;
    $('info-meta').textContent = ex.topic + ' · ' + ex.count + ' ข้อ · ประมาณ ' + ex.timeLimitMin + ' นาที';

    var grade = $('grade');
    grade.appendChild(new Option('เลือกระดับชั้น', ''));
    (idx.grades || []).forEach(function (g) { grade.appendChild(new Option(g, g)); });

    try {
      var saved = JSON.parse(localStorage.getItem(STUDENT_KEY) || 'null');
      if (saved) { grade.value = saved.grade || ''; $('nick').value = saved.nick || ''; }
      if (!grade.value && ex.level) grade.value = ex.level; // เดาจากระดับของชุดข้อสอบ
    } catch (e) { /* ignore */ }

    // รายชื่อนักเรียนจากห้องพักครู: แนะนำชื่อตามระดับชั้นที่เลือก (ยังพิมพ์เองได้)
    var nick = $('nick'), list = document.createElement('datalist');
    list.id = 'nick-list'; nick.parentNode.appendChild(list); nick.setAttribute('list', 'nick-list');
    var roster = [];
    function fillRoster() {
      list.textContent = '';
      roster.filter(function (r) { return !grade.value || r.grade === grade.value; })
        .forEach(function (r) { list.appendChild(new Option(r.nick)); });
    }
    grade.addEventListener('change', fillRoster);
    if (window.examApi && window.examApi.hasBackend) window.examApi.getPublic().then(function (pub) { roster = (pub && pub.roster) || []; fillRoster(); });

    $('info-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var s = { grade: grade.value, nick: $('nick').value.trim() };
      var err = !s.grade ? 'กรุณาเลือกระดับชั้น' : !s.nick ? 'กรุณากรอกชื่อเล่น' : '';
      $('info-error').hidden = !err;
      $('info-error').textContent = err;
      if (err) return;
      try { localStorage.setItem(STUDENT_KEY, JSON.stringify(s)); } catch (e2) { /* ignore */ }
      student = s;
      startExam();
    });
    show('screen-info');
  }

  function startExam() {
    flat = [];
    exam.parts.forEach(function (p, pi) {
      p.questions.forEach(function (q) { flat.push({ part: pi, q: q }); });
    });
    answers = flat.map(function () { return null; });
    extraMin = 0;
    flags = []; outs = []; qNodes = []; penNodes = []; passageNodes = {}; tool = null; shownPassage = null;
    cur = -1;
    $('exam-title').textContent = exam.title;
    $('exam-who').textContent = student.grade + ' · ' + student.nick;

    var tabs = $('tabs');
    exam.parts.forEach(function (p, pi) {
      var b = el('button', null, p.name);
      b.type = 'button';
      b.addEventListener('click', function () {
        for (var i = 0; i < flat.length; i++) if (flat[i].part === pi) { go(i); break; }
      });
      tabs.appendChild(b);
    });
    var nav = $('qnav');
    flat.forEach(function (_, i) {
      var b = el('button', null, String(i + 1));
      b.type = 'button';
      b.addEventListener('click', function () { go(i); });
      nav.appendChild(b);
    });
    $('prev').addEventListener('click', function () { go(cur - 1); });
    $('next').addEventListener('click', function () { go(cur + 1); });
    $('submit').addEventListener('click', submit);
    // จำนวนครั้งที่ขอเพิ่มเวลาได้ (ครูตั้งในห้องพักครู)
    var extraMax = Infinity;
    if (window.examApi && window.examApi.hasBackend) window.examApi.getPublic().then(function (pub) {
      var lim = (pub && pub.extraLimit) || 'ไม่จำกัด';
      if (lim === 'ปิด') { $('extra').hidden = true; extraMax = 0; }
      else if (/^\d+/.test(lim)) extraMax = parseInt(lim, 10);
    });
    $('extra').addEventListener('click', function () {
      // เพิ่มเวลาครั้งละ 5 นาที (ครูเห็นในชีตว่าเพิ่มไปเท่าไร)
      if (extraMin / 5 >= extraMax) return;
      extraMin += 5;
      if (extraMin / 5 >= extraMax) { $('extra').disabled = true; }
      exam.timeLimitMin = (exam.timeLimitMin || 0) + 5;
      $('extra').textContent = '+5 นาที';
      $('extra').title = 'เพิ่มเวลาแล้ว ' + extraMin + ' นาที · กดเพื่อเพิ่มอีก 5 นาที';
      $('extra').classList.add('used');
      tick();
      var tb = $('timer-box');
      tb.classList.remove('bump'); void tb.offsetWidth; tb.classList.add('bump');
    });
    setupTools();
    window.addEventListener('beforeunload', guardLeave);

    startAt = Date.now();
    tick();
    timerId = setInterval(tick, 1000);
    show('screen-exam');
    go(0);
    $('q-body').classList.remove('anim-in'); // การ์ดเข้าฉากแล้ว ไม่ต้องเลื่อนซ้อน
  }

  function guardLeave(e) { e.preventDefault(); e.returnValue = ''; }

  function elapsed() { return Math.floor((Date.now() - startAt) / 1000); }
  function tick() {
    var sec = elapsed(), t = fmtTime(sec);
    if (exam.timeLimitMin) t += ' / ' + fmtTime(exam.timeLimitMin * 60);
    $('timer').textContent = t;
    $('timer-box').classList.toggle('late', !!exam.timeLimitMin && sec > exam.timeLimitMin * 60);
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

  function renderPassage(p, activeBlank) {
    var box = $('passage'), card = $('q-card');
    card.classList.toggle('has-passage', !!p);
    box.hidden = !p;
    if (!p) { shownPassage = null; return; }
    var isNew = shownPassage !== p.id;
    shownPassage = p.id;
    // สร้างบทความครั้งเดียวแล้วเก็บไว้ ไฮไลต์และลายปากกาจึงยังอยู่เมื่อกลับมาข้อเดิม
    var inner = passageNodes[p.id];
    if (!inner) {
      inner = passageNodes[p.id] = el('div', 'p-inner mark-zone');
      if (p.title) inner.appendChild(el('div', 'p-title', p.title));
      var t = el('div', 'p-text');
      richText(t, p.text);
      inner.appendChild(t);
      inner.appendChild(makePen());
    }
    if (box.firstChild !== inner) { box.textContent = ''; box.appendChild(inner); }
    Array.prototype.forEach.call(inner.querySelectorAll('.blank'), function (b) {
      b.classList.toggle('on', b.textContent === '(' + activeBlank + ')');
    });
    if (isNew) {
      box.scrollTop = 0;
      box.classList.remove('anim-fade'); void box.offsetWidth; box.classList.add('anim-fade');
    }
    fitPen(inner.querySelector('canvas.pen'));
    var on = inner.querySelector('.blank.on');
    if (on && window.innerWidth > 900) {
      var top = on.offsetTop - box.clientHeight / 3;
      if (on.offsetTop < box.scrollTop || on.offsetTop > box.scrollTop + box.clientHeight - 30) box.scrollTop = top;
    }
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
    $('t-hint').textContent = tool === 'hl' ? 'ลากคลุมข้อความเพื่อไฮไลต์ · กดที่ไฮไลต์เพื่อลบ'
      : tool === 'pen' ? 'ขีดเขียนบนบทความหรือโจทย์ได้เลย · กดปากกาอีกครั้งเพื่อกลับไปเลือกคำตอบ'
      : 'ปุ่มลัด: 1–4 เลือกคำตอบ · ← → เปลี่ยนข้อ';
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
    if ($('screen-exam').hidden || e.ctrlKey || e.metaKey || e.altKey) return;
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

  function pick(ci) {
    answers[cur] = ci;
    Array.prototype.forEach.call($('answer-area').children, function (x, xi) { x.classList.toggle('sel', xi === ci); });
    refresh();
  }

  function go(i) {
    if (i < 0 || i >= flat.length) return;
    var body = $('q-body'), changed = i !== cur;
    var back = i < cur;
    cur = i;
    body.classList.remove('anim-in', 'anim-in-back');
    if (changed) {
      void body.offsetWidth; // เริ่มแอนิเมชันใหม่ แม้กดติดกันเร็วๆ
      body.classList.add(back ? 'anim-in-back' : 'anim-in');
    }
    var item = flat[i], q = item.q;
    var blankNo = (/^\((\d+)\)$/.exec(String(q.q).trim()) || [])[1];
    renderPassage(q.passage, blankNo);

    $('part-name').textContent = exam.parts[item.part].name + (q.passage && q.passage.title ? ' · ' + q.passage.title : '');
    var qn = $('question');
    qn.textContent = '';
    qn.appendChild(el('span', 'num', String(i + 1)));
    var qt = qNodes[i];
    if (!qt) {
      qt = qNodes[i] = el('span', 'q-text mark-zone');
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
      inp.autocomplete = 'off';
      inp.setAttribute('autocapitalize', 'off');
      inp.value = answers[i] || '';
      inp.addEventListener('input', function () { answers[i] = inp.value.trim() ? inp.value : null; refresh(); });
      inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') go(cur + 1); });
      area.appendChild(inp);
      setTimeout(function () { inp.focus(); }, 0);
    } else {
      q.choices.forEach(function (c, ci) {
        var b = el('button', 'choice' + (answers[i] === ci ? ' sel' : ''));
        b.type = 'button';
        // เรียงย่อหน้า: ตัวเลือกเป็นตัวอักษรประโยคอยู่แล้ว จึงใช้เลข 1–4 แทน A–D กันสับสน
        b.appendChild(el('span', 'k', letterChoices ? String(ci + 1) : String.fromCharCode(65 + ci)));
        b.appendChild(el('span', 'c-text', letterChoices ? 'ประโยค ' + c : c));
        // ตัดตัวเลือกที่มั่นใจว่าผิดออก (ขีดฆ่า) — ช่วยคิดแบบตัดช้อยส์
        var x = el('span', 'strike', '✕');
        x.title = 'ตัดตัวเลือกนี้ออก'; x.setAttribute('role', 'button'); x.setAttribute('aria-label', 'ตัดตัวเลือกนี้ออก');
        if (outs[i] && outs[i][ci]) b.classList.add('out');
        x.addEventListener('click', function (e) {
          e.stopPropagation();
          outs[i] = outs[i] || {};
          outs[i][ci] = !outs[i][ci];
          b.classList.toggle('out', outs[i][ci]);
        });
        b.appendChild(x);
        b.addEventListener('click', function () { pick(ci); });
        area.appendChild(b);
      });
    }
    var body2 = $('q-body'), oldPen = body2.querySelector(':scope > canvas.pen');
    var pen = penNodes[i] || (penNodes[i] = makePen());
    if (oldPen !== pen) { if (oldPen) body2.removeChild(oldPen); body2.appendChild(pen); }
    pen._w = 0; fitPen(pen);
    $('prev').disabled = i === 0;
    $('next').disabled = i === flat.length - 1;
    refresh();
  }

  function refresh() {
    var done = answers.filter(function (a) { return a != null; }).length;
    $('bar').style.transform = 'scaleX(' + (done / flat.length) + ')';
    $('bar').parentNode.style.setProperty('--p', done / flat.length);
    $('answered').textContent = 'ตอบแล้ว ' + done + ' / ' + flat.length + ' ข้อ';
    Array.prototype.forEach.call($('qnav').children, function (b, i) {
      b.className = (answers[i] != null ? 'a' : '') + (i === cur ? ' c' : '') + (flags[i] ? ' f' : '');
    });
    var fb = $('t-flag');
    fb.classList.toggle('on', !!flags[cur]); fb.setAttribute('aria-pressed', !!flags[cur]);
    fb.textContent = flags[cur] ? '⚑ ปักธงแล้ว' : '⚑ ปักธง';
    Array.prototype.forEach.call($('tabs').children, function (b, pi) {
      var all = true;
      flat.forEach(function (f, i) { if (f.part === pi && answers[i] == null) all = false; });
      b.className = (flat[cur].part === pi ? 'on' : '') + (all ? ' done' : '');
    });
  }

  function isCorrect(q, a) {
    if (a == null) return false;
    if (q.type === 'fill') {
      var accepted = Array.isArray(q.answer) ? q.answer : [q.answer];
      return accepted.some(function (x) { return norm(x) === norm(a); });
    }
    return a === q.answer;
  }
  function answerText(q, a) {
    if (a == null) return '(ไม่ได้ตอบ)';
    return q.type === 'fill' ? String(a).trim() : q.choices[a];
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
  function correctText(q) {
    return q.type === 'fill' ? (Array.isArray(q.answer) ? q.answer[0] : q.answer) : q.choices[q.answer];
  }

  function submit() {
    var blank = answers.filter(function (a) { return a == null; }).length;
    var flagged = flags.filter(Boolean).length, warn = [];
    if (blank) warn.push('ยังไม่ได้ตอบ ' + blank + ' ข้อ');
    if (flagged) warn.push('ปักธงไว้ ' + flagged + ' ข้อ');
    if (warn.length && !confirm(warn.join(' และ ') + ' ต้องการส่งเลยไหม?')) return;
    clearInterval(timerId);
    window.removeEventListener('beforeunload', guardLeave);
    var secs = elapsed();

    var groupScores = exam.parts.map(function (p) { return { name: p.name, score: 0, total: 0 }; });
    var detail = [], wrong = [], score = 0, review = $('review'), lastPassage = null;
    flat.forEach(function (f, i) {
      var ok = isCorrect(f.q, answers[i]);
      var gs = groupScores[f.part];
      gs.total++; if (ok) { gs.score++; score++; }
      detail.push((i + 1) + ':' + answerKey(f.q, answers[i]) + (ok ? ' ✓' : ' ✗'));
      if (!ok) wrong.push('ข้อ ' + (i + 1) + ' ตอบ ' + answerLabel(f.q, answers[i]) + ' → เฉลย ' + answerLabel(f.q, f.q.answer, true));

      if (f.q.passage && f.q.passage.id !== lastPassage) {
        review.appendChild(el('div', 'review-passage', exam.parts[f.part].name + (f.q.passage.title ? ' · ' + f.q.passage.title : '')));
      }
      lastPassage = f.q.passage ? f.q.passage.id : null;
      var it = el('div', 'item' + (ok ? '' : ' x'));
      it.appendChild(el('span', 'mark', ok ? '✅' : '❌'));
      it.appendChild(el('b', null, (i + 1) + '. '));
      var qt = el('span');
      if (/^\(\d+\)$/.test(String(f.q.q).trim())) qt.textContent = 'ช่องที่ ' + f.q.q;
      else richText(qt, f.q.q);
      it.appendChild(qt);
      it.appendChild(el('br'));
      it.appendChild(document.createTextNode('คำตอบของคุณ: '));
      it.appendChild(el('b', null, answerText(f.q, answers[i])));
      if (!ok) { it.appendChild(document.createTextNode(' · เฉลย: ')); it.appendChild(el('b', 'fix', correctText(f.q))); }
      if (f.q.explain) it.appendChild(el('div', 'explain', f.q.explain));
      review.appendChild(it);
    });

    var pct = Math.round(100 * score / flat.length);
    $('res-who').textContent = exam.title + ' · ' + student.nick + ' (' + student.grade + ')';
    $('res-total').textContent = 'จาก ' + flat.length;
    $('res-cheer').textContent = pct >= 80 ? 'เก่งมาก! 🎉' : pct >= 50 ? 'ดีแล้ว พยายามต่อนะ 💪' : 'ไม่เป็นไร ลองทบทวนแล้วทำใหม่นะ 📚';
    $('res-pct').textContent = pct + '%';
    $('res-time').textContent = fmtTime(secs);
    $('res-parts').textContent = groupScores.map(function (g) { return g.name + ' ' + g.score + '/' + g.total; }).join(' · ');
    show('screen-result');
    celebrate(score, pct);

    // 1 การส่ง = 1 แถวใน Sheet (ชุดหนึ่งคือพาร์ตเดียว)
    lastPayload = {
      grade: student.grade, nick: student.nick,
      exam: exam.level + ' ' + exam.partName, timeUsed: fmtTime(secs) + (extraMin ? ' (ขอเพิ่ม +' + extraMin + ' นาที)' : ''),
      parts: [{ part: exam.partName, score: score, total: flat.length, answers: detail.join(' | '), wrong: wrong.join(' ; ') || '-' }]
    };
    send();
  }

  /* ---------- แอนิเมชันหน้าผลคะแนน ---------- */
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function celebrate(score, pct) {
    var ring = $('ring-val'), C = 2 * Math.PI * 72;
    ring.style.strokeDasharray = C;
    ring.style.strokeDashoffset = C;
    ring.style.stroke = pct >= 50 ? '' : '#e08a74'; // สีปกติมาจากธีม
    ring.getBoundingClientRect();
    requestAnimationFrame(function () { ring.style.strokeDashoffset = C * (1 - pct / 100); });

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
    // พลุออกตอนวงแหวนเติมเกือบเต็ม (ease-out ทำให้ถึง ~90% ราว 600ms)
    if (pct >= 50 && !reduceMotion) setTimeout(function () { confetti(pct >= 80 ? 110 : 45); }, 600);
  }

  function confetti(n) {
    var cv = document.createElement('canvas');
    cv.id = 'confetti';
    document.body.appendChild(cv);
    var ctx = cv.getContext('2d'), dpr = window.devicePixelRatio || 1;
    var W = cv.width = innerWidth * dpr, H = cv.height = innerHeight * dpr;
    var css = getComputedStyle(document.documentElement);
    var colors = ['--accent', '--deep', '--tint-2', '--c2', '--c3', '--foam'].map(function (v) {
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

  function send() {
    var st = $('save-status'), retry = $('retry');
    st.className = 'status'; st.textContent = ''; retry.hidden = true;
    st.appendChild(el('i', 'dot'));
    st.appendChild(document.createTextNode('กำลังส่งคะแนนให้ครู...'));
    window.saveScore(lastPayload).then(function (r) {
      st.className = 'status ok';
      st.textContent = r && r.demo ? '✓ โหมดทดลอง (ยังไม่ได้ตั้งค่า Google Sheet)' : '✓ ส่งคะแนนให้ครูแล้ว';
    }).catch(function () {
      st.className = 'status bad';
      st.textContent = 'ส่งไม่สำเร็จ เก็บคะแนนไว้ในเครื่องแล้ว จะลองส่งใหม่อัตโนมัติ';
      retry.hidden = false;
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    var page = document.body.getAttribute('data-page');
    if (window.retryPendingScores) window.retryPendingScores();
    if (page === 'home') initHome();
    if (page === 'exam') {
      $('retry').addEventListener('click', function () {
        if (window.retryPendingScores) window.retryPendingScores().then(function (left) {
          var st = $('save-status');
          if (!left) { st.className = 'status ok'; st.textContent = '✓ ส่งคะแนนให้ครูแล้ว'; $('retry').hidden = true; }
        });
      });
      initExam();
    }
  });
})();
