/* app.js — โหลดโจทย์ JSON, แสดงข้อสอบ, จับเวลา, ตรวจคำตอบ
   (โค้ดส่งคะแนนอยู่ใน api.js เท่านั้น) */
(function () {
  'use strict';

  var STUDENT_KEY = 'exam.student';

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
  function countQuestions(exam) {
    return exam.parts.reduce(function (n, p) { return n + p.questions.length; }, 0);
  }
  function examMeta(exam) {
    var s = exam.parts.length + ' พาร์ต · ' + countQuestions(exam) + ' ข้อ';
    if (exam.timeLimitMin) s += ' · ประมาณ ' + exam.timeLimitMin + ' นาที';
    return s;
  }
  function tags(exam) {
    var box = document.createDocumentFragment();
    [exam.level, exam.topic].forEach(function (t) { if (t) box.appendChild(el('span', 'tag', t)); });
    return box;
  }

  // ปรับคำตอบแบบเติมคำให้เทียบกันได้: ไม่สนตัวพิมพ์ ช่องว่างซ้ำ และจุดท้าย
  function norm(s) {
    return String(s == null ? '' : s).trim().toLowerCase()
      .replace(/[’‘`]/g, "'").replace(/\s+/g, ' ').replace(/[.!?]+$/, '');
  }

  /* ---------------- หน้าแรก ---------------- */
  function initHome() {
    var list = $('exam-list');
    getJSON('exams/index.json').then(function (idx) {
      return Promise.all(idx.exams.map(function (id) {
        return getJSON('exams/' + id + '.json').catch(function () { return null; });
      }));
    }).then(function (exams) {
      list.textContent = '';
      exams.filter(Boolean).forEach(function (ex) {
        var a = el('a', 'card exam-card');
        a.href = 'exam.html?id=' + encodeURIComponent(ex.id);
        a.appendChild(tags(ex));
        a.appendChild(el('h3', null, ex.title));
        a.appendChild(el('div', 'meta', examMeta(ex)));
        list.appendChild(a);
      });
      if (!list.children.length) list.appendChild(el('p', 'muted', 'ยังไม่มีชุดข้อสอบ'));
    }).catch(function (err) {
      list.textContent = '';
      list.appendChild(el('p', 'error', err.message));
    });
  }

  /* ---------------- หน้าข้อสอบ ---------------- */
  var exam, flat = [], answers = [], cur = 0, startAt = 0, timerId = null, student = null, lastPayload = null;

  function fail(msg) { $('error-text').textContent = msg; show('screen-error'); }

  function initExam() {
    var id = new URLSearchParams(location.search).get('id');
    if (!id || !/^[\w-]+$/.test(id)) return fail('ไม่พบชุดข้อสอบนี้');
    Promise.all([getJSON('exams/index.json'), getJSON('exams/' + id + '.json')])
      .then(function (res) { setupInfo(res[0], res[1]); })
      .catch(function () { fail('ไม่พบชุดข้อสอบนี้'); });
  }

  function setupInfo(idx, ex) {
    exam = ex;
    document.title = ex.title + ' · ห้องเรียนครูเทร็กซ์';
    $('info-tags').appendChild(tags(ex));
    $('info-title').textContent = ex.title;
    $('info-meta').textContent = examMeta(ex);

    var room = $('room');
    room.appendChild(new Option('เลือกห้อง', ''));
    (idx.rooms || []).forEach(function (r) { room.appendChild(new Option(r, r)); });

    try {
      var saved = JSON.parse(localStorage.getItem(STUDENT_KEY) || 'null');
      if (saved) { room.value = saved.room || ''; $('no').value = saved.no || ''; $('nick').value = saved.nick || ''; }
    } catch (e) { /* ignore */ }

    $('info-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var s = { room: room.value, no: parseInt($('no').value, 10), nick: $('nick').value.trim() };
      var err = !s.room ? 'กรุณาเลือกห้อง' : !(s.no >= 1 && s.no <= 99) ? 'กรุณากรอกเลขที่ให้ถูกต้อง' : !s.nick ? 'กรุณากรอกชื่อเล่น' : '';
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
    cur = 0;
    $('exam-title').textContent = exam.title;
    $('exam-who').textContent = student.room + ' · เลขที่ ' + student.no + ' · ' + student.nick;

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
    window.addEventListener('beforeunload', guardLeave);

    startAt = Date.now();
    tick();
    timerId = setInterval(tick, 1000);
    show('screen-exam');
    go(0);
  }

  function guardLeave(e) { e.preventDefault(); e.returnValue = ''; }

  function elapsed() { return Math.floor((Date.now() - startAt) / 1000); }
  function tick() {
    var t = '⏱ ' + fmtTime(elapsed());
    if (exam.timeLimitMin) t += ' / ' + fmtTime(exam.timeLimitMin * 60);
    $('timer').textContent = t;
  }

  function go(i) {
    if (i < 0 || i >= flat.length) return;
    cur = i;
    var item = flat[i], q = item.q;
    $('part-name').textContent = exam.parts[item.part].name;
    var qn = $('question');
    qn.textContent = '';
    qn.appendChild(el('span', 'num', (i + 1) + '.'));
    qn.appendChild(document.createTextNode(q.q));

    var area = $('answer-area');
    area.textContent = '';
    if (q.type === 'fill') {
      var inp = el('input');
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
        b.appendChild(el('span', 'k', String.fromCharCode(65 + ci)));
        b.appendChild(document.createTextNode(c));
        b.addEventListener('click', function () { answers[i] = ci; go(i); });
        area.appendChild(b);
      });
    }
    $('prev').disabled = i === 0;
    $('next').disabled = i === flat.length - 1;
    refresh();
  }

  function refresh() {
    var done = answers.filter(function (a) { return a != null; }).length;
    $('bar').style.width = (100 * done / flat.length) + '%';
    $('answered').textContent = 'ตอบแล้ว ' + done + ' / ' + flat.length + ' ข้อ';
    Array.prototype.forEach.call($('qnav').children, function (b, i) {
      b.className = (answers[i] != null ? 'a' : '') + (i === cur ? ' c' : '');
    });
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
  function correctText(q) {
    return q.type === 'fill' ? (Array.isArray(q.answer) ? q.answer[0] : q.answer) : q.choices[q.answer];
  }

  function submit() {
    var blank = answers.filter(function (a) { return a == null; }).length;
    if (blank && !confirm('ยังไม่ได้ตอบ ' + blank + ' ข้อ ต้องการส่งเลยไหม?')) return;
    clearInterval(timerId);
    window.removeEventListener('beforeunload', guardLeave);
    var secs = elapsed();

    var partScores = exam.parts.map(function (p) { return { name: p.name, score: 0, total: 0, detail: [] }; });
    var review = $('review');
    flat.forEach(function (f, i) {
      var ok = isCorrect(f.q, answers[i]);
      var ps = partScores[f.part];
      ps.total++; if (ok) ps.score++;
      ps.detail.push((i + 1) + ':' + answerText(f.q, answers[i]) + (ok ? ' ✓' : ' ✗'));

      var it = el('div', 'item' + (ok ? '' : ' x'));
      it.appendChild(el('b', null, (i + 1) + '. '));
      it.appendChild(document.createTextNode(f.q.q));
      it.appendChild(el('br'));
      it.appendChild(document.createTextNode('คำตอบของคุณ: '));
      it.appendChild(el('b', null, answerText(f.q, answers[i])));
      it.appendChild(document.createTextNode(ok ? ' ✓' : ' ✗ · เฉลย: '));
      if (!ok) it.appendChild(el('b', null, correctText(f.q)));
      if (f.q.explain) it.appendChild(el('div', 'explain', f.q.explain));
      review.appendChild(it);
    });

    var score = partScores.reduce(function (n, p) { return n + p.score; }, 0);
    var pct = Math.round(100 * score / flat.length);
    $('res-who').textContent = exam.title + ' · ' + student.nick + ' (' + student.room + ' เลขที่ ' + student.no + ')';
    $('res-score').textContent = score;
    $('res-total').textContent = 'จาก ' + flat.length;
    $('ring').style.background = 'conic-gradient(var(--ok) 0 ' + pct + '%, var(--line) ' + pct + '% 100%)';
    $('res-cheer').textContent = pct >= 80 ? 'เก่งมาก! 🎉' : pct >= 50 ? 'ดีแล้ว พยายามต่อนะ 💪' : 'ไม่เป็นไร ลองทบทวนแล้วทำใหม่นะ 📚';
    $('res-pct').textContent = pct + '%';
    $('res-time').textContent = fmtTime(secs);
    $('res-parts').textContent = partScores.map(function (p, i) { return partLabel(p.name, i) + ' ' + p.score + '/' + p.total; }).join(' · ');
    show('screen-result');

    lastPayload = {
      room: student.room, no: student.no, nick: student.nick,
      exam: exam.title, timeUsed: fmtTime(secs),
      parts: partScores.map(function (p, i) {
        return { part: partLabel(p.name, i), score: p.score, total: p.total, answers: p.detail.join(' | ') };
      })
    };
    send();
  }

  // "Part A: Verb forms" -> "A" ; ถ้าไม่มีรูปแบบนี้ใช้ชื่อเต็ม
  function partLabel(name, i) {
    var m = /^part\s+([\w]+)/i.exec(name || '');
    return m ? m[1] : (name || String(i + 1));
  }

  function send() {
    var st = $('save-status'), retry = $('retry');
    st.className = 'status'; st.textContent = 'กำลังส่งคะแนนให้ครู...'; retry.hidden = true;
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
