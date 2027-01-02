/* rexbox-office.js — ส่วน "กล่อง Rex" ในหน้านักเรียนของห้องพักครู ดูอย่างเดียว ไม่แก้ข้อมูลใด
   ปิดพร้อมทั้งระบบที่ ON ใน js/rexbox.js · โหมดตัวอย่างใช้ข้อมูลสมมติข้างล่าง */
(function () {
  'use strict';
  var box = document.getElementById('rx-office'); if (!box || !window.rexBox || !window.rexBox.on) return;
  var FLAG = {
    fast: 'ทำเร็วและถูกเกือบหมดหลายชุด อาจมีคนช่วยหรือจำคำตอบมา',
    jump: 'แม่นขึ้นมากจากสัปดาห์ก่อนแบบกะทันหัน',
    guess: 'ทำเยอะแต่แม่นเท่าการเดา น่าจะกดมั่ว หรือชุดยากเกินไป'
  }, TOP = { inferno: 'Inferno T-Rex', boulder: 'Boulderback' };
  var DEMO = { ok: true, week: 2, list: [
    { nick: 'ตัวอย่าง ก', grade: 'ม.4', exp: 612, days: 5, right: 131, n: 176, flags: [], level: 9, boxes: 1, opened: 21, figs: 11, top: { inferno: 1, boulder: 0 } },
    { nick: 'ตัวอย่าง ข', grade: 'ป.6', exp: 540, days: 4, right: 118, n: 190, flags: [], level: 8, boxes: 0, opened: 18, figs: 9, top: { inferno: 0, boulder: 0 } },
    { nick: 'ตัวอย่าง ค', grade: 'ม.2', exp: 388, days: 3, right: 57, n: 60, flags: ['fast'], level: 6, boxes: 3, opened: 9, figs: 6, top: { inferno: 0, boulder: 1 } },
    { nick: 'ตัวอย่าง ง', grade: 'ม.6', exp: 121, days: 2, right: 34, n: 130, flags: ['guess'], level: 3, boxes: 0, opened: 4, figs: 3, top: { inferno: 0, boulder: 0 } },
    { nick: 'ตัวอย่าง จ', grade: 'ม.5', exp: 0, days: 0, right: 0, n: 0, flags: [], level: 1, boxes: 0, opened: 0, figs: 0, top: { inferno: 0, boulder: 0 } }
  ], results: [
    { week: 1, figure: 'ตัวอย่าง ค', star: '', list: [{ nick: 'ตัวอย่าง ค', exp: 655, days: 5, right: 140, n: 182, flags: [] }, { nick: 'ตัวอย่าง ก', exp: 601, days: 4, right: 122, n: 171, flags: [] }] },
    { week: 0, figure: 'ตัวอย่าง ก', star: '', list: [{ nick: 'ตัวอย่าง ก', exp: 590, days: 4, right: 126, n: 170, flags: [] }] }
  ] };
  var at = 0, busy = false, data = null;
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function name(x) { var p = String(x || '').split('|'); return p[p.length - 1]; }
  function pct(r, n) { return n ? Math.round(r / n * 100) + '%' : '-'; }
  function table(heads, rows, cap) {
    var w = el('div', 'rx-scroll'), t = w.appendChild(el('table', 'rx-tbl')), tr; w.tabIndex = 0; w.setAttribute('role', 'region'); w.setAttribute('aria-label', cap);
    tr = t.appendChild(el('thead')).appendChild(el('tr')); heads.forEach(function (h) { var th = tr.appendChild(el('th', h[1] || '', h[0])); th.scope = 'col'; });
    var b = t.appendChild(el('tbody')); rows.forEach(function (r) { var x = b.appendChild(el('tr')); r.forEach(function (c, i) { x.appendChild(el('td', heads[i][1] || '', c)); }); }); return w;
  }
  function paint(note) {
    var sum = box.querySelector('#rx-sum'), b = box.querySelector('#rx-body'), d = data; b.textContent = '';
    if (!d) { sum.textContent = note || 'กำลังโหลด'; if (note) b.appendChild(el('p', 'meta', note)); return; }
    var list = d.list, flagged = list.filter(function (p) { return p.flags.length; }), ok = list.filter(function (p) { return p.exp > 0; }).sort(function (a, c) { return c.exp - a.exp; }), lead = ok.filter(function (p) { return p.days >= 3 && p.exp >= 200 && p.right >= p.n * .3; })[0];
    sum.textContent = (lead ? 'นำอยู่ ' + lead.nick + ' ' + Math.round(lead.exp) + ' EXP' : 'สัปดาห์นี้ยังไม่มีใครติดอันดับ') + (flagged.length ? ' · ควรดู ' + flagged.length + ' คน' : '') + (note ? ' · ' + note : '');
    b.appendChild(el('p', 'meta', 'สัปดาห์ที่ ' + (d.week + 1) + ' นับถึงวันอาทิตย์ ระบบมอบตุ๊กตา SSS+ ให้ที่ 1 เองเมื่อจบสัปดาห์'));
    if (flagged.length) {
      b.appendChild(el('h4', null, 'จุดที่ควรดู')); var ul = b.appendChild(el('ul', 'rx-flags'));
      flagged.forEach(function (p) { var li = ul.appendChild(el('li')); li.appendChild(el('b', null, p.nick + ' ' + p.grade)); li.appendChild(el('span', null, p.flags.map(function (f) { return FLAG[f] || f; }).join(' และ') + ' (ถูก ' + p.right + ' จาก ' + p.n + ' ข้อ)')); });
      b.appendChild(el('p', 'meta', 'เป็นแค่สัญญาณให้ลองถามเด็กดู ไม่มีผลต่อรางวัล'));
    }
    b.appendChild(el('h4', null, 'ความคืบหน้าทุกคน'));
    b.appendChild(table([['ชื่อ'], ['ชั้น'], ['EXP สัปดาห์นี้', 'num'], ['วันที่ฝึก', 'num'], ['ตอบถูก', 'num'], ['เลเวล', 'num'], ['กล่องรอเปิด', 'num'], ['คู่หู', 'num'], ['SSS+']], list.slice().sort(function (a, c) { return c.exp - a.exp || c.level - a.level; }).map(function (p) {
      return [p.nick, p.grade, Math.round(p.exp), p.days, pct(p.right, p.n), p.level, p.boxes, p.figs + '/20', Object.keys(TOP).filter(function (t) { return p.top && p.top[t]; }).map(function (t) { return TOP[t] + (p.top[t] > 1 ? ' ดาว ' + (p.top[t] - 1) : ''); }).join(', ') || '-'];
    }), 'ความคืบหน้ากล่อง Rex ของนักเรียนทุกคน'));
    if (d.results.length) {
      b.appendChild(el('h4', null, 'ผลย้อนหลัง'));
      b.appendChild(table([['สัปดาห์', 'num'], ['ที่ 1'], ['EXP', 'num'], ['ตอบถูก', 'num'], ['รางวัล'], ['จุดที่ควรดู']], d.results.map(function (r) {
        var a = r.list[0] || {}; return [r.week + 1, a.nick || '-', a.exp || '-', pct(a.right, a.n), [r.figure ? 'ตุ๊กตา: ' + name(r.figure) : '', r.star ? 'ดาวติดฐาน: ' + name(r.star) : ''].filter(Boolean).join(', ') || '-', (a.flags || []).map(function (f) { return FLAG[f] || f; }).join(' และ') || '-'];
      }), 'ที่ 1 ของสัปดาห์ย้อนหลัง'));
    }
    var det = b.appendChild(el('details', 'more-topics')); det.appendChild(el('summary', null, 'กติกาย่อ')); var ru = det.appendChild(el('ul', 'rx-rules'));
    ['EXP คิดจากเวลาที่ตั้งใจทำและข้อที่ตอบถูก ชุดสั้นกับชุดยาวได้เท่ากันต่อนาที', 'เดามั่วหรือทำเร็วเกินอ่านทันแทบไม่ได้ EXP ทำข้อเดิมซ้ำในวันเดียวกันไม่ได้ EXP', 'ครบ 100 EXP ได้ 1 กล่อง กล่องซื้อด้วยเงินไม่ได้', 'ที่ 1 ต้องฝึกอย่างน้อย 3 วัน ได้ 200 EXP และตอบถูกอย่างน้อย 30%', 'ได้ตุ๊กตาแล้วพักรับ 3 สัปดาห์ ระหว่างนั้นชนะได้ดาว ตุ๊กตาเป็นของอันดับ 2 หรือ 3', 'เด็กเห็นเฉพาะ 3 อันดับแรกกับอันดับของตัวเอง'].forEach(function (t) { ru.appendChild(el('li', null, t)); });
  }
  // call = function (op) คืน Promise, หรือ null เมื่อเป็นโหมดตัวอย่าง
  window.rexOffice = { show: function (call) {
    box.hidden = false; if (!call) { data = DEMO; return paint(); }
    if (busy || Date.now() - at < 60000) return; busy = true; if (!data) paint();
    call('rex').then(function (r) { busy = false; at = Date.now(); data = { week: r.week || 0, list: r.list || [], results: r.results || [] }; if (!data.list.length) { data = null; return paint('ยังไม่มีรายชื่อนักเรียน'); } paint(); },
      function (e) { busy = false; if (/unknown|bad payload/i.test(e.message)) { box.hidden = true; return; } paint(data ? 'โหลดข้อมูลล่าสุดไม่ได้' : 'โหลดไม่ได้ตอนนี้ เปิดหน้านี้ใหม่เพื่อลองอีกครั้ง'); });
  } };
})();
