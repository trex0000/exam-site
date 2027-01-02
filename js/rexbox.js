/* rexbox.js — กล่อง Rex: ตัวโหลดขนาดเล็กของระบบสะสม (หน้าแรก หน้าผลคะแนน และสวิตช์)
   ปิดทั้งระบบทันที: เปลี่ยน ON เป็น false ที่บรรทัดเดียวข้างล่าง ทุกหน้ากลับเป็นเหมือนเดิม
   ภาพ ฉาก และหน้าต่าง (rexbox-ui.js, rexbox-art.js, rexbox.css) โหลดเมื่อเด็กกดเปิดเท่านั้น
   ระบบนี้เสียหรือหลังบ้านล่ม: ซ่อนตัวเองไป ไม่กระทบการทำข้อสอบและการส่งคะแนน */
(function () {
  'use strict';
  var ON = true;
  var VER = { css: 1, rules: 1, art: 1, ui: 1 }; // แก้ไฟล์ไหนให้เพิ่มเลขของไฟล์นั้น

  var api = window.examApi, CACHE = 'rex.cache', PEND = 'rex.pend', OFF = 'rex.off', HOUR = 3600000;
  function none() { /* ปิดระบบ */ }
  window.rexBox = { on: ON, home: none, result: none, drill: function () { return ''; } };
  if (!ON || !api || !api.hasBackend || !api.rex || !window.HTMLDialogElement || !document.body.attachShadow) return;

  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function btn(cls, text, fn) { var b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', fn); return b; }
  function read(k) { try { var v = JSON.parse(localStorage.getItem(k) || '{}'); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } }
  function write(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* เครื่องเต็ม: เล่นต่อได้แต่ไม่จำ */ } }
  function keyOf(w) { return w && w.grade && w.nick ? w.grade + '|' + w.nick : ''; }

  /* ---------- สถานะล่าสุดของเด็กแต่ละคนในเครื่องนี้ ไว้แสดงก่อนระหว่างรอหลังบ้าน ---------- */
  function cached(k) { var c = read(CACHE)[k]; return c && c.state && c.state.bag && c.state.kid && c.state.week ? c : null; }
  function put(k, o) {
    var all = read(CACHE), c = all[k] || {}, x; for (x in o) c[x] = o[x]; c.at = Date.now(); all[k] = c;
    Object.keys(all).sort(function (a, b) { return all[b].at - all[a].at; }).slice(4).forEach(function (old) { delete all[old]; });
    write(CACHE, all);
  }
  // กล่องที่เปิดค้างไว้ (รู้ผลแล้วแต่ยังเปิดฉากไม่จบ) เก็บแยก รีเฟรชแล้วเปิดต่อได้
  function pend(k, v) { var all = read(PEND); if (v === undefined) return all[k] || null; if (v) all[k] = v; else delete all[k]; write(PEND, all); }
  function waiting(k, s) { var p = pend(k); return s.boxes + (p && p.got ? 1 : 0); }

  /* ---------- เรียกหลังบ้านทีละคำขอ ---------- */
  var line = Promise.resolve(), KNOWN = /^(not-listed|no-box|no-stars|cannot-buy|no-award|bad request)$/, OLD = /unknown|bad payload/i;
  function call(w, op, extra) {
    var k = keyOf(w), body = { grade: w.grade, nick: w.nick }, x; for (x in extra || {}) body[x] = extra[x];
    function once(again) {
      var t = Date.now();
      return api.rex(op, body).catch(function (e) {
        if (KNOWN.test(e.message) || OLD.test(e.message) || !again || Date.now() - t > 12000) throw e;
        return new Promise(function (r) { setTimeout(r, 1500); }).then(function () { return once(false); }); // รหัสคำขอเดิม หลังบ้านไม่ทำซ้ำ
      });
    }
    var job = line.then(function () { return once(true); }).then(function (res) { put(k, { state: res.state, board: res.board || null }); return res; }, function (e) {
      e.why = OLD.test(e.message) ? 'old' : KNOWN.test(e.message) ? e.message : 'net';
      if (e.why === 'old') try { localStorage.setItem(OFF, String(Date.now())); } catch (x2) { /* ไม่จำก็ได้ */ }
      if (e.state) put(k, { state: e.state });
      throw e;
    });
    line = job.catch(none); return job;
  }
  function off() { try { return Date.now() - (+localStorage.getItem(OFF) || 0) < HOUR; } catch (e) { return false; } } // หลังบ้านยังไม่รองรับ พัก 1 ชั่วโมง
  function listed() { var p = api.peekPublic && api.peekPublic(); return !!(p && p.strict); } // ครูใส่รายชื่อแล้ว

  /* ---------- หน้าแรก ---------- */
  var now = null, timer = 0, lastGet = {}, BOX = '<svg viewBox="0 0 84 84" aria-hidden="true"><g stroke="#18151a" stroke-width="3" stroke-linejoin="round"><path d="M14 32h56v42H14z" fill="#7d1839"/><path d="M62 32h8v42h-8z" fill="#4f0f25"/><path d="M10 20h64v14H10z" fill="#a8405f"/><path d="M24 40h30v28H24z" fill="#f2c230"/></g><text x="39" y="62" text-anchor="middle" font-family="Noto Serif,Georgia,serif" font-weight="900" font-size="22" fill="#fff" stroke="#18151a" stroke-width="4" paint-order="stroke">?</text></svg>';
  function place() { // จอกว้างอยู่ใต้ปุ่มเริ่มทำข้อสอบ มือถืออยู่ใต้คำคม
    var box = $('rx-home'), small = window.matchMedia('(max-width: 859px)').matches, side = document.querySelector('.form > .side'), me = $('me'); if (!box || !side || !me) return;
    if (small) { if (box.nextElementSibling !== me) me.parentNode.insertBefore(box, me); } else if (box.parentNode !== side) side.insertBefore(box, side.querySelector('.keys'));
  }
  function paintHome() {
    var box = $('rx-home'), k = keyOf(now), c = k && cached(k), s, b, t, n, into, top; if (!box) return;
    if (off() || !listed() || (k && !c)) { box.hidden = true; return; }
    place(); box.textContent = ''; box.hidden = false; box.appendChild(el('h2', null, 'กล่อง Rex'));
    b = btn('rx-b', null, function () { if (k) openBox(now, c.state.awards.length ? 'champ' : waiting(k, cached(k).state) ? 'box' : 'room', b); else $('who-open').click(); });
    var pic = b.appendChild(el('span', 'rx-pic')); pic.innerHTML = c && c.pic || BOX; t = b.appendChild(el('span', 'rx-t'));
    if (!k) { t.appendChild(el('b', null, 'เลือกชื่อเพื่อดูของสะสม')); t.appendChild(el('span', null, 'ทำข้อสอบแล้วได้ EXP ไปเปิดกล่อง')); box.appendChild(b); return; }
    s = c.state; n = waiting(k, s); into = Math.floor(s.exp % s.box);
    if (s.awards.length) t.appendChild(el('b', 'rx-n', 'รางวัลที่ 1 มาแล้ว'));
    else if (n) t.appendChild(el('b', 'rx-n', 'มี ' + n + ' กล่องรอเปิด'));
    else t.appendChild(el('b', null, 'อีก ' + (s.box - into) + ' EXP ได้กล่อง'));
    t.appendChild(barOf(into / s.box));
    top = c.board && (c.board.last ? 'ที่ 1 สัปดาห์ก่อน ' + c.board.last.nick : c.board.top && c.board.top[0] ? 'ที่ 1 ตอนนี้ ' + c.board.top[0].nick : '');
    t.appendChild(el('span', null, top || into + '/' + s.box + ' EXP'));
    box.appendChild(b);
  }
  function barOf(x) { var b = el('span', 'rx-bar'), i = b.appendChild(el('i')); i.style.transform = 'scaleX(' + Math.max(0, Math.min(1, x)).toFixed(3) + ')'; return b; }
  function home(w) {
    now = w && w.nick && w.grade ? { grade: w.grade, nick: w.nick } : null; paintHome(); clearTimeout(timer);
    var me = now, k = keyOf(me); if (!k || off() || !listed() || Date.now() - (lastGet[k] || 0) < 30000) return;
    timer = setTimeout(function () { // รอให้หน้าหลักโหลดเสร็จก่อน
      if (document.readyState !== 'complete') { home(w); return; }
      lastGet[k] = Date.now();
      call(me, 'get').then(function () { if (keyOf(now) === k) paintHome(); }, function (e) {
        if (keyOf(now) !== k) return;
        lastGet[k] = 0; if (e.why === 'not-listed') { var all = read(CACHE); delete all[k]; write(CACHE, all); }
        if (e.why !== 'net' || navigator.onLine !== false) $('rx-home').hidden = true; // หลังบ้านล่ม: ซ่อนไว้ก่อน
      });
    }, 500);
  }

  /* ---------- หน้าผลคะแนน: ขึ้นหลังส่งคะแนนสำเร็จเท่านั้น ---------- */
  var KINDS = { rightToday: ['วันนี้ทำถูกไปแล้ว', 'ไม่นับซ้ำ'], fixedToday: ['เพิ่งผิดวันนี้', 'กลับมาแก้พรุ่งนี้ได้เต็ม'], known: ['เคยถูกไม่ถึง 7 วันก่อน', 'ได้ 20%'], knownMid: ['เคยถูกเมื่อ 7 วันก่อนขึ้นไป', 'ได้ 60%'], knownOld: ['เคยถูกเมื่อ 14 วันก่อนขึ้นไป', 'ได้เต็ม'], recovered: ['เคยผิด กลับมาแก้', 'ตอบถูกได้เต็ม'] };
  function why(l, r) {
    if (l.id === 'effort') return ['ความพยายาม', r.care < .95 ? 'นับเต็มเมื่อแม่นกว่าการเดา อ่านให้ครบ ตัดตัวเลือกที่ไม่ใช่ก่อนตอบ' : r.pace < .9 ? 'ใช้เวลา ' + Math.round(r.pace * 100) + '% ของเวลาที่ควรใช้' : 'ใช้เวลากับโจทย์เต็มที่'];
    if (l.id === 'correct') return ['ตอบถูก ' + r.right + ' จาก ' + r.n + ' ข้อ', ''];
    if (l.id === 'guess') return ['ข้อที่ผิด ' + (r.n - r.right) + ' ข้อ', 'กลับมาแก้วันอื่นได้เต็ม'];
    if (l.id === 'repeat') return ['ข้อที่เคยทำ', Object.keys(KINDS).filter(function (k) { return r.counts[k]; }).map(function (k) { return KINDS[k][0] + ' ' + r.counts[k] + ' ข้อ ' + KINDS[k][1]; }).join(', ')];
    if (l.id === 'speed') return ['ทำเร็วเกินไป', 'เร็วกว่าที่อ่านทัน ช้าลงอีกนิดจะได้เต็ม'];
    if (l.id === 'level') return ['ชุดต่ำกว่าชั้น', 'ได้ ' + Math.round(r.levelX * 100) + '% ชุดที่ใกล้ชั้นตัวเองได้เต็ม'];
    if (l.id === 'full') return ['โบนัสทำชุดเต็มจนจบ', ''];
    return ['วันนี้ฝึกเยอะแล้ว', 'ได้ ' + Math.round(r.restX * 100) + '% พักก่อนได้ พรุ่งนี้กลับมาได้เต็ม'];
  }
  function result(w, exam) {
    var box = $('rx-slip'), k = keyOf(w), c; if (!box || !k || off() || !listed()) return;
    c = cached(k); var old = c ? c.state.slips.map(function (g) { return g.sid; }) : [];
    function hide() { box.hidden = true; box.textContent = ''; }
    if (c) { box.hidden = false; box.textContent = ''; box.appendChild(el('p', 'rx-w', 'กำลังนับ EXP ของชุดนี้')); } // เคยเล่นแล้วจึงบอกว่ากำลังนับ เด็กที่ไม่อยู่ในระบบจะไม่เห็นอะไร
    Promise.all([call(w, 'get'), need('js/rexbox-rules.js?v=' + VER.rules)]).then(function (a) {
      var s = a[0].state, g = s.slips.filter(function (x) { return x.name === exam && old.indexOf(x.sid) < 0; }).pop();
      if (!g) return hide(); slip(box, w, s, g);
    }).catch(hide);
  }
  function slip(box, w, s, g) {
    var R = window.RexRules, r = g.res, k = keyOf(w), n = waiting(k, s), into = Math.floor(s.exp % s.box), sk = g.buddy && R.item(g.buddy).skill, th = sk && sk !== 'all' ? R.SKILLS.filter(function (x) { return x.id === sk; })[0].th : '', grown = g.buddy && R.stageOf(s.grow[g.buddy] || 0) === 3 && !g.stageUp;
    box.textContent = ''; box.hidden = false;
    var h = box.appendChild(el('p', 'rx-x')); h.appendChild(el('b', null, '+' + r.exp)); h.appendChild(el('span', null, 'EXP'));
    var bar = box.appendChild(barOf(into / s.box)), i = bar.firstChild;
    if (i.animate && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) i.animate(g.boxes ? [{ transform: 'scaleX(' + g.from + ')' }, { transform: 'scaleX(1)', offset: .6 }, { transform: 'scaleX(0)', offset: .61 }, { transform: i.style.transform }] : [{ transform: 'scaleX(' + g.from + ')' }, { transform: i.style.transform }], { duration: g.boxes ? 1100 : 700, easing: 'cubic-bezier(.22,1,.36,1)' });
    box.appendChild(el('p', null, (g.boxes ? 'ได้ ' + g.boxes + ' กล่อง ' : '') + 'อีก ' + (s.box - into) + ' EXP ได้กล่อง' + (g.boxes ? 'ถัดไป' : '')));
    var more = [];
    if (!r.exp) more.push(r.restX <= .1 ? 'วันนี้ฝึกเยอะแล้ว พักก่อนได้' : r.speed < .2 || r.pace < .3 ? 'ชุดนี้ทำเร็วกว่าที่อ่านทัน ช้าลงแล้ว EXP จะขึ้น' : 'รอบนี้ยังไม่ได้ EXP ดูคำอธิบายข้อที่ผิด แล้วกลับมาแก้วันอื่นได้');
    if (g.stageUp) more.push('คู่หูเลื่อนเป็น' + ['', '', 'มือโปร', 'รุ่นพิเศษ'][g.stageUp] + 'แล้ว');
    else if (grown) more.push('คู่หูโตเต็มที่แล้ว เลือกตัวใหม่มาฝึกต่อได้');
    else if (g.buddy && r.exp) more.push(g.buddyExp >= .5 ? 'คู่หูโตขึ้น ' + Math.round(g.buddyExp) + ' EXP' : 'คู่หูตัวนี้โตเมื่อฝึก' + th);
    if (g.levels) more.push('เลเวลขึ้น ได้ ' + g.levels * R.CONFIG.level.stars + ' ดาว');
    if (g.week) more.push('ฝึกครบ ' + R.CONFIG.week.days + ' วันในสัปดาห์นี้ ได้ ' + R.CONFIG.week.stars + ' ดาว');
    more.forEach(function (t) { box.appendChild(el('p', 'rx-m', t)); });
    var b = box.appendChild(btn('btn block' + (n ? '' : ' ghost'), n ? 'เปิดกล่อง (' + n + ')' : 'ดูของสะสม', function () { openBox(w, n ? 'box' : 'room', b); }));
    var d = box.appendChild(el('details')), ul; d.appendChild(el('summary', null, 'EXP มาจากไหน')); ul = d.appendChild(el('ul'));
    r.lines.filter(function (l) { return l.v || l.id === 'effort' || l.id === 'correct'; }).forEach(function (l) {
      var x = why(l, r), li = ul.appendChild(el('li')); li.appendChild(el('span', null, x[0])); li.appendChild(el('b', null, (l.v < 0 ? '−' : '+') + Math.abs(l.v))); if (x[1]) li.appendChild(el('small', null, x[1]));
    });
  }
  function drill(w) { return listed() && cached(keyOf(w)) ? ' และไม่นับ EXP' : ''; }

  /* ---------- เปิดหน้าต่าง ---------- */
  var loads = {}, opened = false, closing = null;
  function need(src) {
    return loads[src] || (loads[src] = new Promise(function (ok, no) {
      var s = document.createElement('script'); s.src = src; s.async = false; s.onload = ok; s.onerror = function () { delete loads[src]; s.remove(); no(new Error('load')); }; document.head.appendChild(s);
    }));
  }
  function openBox(w, tab, from) {
    if (opened || from && from.getAttribute('aria-busy')) return; if (from) from.setAttribute('aria-busy', 'true');
    var k = keyOf(w);
    function free() { if (from) from.removeAttribute('aria-busy'); }
    Promise.all(['rules', 'art', 'ui'].map(function (f) { return need('js/rexbox-' + f + '.js?v=' + VER[f]); })).then(function () {
      return window.RexUI.open({ who: w, key: k, tab: tab, css: 'css/rexbox.css?v=' + VER.css, cached: cached(k), home: document.body.getAttribute('data-page') === 'home',
        call: function (op, extra) { return call(w, op, extra); }, put: function (o) { put(k, o); }, pend: function (v) { return pend(k, v); },
        close: shut, closed: function () { opened = false; if ($('rx-home')) paintHome(); var b = from && from.isConnected ? from : document.querySelector('#rx-home .rx-b'); if (b) b.focus({ preventScroll: true }); } });
    }).then(function () { free(); opened = true; history.pushState({ rx: 1 }, ''); }, function () { free(); if (from) { var t = from.querySelector('b') || from; t.textContent = 'เปิดไม่ได้ตอนนี้ ลองอีกครั้ง'; } });
  }
  // ปุ่มย้อนกลับของมือถือปิดหน้าต่าง ไม่ออกจากหน้า
  function shut(then) { closing = then || null; if (history.state && history.state.rx) history.back(); else done(); }
  function done() { if (opened) window.RexUI.hide(); var f = closing; closing = null; if (f) f(); }
  window.addEventListener('popstate', function () { if (!opened) return; if (!closing && window.RexUI.back()) { history.pushState({ rx: 1 }, ''); return; } done(); });
  if (history.state && history.state.rx) history.replaceState(null, '');
  window.addEventListener('resize', function () { if ($('rx-home') && !$('rx-home').hidden) place(); });
  window.addEventListener('storage', function (e) { if (e.key === CACHE) { if ($('rx-home') && !opened) paintHome(); } }); // อีกแท็บเปิดกล่องไป ตัวเลขตามทัน

  window.rexBox = { on: true, home: home, result: result, drill: drill };
})();
