/* api.js — โค้ดส่งคะแนนทั้งหมดอยู่ในไฟล์นี้ไฟล์เดียว
   ตอนย้ายไป Supabase ให้แก้แค่ฟังก์ชัน postScore() ข้างล่าง */
(function () {
  'use strict';

  // วาง URL ของ Apps Script Web App ตรงนี้ (ลงท้ายด้วย /exec)
  // ถ้าเว้นว่าง เว็บจะทำงานแบบโหมดทดลอง ไม่ส่งคะแนนจริง
  var SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbyag6XmGfKVjoy9tesZcuUGTYlRDhTI-TqmkAT4GCKANrH6O5TkQzN4BOHljueqcYux/exec';

  var QUEUE_KEY = 'exam.pendingScores';

  // เครื่องที่เก็บข้อมูลไม่ได้ (พื้นที่เต็ม หรือเบราว์เซอร์ปิดไว้): ถือคิวไว้ในหน้านี้แทน กดส่งซ้ำได้จนกว่าจะปิดหน้า
  var held = null;
  function readQueue() {
    if (held) return held.slice();
    try { var q = JSON.parse(localStorage.getItem(QUEUE_KEY) || '[]'); return Array.isArray(q) ? q : []; } catch (e) { return []; }
  }
  // คืน true ถ้าเก็บลงเครื่องได้จริง
  function writeQueue(q) {
    try { localStorage.setItem(QUEUE_KEY, JSON.stringify(q)); held = null; return true; } catch (e) { held = q; return false; }
  }

  function dropFromQueue(id) {
    writeQueue(readQueue().filter(function (r) { return r.id !== id; }));
  }

  // ส่งข้อมูล 1 ครั้งไปยังหลังบ้าน
  function postScore(record) {
    // text/plain เพื่อไม่ให้เบราว์เซอร์ส่ง preflight (Apps Script ไม่รองรับ)
    return fetch(SCRIPT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(record)
    }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function (res) {
      if (!res || !res.ok) throw new Error((res && res.error) || 'server error');
      return res;
    });
  }

  /**
   * saveScore(payload)
   * payload = { grade, nick, exam, timeUsed,
   *             parts: [{ part, score, total, answers }] }
   * ได้ 1 แถวใน Sheet ต่อ 1 พาร์ต
   * เก็บลงคิวในเครื่องก่อนส่งเสมอ ส่งสำเร็จแล้วค่อยเอาออก
   * เด็กกดกลับหน้าหลักระหว่างกำลังส่ง คะแนนจึงไม่หาย (หลังบ้านกันซ้ำด้วยรหัสการส่ง)
   * ส่งไม่สำเร็จ: ยังอยู่ในคิว แล้ว reject เพื่อให้หน้าเว็บแจ้งเด็ก
   */
  function saveScore(payload) {
    var record = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
      sentAt: new Date().toISOString(),
      grade: payload.grade, nick: payload.nick,
      exam: payload.exam, timeUsed: payload.timeUsed,
      parts: payload.parts
    };
    if (!SCRIPT_URL) {
      console.log('[saveScore] โหมดทดลอง ข้อมูลที่จะส่ง:', record);
      return Promise.resolve({ ok: true, demo: true });
    }
    var q = readQueue(); q.push(record); var kept = writeQueue(q);
    return postScore(record).then(function (res) { dropFromQueue(record.id); return res; }, function (e) { e.kept = kept; throw e; });
  }

  // ลองส่งคะแนนที่ค้างอยู่ในเครื่องอีกครั้ง คืนค่าจำนวนที่ยังค้าง
  function retryPendingScores() {
    var q = readQueue();
    if (!q.length || !SCRIPT_URL) return Promise.resolve(q.length);
    return Promise.all(q.map(function (rec) {
      return postScore(rec).then(function () { dropFromQueue(rec.id); }, function () { /* ยังอยู่ในคิว */ });
    })).then(function () { return readQueue().length; });
  }

  // ข้อมูลสาธารณะจากหลังบ้าน: รายชื่อนักเรียน + โจทย์ที่ครูแก้/ซ่อน/เพิ่ม
  // ถ้าโหลดไม่ได้ภายใน 5 วินาที เว็บยังใช้งานได้ด้วยโจทย์จากไฟล์ JSON ตามปกติ
  var publicCache = null, publicNow = null;
  // ข้อมูลสาธารณะจากห้องพักครู (โจทย์ที่ครูแก้/เพิ่ม, รายชื่อ, ประกาศ)
  // Apps Script ตื่นช้าได้ถึง ~10 วินาที จึงรอนานขึ้น และจำชุดล่าสุดไว้ใช้สำรอง
  var PUB_KEY = 'pub.cache';
  function getPublic() {
    if (!SCRIPT_URL) return Promise.resolve({ roster: [], edits: {} });
    if (publicCache) return publicCache;
    var saved = null;
    try { saved = JSON.parse(localStorage.getItem(PUB_KEY) || 'null'); } catch (e) { saved = null; }
    var timeout = new Promise(function (resolve) { setTimeout(function () { resolve(null); }, 15000); });
    var req = fetch(SCRIPT_URL + '?action=public', { cache: 'no-cache' })
      .then(function (r) { return r.json(); })
      .then(function (d) { return d && d.ok && d.edits ? d : null; })
      .catch(function () { return null; });
    publicCache = Promise.race([req, timeout]).then(function (d) {
      if (d) { try { localStorage.setItem(PUB_KEY, JSON.stringify(d)); } catch (e) { /* ignore */ } return (publicNow = d); }
      publicCache = null; // ครั้งหน้าลองใหม่
      return saved || { failed: true, roster: [], edits: {} };
    });
    return publicCache;
  }
  // ข้อมูลสาธารณะเท่าที่มีตอนนี้ ไม่ต้องรอเน็ต (null = ยังไม่เคยโหลดได้ในเครื่องนี้)
  function peekPublic() {
    if (publicNow) return publicNow;
    try { return JSON.parse(localStorage.getItem(PUB_KEY) || 'null'); } catch (e) { return null; }
  }

  // ห้องพักครู: ทุกคำขอต้องแนบรหัสครู
  function officeCall(pin, op, extra) {
    var body = { action: 'office', pin: pin, op: op };
    for (var k in extra || {}) body[k] = extra[k];
    return fetch(SCRIPT_URL, {
      method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body)
    }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (res) { if (!res || !res.ok) throw new Error((res && res.error) || 'server error'); return res; });
  }

  /* กล่อง Rex: ทุกคำขอของระบบสะสมผ่านที่นี่ที่เดียว แยกจากการส่งคะแนนทั้งหมด (EXP คิดที่หลังบ้านจากคะแนนที่ส่งแล้ว) */
  function rexCall(op, extra) {
    var body = { action: 'rex', op: op }, stop = window.AbortController ? new AbortController() : null, t;
    for (var k in extra || {}) body[k] = extra[k];
    if (!SCRIPT_URL) return Promise.reject(new Error('no backend'));
    if (stop) t = setTimeout(function () { stop.abort(); }, 25000);
    return fetch(SCRIPT_URL, {
      method: 'POST', keepalive: op === 'look', signal: stop ? stop.signal : undefined, headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body)
    }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (res) { clearTimeout(t); if (!res || !res.ok) { var e = new Error((res && res.error) || 'server error'); e.state = res && res.state; throw e; } return res; },
        function (e) { clearTimeout(t); throw e; });
  }

  /* ดูสด: ส่งความคืบหน้าระหว่างสอบให้ห้องพักครู แยกจากการส่งคะแนนทั้งหมด
     ส่งไม่ได้ก็เงียบไว้ ไม่เก็บคิว ไม่เตือนเด็ก และไม่กระทบคำตอบหรือคะแนน
     build() คืนข้อมูลล่าสุด · เรียก tick() ทุกวินาที · เรียก done() ตอนส่งข้อสอบ */
  var LIVE_GAP = 3000, LIVE_BEAT = 30000, LIVE_REST = 300000; // มีอะไรเปลี่ยน / ไม่มีอะไรเปลี่ยน / หลังบ้านยังไม่รองรับ
  function liveExam(build) {
    var run = Date.now().toString(36) + Math.random().toString(36).slice(2, 8), seq = 0, last = '', sentAt = 0, waitTill = 0, busyTill = 0, over = false, tries = 3, gone = false;
    function mark(d) { return [d.cur, d.curId, d.limit, d.answers, d.words].join('~'); }
    function post(d) {
      var mine = ++seq, now = Date.now();
      d.action = 'live'; d.run = run; d.seq = mine;
      last = mark(d); sentAt = now; busyTill = now + 25000; // ค้างเกิน 25 วินาทีถือว่าหลุด ส่งใหม่ได้
      function rest(ms) { if (mine === seq) { busyTill = 0; waitTill = Date.now() + ms; } }
      try {
        fetch(SCRIPT_URL, { method: 'POST', keepalive: !!(d.done || d.away), headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(d) })
          .then(function (r) { return r.json(); })
          .then(function (res) {
            if (res && res.live) { rest(0); return; }
            // ชื่อไม่อยู่ในรายชื่อ หรือหลังบ้านรุ่นเก่า: พักยาว · ผิดพลาดชั่วคราว: ลองใหม่เร็วกว่า
            if (res && (res.live === false || /bad payload/.test(res.error))) { tries = 0; rest(LIVE_REST); return; }
            fail(d, rest);
          }, function () { fail(d, rest); });
      } catch (e) { fail(d, rest); }
    }
    // แจ้ง "ส่งแล้ว" ไม่ถึง: ลองอีกไม่เกิน 3 ครั้ง ระหว่างเด็กยังเปิดหน้าผลคะแนนอยู่
    function fail(d, rest) { rest(d.away ? 0 : LIVE_BEAT); if (d.done && tries-- > 0) setTimeout(function () { post(d); }, 8000); }
    return {
      tick: function () {
        var now = Date.now();
        if (!SCRIPT_URL || over || gone || now < busyTill || now < waitTill || now - sentAt < LIVE_GAP) return;
        var d = build();
        if (now - sentAt >= LIVE_BEAT || mark(d) !== last) post(d);
      },
      // ออกจากหน้าสอบ: แจ้งครั้งเดียวแล้วหยุดส่ง ครูจึงเห็นว่าออกไปนานเท่าไร · กลับมา: tick() ครั้งถัดไปส่งทันที
      away: function (now) {
        if (!SCRIPT_URL || over || gone === now) return;
        gone = now; last = '';
        if (waitTill - Date.now() > LIVE_BEAT) return; // หลังบ้านไม่รับอยู่แล้ว ไม่ต้องส่ง
        waitTill = 0;
        if (gone) { var d = build(); d.away = true; post(d); } else { busyTill = 0; sentAt = 0; }
      },
      done: function () { if (!SCRIPT_URL || over) return; over = true; var d = build(); d.done = true; post(d); }
    };
  }

  window.examApi = { live: liveExam, hasBackend: !!SCRIPT_URL, getPublic: getPublic, peekPublic: peekPublic, office: officeCall, rex: rexCall };
  window.saveScore = saveScore;
  window.retryPendingScores = retryPendingScores;
})();
