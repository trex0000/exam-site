/* progress.js — ความก้าวหน้าของนักเรียน จำในเครื่องนี้เท่านั้น ไม่ส่งไปไหน
   exam.log = { "ชั้น|ชื่อ": { at, runs: [ผลแต่ละครั้ง], bad: { รหัสข้อ: [ชุด, จำนวนวันที่ตอบถูกแล้ว, วันที่ตอบถูกล่าสุด] } } }
   runs: { at, l: ชุด, s: ช่องเก็บ, n: ชื่อชุด, sc, mx, d: 1 ถ้าเป็นแบบฝึก, t: { "พาร์ต:topic": [ถูก, ทั้งหมด] } }
   ตรรกะล้วน ไม่แตะหน้าเว็บ ใช้ได้ทั้งเบราว์เซอร์ (window.examProgress) และ node (require) */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make; else root.examProgress = make(function () { return root.localStorage; });
})(typeof self !== 'undefined' ? self : this, function (storage) {
  'use strict';
  var KEY = 'exam.log', WHO_MAX = 20, RUN_MAX = 80, BAD_MAX = 400;
  var FEW = 5, RECENT = 10, WEAK = .7, CLEAR_DAYS = 2;

  function obj(x) { return x && typeof x === 'object' && !Array.isArray(x) ? x : {}; }
  function day(t) { var d = new Date(t); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  function keyOf(who) { return who.grade + '|' + who.nick; }
  function readAll() { try { return obj(JSON.parse(storage().getItem(KEY) || '{}')); } catch (e) { return {}; } }
  function read(who) {
    var r = who && who.nick && who.grade ? obj(readAll()[keyOf(who)]) : {}, bad = obj(r.bad), good = {};
    Object.keys(bad).forEach(function (id) { if (Array.isArray(bad[id]) && typeof bad[id][0] === 'string') good[id] = bad[id]; });
    return { runs: (Array.isArray(r.runs) ? r.runs : []).filter(function (x) { return x && x.mx > 0 && x.t && typeof x.t === 'object'; }), bad: good };
  }
  function write(who, r) {
    var all = readAll(), keep = {};
    all[keyOf(who)] = r;
    Object.keys(all).sort(function (a, b) { return (obj(all[b]).at || 0) - (obj(all[a]).at || 0); }).slice(0, WHO_MAX).forEach(function (k) { keep[k] = all[k]; });
    try { storage().setItem(KEY, JSON.stringify(keep)); return true; } catch (e) { return false; }
  }

  // บันทึกผล 1 ครั้ง · run = { level, slot, name, score, max, drill } · items = [{ id, part, topic, ok }] (ok เป็น null = ครูตรวจ ไม่นับ)
  // คืนผลครั้งก่อนของชุดเดียวกัน (null = ยังไม่มี)
  function add(who, run, items, now) {
    now = now || Date.now();
    var r = read(who), t = {}, today = day(now), prev = null;
    if (!run.max) return null;
    if (!run.drill) r.runs.forEach(function (x) { if (!x.d && x.l === run.level && x.s === run.slot) prev = x; });
    items.forEach(function (i) {
      if (typeof i.ok !== 'boolean') return;
      var k = i.part + ':' + (i.topic || ''), c = t[k] || (t[k] = [0, 0]), b = r.bad[i.id];
      c[1]++; if (i.ok) c[0]++;
      if (!i.ok) r.bad[i.id] = [run.level, 0, '', now];
      else if (b && b[2] !== today) { if (b[1] + 1 >= CLEAR_DAYS) delete r.bad[i.id]; else r.bad[i.id] = [b[0], b[1] + 1, today, b[3]]; }
    });
    r.runs.push({ at: now, l: run.level, s: run.slot, n: run.name, sc: run.score, mx: run.max, d: run.drill ? 1 : 0, t: t });
    r.runs = r.runs.slice(-RUN_MAX);
    var ids = Object.keys(r.bad);
    if (ids.length > BAD_MAX) ids.sort(function (a, b) { return (r.bad[b][3] || 0) - (r.bad[a][3] || 0); }).slice(BAD_MAX).forEach(function (id) { delete r.bad[id]; });
    write(who, { at: now, runs: r.runs, bad: r.bad });
    return prev && { score: prev.sc, total: prev.mx, at: prev.at };
  }

  // ข้อที่เคยผิดและยังต้องทบทวนวันนี้ { ชุด: [รหัสข้อ] } (ข้อที่ตอบถูกไปแล้ววันนี้ ค่อยทวนวันอื่น)
  function due(who, now) {
    var bad = read(who).bad, today = day(now || Date.now()), out = {};
    Object.keys(bad).forEach(function (id) { if (bad[id][2] !== today) (out[bad[id][0]] = out[bad[id][0]] || []).push(id); });
    return out;
  }
  // ตัดข้อที่ไม่มีในคลังแล้ว (ครูซ่อนหรือเอาออก) เด็กเปิดมาตอบไม่ได้ จึงไม่ควรค้างในรายการ
  function prune(who, level, ids) {
    var r = read(who), gone = Object.keys(r.bad).filter(function (id) { return r.bad[id][0] === level && ids.indexOf(id) < 0; });
    if (!gone.length) return;
    gone.forEach(function (id) { delete r.bad[id]; });
    write(who, { at: Date.now(), runs: r.runs, bad: r.bad });
  }
  function badCount(who) { return Object.keys(read(who).bad).length; }

  // สรุปรายหัวข้อ · groupOf(item) คืนหัวข้อจาก topics.json
  // rate = ผลช่วงหลัง (ราว 10 ข้อล่าสุด) · was = ผลก่อนหน้านั้น (null = ข้อมูลไม่พอเทียบ)
  function topics(who, groupOf) {
    var by = {}, list;
    read(who).runs.forEach(function (run) {
      var mine = {};
      Object.keys(run.t).forEach(function (k) {
        var c = run.t[k], at = k.indexOf(':'), g = Array.isArray(c) && groupOf({ part: k.slice(0, at), topic: k.slice(at + 1) });
        if (!g || !(c[1] > 0)) return;
        var x = by[g.id] || (by[g.id] = { id: g.id, name: g.name, th: g.th, level: '', runs: [] });
        var m = mine[g.id] || (mine[g.id] = [0, 0]); m[0] += c[0]; m[1] += c[1];
        if (!x.level || c[0] < c[1]) x.level = run.l; // ฝึกจากชุดล่าสุดที่ผิดหัวข้อนี้
      });
      Object.keys(mine).forEach(function (id) { by[id].runs.push(mine[id]); });
    });
    list = Object.keys(by).map(function (id) {
      var x = by[id], ok = 0, n = 0, ok0 = 0, n0 = 0;
      x.runs.slice().reverse().forEach(function (c) { if (n < RECENT) { ok += c[0]; n += c[1]; } else { ok0 += c[0]; n0 += c[1]; } });
      x.ok = ok; x.n = n; x.rate = ok / n; x.was = n0 >= FEW ? ok0 / n0 : null;
      x.state = n < FEW ? 'few' : x.rate < WEAK ? 'weak' : x.was != null && x.rate - x.was >= .15 ? 'better' : 'ok';
      delete x.runs;
      return x;
    });
    function pick(s, fn) { return list.filter(function (x) { return x.state === s; }).sort(fn); }
    return {
      weak: pick('weak', function (a, b) { return a.rate - b.rate || b.n - a.n; }),
      better: pick('better', function (a, b) { return (b.rate - b.was) - (a.rate - a.was); }),
      ok: pick('ok', function (a, b) { return a.rate - b.rate; }),
      few: pick('few', function (a, b) { return a.rate - b.rate || b.n - a.n; })
    };
  }

  return { add: add, due: due, prune: prune, badCount: badCount, topics: topics, read: read };
});
