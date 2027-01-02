/**
 * กล่อง Rex — หลังบ้านของระบบสะสม (ไฟล์ที่ 2 ของ Apps Script โปรเจกต์เดียวกับ Code.gs)
 * ต้องมีไฟล์คู่กัน: RexRules (สำเนา js/rexbox-rules.js) และ RexItems (สร้างด้วย team/build/rexbox-items.js)
 *
 * EXP คิดจากแถวในแท็บ Scores ที่ส่งเข้ามาแล้วเท่านั้น หน้าเว็บส่ง EXP มาเองไม่ได้ · ไม่แก้แท็บ Scores และไม่แตะ saveScore_
 * แท็บ RexLog  = 1 แถวต่อการส่งข้อสอบ 1 ครั้งที่คิด EXP แล้ว (คิดครั้งเดียว ปรับกติกาทีหลังของเดิมไม่เปลี่ยน)
 * แท็บ RexBox  = ของสะสมของนักเรียน คนละ 1 แถว (JSON) และแถว "_ห้อง" เก็บวันเริ่มกับผลรายสัปดาห์
 */
var REX_LOG = 'RexLog', REX_BOX = 'RexBox', REX_ROOM = '_ห้อง';
var REX_LOG_HEADERS = ['รหัสการส่ง', 'เวลาส่ง', 'รหัสนักเรียน', 'ชื่อเล่น', 'ชุดข้อสอบ', 'EXP', 'สัปดาห์', 'วัน', 'ตอบถูก', 'ตอบทั้งหมด', 'เร็วผิดปกติ'];
var REX_DAY = 86400000, REX_TZ = 7 * 3600000; // วันและสัปดาห์นับตามเวลาไทย

function rexDay_(t) { return Math.floor((t + REX_TZ) / REX_DAY); }
function rexWeek_(day) { return Math.floor((day + 3) / 7); } // 1 ม.ค. 1970 เป็นวันพฤหัส สัปดาห์เริ่มวันจันทร์

/* ---------------- ทางเข้า (จาก doPost) ---------------- */
// d = { action: 'rex', op: get|open|look|buy|crown, grade, nick, ... } ตอบสถานะล่าสุดของเด็กทุกครั้ง
function rex_(d) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    var ro = fillIds_().list, key = rosterKey_(d.grade, d.nick);
    var who = ro.filter(function (s) { return rosterKey_(s.grade, s.nick) === key; })[0];
    if (!who) return { ok: false, error: 'not-listed' };
    var db = rexSync_(ro), S = db.of(who.id), out = {};
    if (d.op === 'open') out = rexOpen_(S, d);
    else if (d.op === 'look') out = rexLook_(S, d.look);
    else if (d.op === 'buy') out = rexBuy_(S, d);
    else if (d.op === 'crown') out = rexCrown_(S, d);
    else if (d.op !== 'get') return { ok: false, error: 'unknown op' };
    if (d.op !== 'get' && !out.error) db.touch(who.id);
    db.save();
    if (out.error) return { ok: false, error: out.error, state: rexView_(db, who) };
    out.ok = true; out.state = rexView_(db, who); out.board = rexBoard_(db, ro, who.id);
    return out;
  } catch (err) {
    return { ok: false, error: String(err) };
  } finally { unlock_(lock); }
}

/* ---------------- แท็บเก็บข้อมูล ---------------- */
function rexSheet_(name, headers) {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), sh = ss.getSheetByName(name);
  if (!sh) { sh = ss.insertSheet(name); sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold'); sh.setFrozenRows(1); }
  return sh;
}
function rexNew_() {
  return { v: 1, exp: 0, boxes: 1, stars: 0, bag: RexRules.newBag(), grow: {}, buddy: '', frame: '', bg: '', title: '', dressed: false,
    kid: { skin: 1, hair: 0, hairc: 0, face: 0, glass: 0, wear: 'tee', color: 0, head: '', hand: '' },
    show: '', top: { inferno: 0, boulder: 0 }, rest: 0, awards: [], wk: { n: -1, paid: false }, prev: { right: 0, n: 0 }, slips: [], done: [] };
}
function rexDb_() {
  var sh = rexSheet_(REX_BOX, ['รหัสนักเรียน', 'ชื่อ (ดูอย่างเดียว)', 'ข้อมูล (JSON ระบบเขียนเอง ไม่ต้องแก้)']);
  var n = sh.getLastRow() - 1, rows = {}, data = {}, dirty = {}, names = {};
  if (n > 0) sh.getRange(2, 1, n, Math.max(3, sh.getLastColumn())).getValues().forEach(function (r, i) {
    var id = String(r[0]); if (!id) return; rows[id] = i + 2;
    var text = r.slice(2).join('');
    // อ่านไม่ออก = หยุดทั้งหมด ไม่เขียนทับของเด็กด้วยข้อมูลว่าง
    try { data[id] = JSON.parse(text); } catch (e) { throw new Error('rex-data ' + id); }
  });
  var last = n + 1;
  return {
    of: function (id) { if (!data[id]) data[id] = rexNew_(); return data[id]; },
    room: function () { return data[REX_ROOM]; },
    setRoom: function (v) { data[REX_ROOM] = v; dirty[REX_ROOM] = true; },
    name: function (id, t) { names[id] = t; },
    touch: function (id) { dirty[id] = true; },
    save: function () {
      Object.keys(dirty).forEach(function (id) {
        var text = JSON.stringify(data[id]), parts = [], i, row = rows[id] || (rows[id] = ++last), w = Math.max(3, sh.getLastColumn());
        for (i = 0; i < text.length; i += CHUNK) parts.push("'" + text.slice(i, i + CHUNK));
        while (parts.length < w - 2) parts.push('');
        ensureRows_(sh, row);
        sh.getRange(row, 1, 1, 2 + parts.length).setValues([["'" + id, clean_(names[id] || '')].concat(parts)]);
      });
      dirty = {};
      if (this.add.length) { var lg = rexSheet_(REX_LOG, REX_LOG_HEADERS), at = lg.getLastRow() + 1; ensureRows_(lg, at + this.add.length); lg.getRange(at, 1, this.add.length, REX_LOG_HEADERS.length).setValues(this.add); this.add = []; }
    },
    add: [], log: [], week: 0, day: 0
  };
}

/* ---------------- คิด EXP จากคะแนนที่ยังไม่ได้คิด แล้วปิดสัปดาห์ที่จบแล้ว ---------------- */
function rexSync_(ro) {
  var db = rexDb_(), now = Date.now(), room = db.room(), sh = rexSheet_(REX_LOG, REX_LOG_HEADERS), seen = {}, idOf = {}, grade = {};
  ro.forEach(function (s) { idOf[rosterKey_(s.grade, s.nick)] = s.id; grade[s.id] = ROSTER_GRADES.indexOf(s.grade) + 6; db.name(s.id, s.grade + ' ' + s.nick); });
  if (!room) { // ครั้งแรกที่มีคนเปิด: เริ่มนับตั้งแต่เช้าวันนี้ คะแนนก่อนหน้านี้ไม่คิด EXP
    var d0 = rexDay_(now); room = { start: d0 * REX_DAY - REX_TZ, week0: rexWeek_(d0), closed: rexWeek_(d0) - 1, results: [] }; db.setRoom(room);
  }
  db.day = rexDay_(now); db.week = rexWeek_(db.day);
  var n = sh.getLastRow() - 1;
  if (n > 0) db.log = sh.getRange(2, 1, n, REX_LOG_HEADERS.length).getValues().map(function (r) {
    return { sid: String(r[0]), at: +new Date(r[1]), id: String(r[2]), exp: Number(r[5]) || 0, week: Number(r[6]), day: Number(r[7]), right: Number(r[8]) || 0, n: Number(r[9]) || 0, fast: !!r[10] };
  });
  db.log.forEach(function (x) { seen[x.sid] = x.at || true; });

  var score = getSheet_(), m = score.getLastRow() - 1, all = [], fresh = false;
  if (m > 0) score.getRange(2, 1, m, HEADERS.length).getValues().forEach(function (r) {
    var at = +new Date(r[0]), id = idOf[rosterKey_(r[1], r[2])], sid = String(r[9]);
    if (!sid || !id || !(at >= room.start) || r[11]) return; // ไม่อยู่ในรายชื่อ ก่อนวันเริ่ม หรือถูกซ่อน
    at = seen[sid] > 1 ? seen[sid] : Math.min(at, now); // นาฬิกาเครื่องเด็กเร็วเกินจริง: ใช้เวลาที่คิด EXP ไว้แล้ว ไม่เลื่อนเป็นตอนนี้ทุกครั้ง
    if (!seen[sid]) fresh = true;
    all.push({ sid: sid, at: at, id: id, nick: String(r[2]), exam: String(r[3]), part: String(r[4]), secs: rexSecs_(r[7]), items: rexItems_(r[8]) });
  });
  if (fresh) {
    all.sort(function (a, b) { return a.at - b.at; });
    var hist = {}, lastAt = {}, add = [];
    all.forEach(function (x) {
      var h = hist[x.id] || (hist[x.id] = {}), day = rexDay_(x.at);
      if (!seen[x.sid]) { var row = rexGain_(db, x, h, day, lastAt[x.id], grade[x.id]); if (row) { add.push(row); seen[x.sid] = true; } }
      x.items.forEach(function (i) { if (i.ok !== null) RexRules.remember(h, i.q, i.ok, day); });
      lastAt[x.id] = x.at;
    });
    db.add = add; // เขียนพร้อมสถานะใน save() กัน EXP หายหรือได้ซ้ำถ้าหยุดกลางทาง
  }
  while (room.closed < db.week - 1) { room.closed++; rexClose_(db, ro, room, room.closed); db.setRoom(room); }
  return db;
}
function rexSecs_(v) { // "12:05 (ขอเพิ่ม +5 นาที)" → วินาที
  var t = /(\d+):(\d\d)/.exec(String(v)); return t ? t[1] * 60 + +t[2] : 0;
}
// "1:A #p6-voc-0001 ✓ | 2:- #p6-voc-0002 ✗" → [{ q: รหัสข้อ, ok: true/false/null (ไม่ตอบหรือครูตรวจ) }]
function rexItems_(v) {
  var out = [];
  String(v).split(' | ').forEach(function (t) {
    var m = /^\d+:(.*) #(\S+) ([✓✗✎])$/.exec(t.trim()); if (!m || m[3] === '✎') return;
    out.push({ q: m[2], ok: m[1] === '-' ? null : m[3] === '✓' });
  });
  return out;
}
// คิด EXP ของการส่ง 1 ครั้ง ใส่ในสถานะของเด็ก คืนแถวสำหรับ RexLog
function rexGain_(db, x, h, day, lastAt, grade) {
  if (!x.items.length || !x.secs) return null; // แถวที่ไม่มีรหัสข้อ คิดไม่ได้
  var R = RexRules, C = R.CONFIG, S = db.of(x.id), week = rexWeek_(day), setGrade = 0, today = 0, items, old = S.slips.filter(function (g) { return g.sid === x.sid; })[0];
  // EXP เข้าสถานะแล้วแต่แถวใน RexLog หาย (เขียนไม่ครบ): เติมแถวคืน ไม่บวกซ้ำ
  if (old) return rexRow_(db, x, old.res, week, day);
  items = x.items.map(function (i) {
    var t = REX_ITEMS[i.q.replace(/-\d+$/, '')] || [rexPart_(x.part), grade, 15, 8]; // ข้อที่ครูเพิ่มเองไม่มีในตาราง ใช้ค่ากลาง
    setGrade = Math.max(setGrade, t[1]);
    return { sec: R.itemSec(t[0], t[1], t[2], t[3]), part: t[0], ok: i.ok, hist: h[i.q] };
  });
  db.log.forEach(function (l) { if (l.id === x.id && l.day === day) today += l.exp; });
  var res = R.score({ items: items, usedSec: x.secs, gapSec: lastAt ? (x.at - lastAt) / 1000 : undefined, day: day, playerGrade: grade, setGrade: setGrade, full: x.part === 'ข้อสอบเต็มชุด', todayExp: today,
    recent: R.recentOf(db.log.filter(function (l) { return l.id === x.id; }).sort(function (a, b) { return a.at - b.at; })) }); // ความแม่นช่วงหลัง ใช้แยกคนตั้งใจกับคนเดา
  var b0 = Math.floor(S.exp / C.box), l0 = R.levelOf(S.exp).level;
  var g = { sid: x.sid, at: x.at, name: x.exam, res: res, from: S.exp % C.box / C.box, boxes: 0, levels: 0, buddy: '', buddyExp: 0, stageUp: 0, week: false };
  S.exp += res.exp;
  g.boxes = Math.floor(S.exp / C.box) - b0; S.boxes += g.boxes;
  g.levels = R.levelOf(S.exp).level - l0; S.stars += g.levels * C.level.stars;
  if (S.buddy) {
    var s0 = R.stageOf(S.grow[S.buddy] || 0); g.buddy = S.buddy; g.buddyExp = R.buddyExp(S.buddy, res);
    S.grow[S.buddy] = (S.grow[S.buddy] || 0) + g.buddyExp; if (R.stageOf(S.grow[S.buddy]) > s0) g.stageUp = R.stageOf(S.grow[S.buddy]);
  }
  var row = rexRow_(db, x, res, week, day);
  if (S.wk.n !== week) S.wk = { n: week, paid: false };
  if (!S.wk.paid && rexSum_(db, x.id, week).days.length >= C.week.days) { S.wk.paid = true; S.stars += C.week.stars; g.week = true; }
  S.slips.push(g); S.slips = S.slips.slice(-3);
  db.touch(x.id);
  return row;
}
function rexRow_(db, x, res, week, day) {
  var fast = RexRules.isFast(res);
  db.log.push({ sid: x.sid, at: x.at, id: x.id, exp: res.exp, week: week, day: day, right: res.right, n: res.n, fast: fast });
  return [x.sid, new Date(x.at), "'" + x.id, clean_(x.nick), clean_(x.exam), res.exp, week, day, res.right, res.n, fast ? 'ใช่' : ''];
}
function rexPart_(th) { // ชื่อพาร์ตในชีต → รหัสพาร์ต (ใช้เฉพาะข้อที่ไม่มีในตาราง)
  var p = { 'Cloze Test': 'cloze', 'Error Identification': 'error', 'Reading Comprehension': 'reading', 'Question–Response': 'question-response' }[th];
  return p || String(th).toLowerCase().replace(/ /g, '-');
}

/* ---------------- สัปดาห์ ---------------- */
function rexSum_(db, id, week) { // ผลรวมของเด็กคนหนึ่งในสัปดาห์ · days = วันที่ 0 (จันทร์) ถึง 6
  var byDay = {}, o = { id: id, exp: 0, days: [], right: 0, n: 0, fast: 0 }, min = RexRules.CONFIG.week.minExp;
  db.log.forEach(function (l) { if (l.id !== id || l.week !== week) return; o.exp += l.exp; o.right += l.right; o.n += l.n; if (l.fast) o.fast++; byDay[l.day] = (byDay[l.day] || 0) + l.exp; });
  Object.keys(byDay).forEach(function (d) { if (byDay[d] >= min) o.days.push((+d + 3) % 7); });
  return o;
}
function rexStanding_(db, ro, week) {
  return ro.map(function (s) {
    var o = rexSum_(db, s.id, week), S = db.of(s.id), right = 0, n = 0;
    db.log.forEach(function (l) { if (l.id === s.id && l.week < week) { right += l.right; n += l.n; } });
    o.dayList = o.days; o.days = o.days.length; o.prevAcc = n ? right / n : 0; o.prevN = n;
    o.restUntil = S.rest || 0; // ตุ๊กตาที่ได้แล้วแต่ยังไม่ได้กดเลือกก็นับ
    o.figs = RexRules.SSS.filter(function (x) { return S.top[x]; }).length + S.awards.filter(function (a) { return a.t === 'figure'; }).length;
    return o;
  });
}
function rexClose_(db, ro, room, week) { // จบสัปดาห์: มอบรางวัลเอง เด็กกดเลือกตัวตอนเปิดเว็บครั้งต่อไป
  var R = RexRules, rk = R.rankWeek(rexStanding_(db, ro, week)), a = R.awardWeek(rk, week);
  ['figure', 'star'].forEach(function (t) {
    var p = a[t]; if (!p) return;
    var S = db.of(p.id); S.awards.push({ t: t, week: week, rank: rk.indexOf(p) + 1, exp: Math.round(p.exp) });
    if (t === 'figure') S.rest = week + 1 + R.CONFIG.champ.rest;
    db.touch(p.id);
  });
  if (!rk.length) return;
  room.results.push({ week: week, figure: a.figure ? a.figure.id : '', star: a.star ? a.star.id : '',
    list: rk.slice(0, R.CONFIG.champ.top).map(function (p) { return { id: p.id, exp: Math.round(p.exp), days: p.days, right: p.right, n: p.n, flags: R.flagsOf(p) }; }) });
  room.results = room.results.slice(-20);
}

/* ---------------- สิ่งที่เด็กกด ---------------- */
// req = รหัสคำขอ เน็ตหลุดแล้วหน้าเว็บส่งซ้ำ จะได้ผลเดิม ไม่เสียกล่องหรือดาวสองครั้ง
function rexOnce_(S, req) { return req ? S.done.filter(function (x) { return x[0] === req; })[0] : null; }
function rexMark_(S, req, v) { if (req) { S.done.push([req, v]); S.done = S.done.slice(-10); } }
function rexReq_(d) { return String(d.req || '').slice(0, 40); }
function rexOpen_(S, d) {
  var req = rexReq_(d), old = rexOnce_(S, req);
  if (old) return { got: old[1] };
  if (!(S.boxes > 0)) return { error: 'no-box' };
  S.boxes--;
  var got = RexRules.open(S.bag, Math.random);
  S.stars += got.stars;
  if (got.kind === 'figure' && !S.buddy) S.buddy = got.id; // ตัวแรกเป็นคู่หูให้เลย
  rexMark_(S, req, got);
  return { got: got };
}
function rexBuy_(S, d) {
  var req = rexReq_(d), it = RexRules.item(String(d.id || ''));
  if (rexOnce_(S, req)) return { bought: d.id };
  if (!it || S.bag.own[it.id]) return { error: 'cannot-buy' };
  var price = RexRules.tier(it.tier).price;
  if (S.stars < price) return { error: 'no-stars' };
  S.stars -= price; S.bag.own[it.id] = 1;
  if (it.kind === 'figure' && !S.buddy) S.buddy = it.id;
  rexMark_(S, req, 1);
  return { bought: it.id };
}
function rexCrown_(S, d) { // รับรางวัลที่ 1 ของสัปดาห์
  var req = rexReq_(d), id = String(d.id || ''), R = RexRules;
  if (rexOnce_(S, req)) return { crowned: id };
  var w = S.awards[0]; if (!w || R.SSS.indexOf(id) < 0) return { error: 'no-award' };
  var own = R.SSS.filter(function (x) { return S.top[x]; }), miss = R.SSS.filter(function (x) { return !S.top[x]; });
  var ok = w.t === 'star' ? (own.length ? own : R.SSS) : (miss.length ? miss : R.SSS);
  if (ok.indexOf(id) < 0) return { error: 'no-award' };
  var first = !S.top[id]; S.awards.shift(); S.top[id]++; if (first) S.show = id;
  rexMark_(S, req, 1);
  return { crowned: id };
}
// แต่งโปรไฟล์: รับเฉพาะค่าที่รู้จักและของที่มีจริง
function rexLook_(S, k) {
  if (!k || typeof k !== 'object') return { error: 'bad request' };
  var R = RexRules, kid = k.kid || {};
  function own(id, kind) { var it = R.item(String(id)); return !!it && it.kind === kind && !!S.bag.own[it.id]; }
  var MAX = { skin: 6, hair: 9, hairc: 7, face: 5, glass: 4, color: 7 }; // จำนวนแบบใน js/rexbox-art.js
  Object.keys(MAX).forEach(function (x) { var v = Number(kid[x]); if (kid[x] != null && v >= 0 && v < MAX[x] && v % 1 === 0) S.kid[x] = v; });
  ['wear', 'head', 'hand'].forEach(function (x) {
    if (typeof kid[x] !== 'string') return; var v = kid[x];
    if (/^we-/.test(v) ? own(v, 'wear') : /^[a-z]{0,12}$/.test(v)) S.kid[x] = v;
  });
  ['frame', 'bg', 'title'].forEach(function (x) { if (k[x] === '' || (k[x] && own(k[x], x))) S[x] = k[x]; });
  if (k.buddy && own(k.buddy, 'figure')) S.buddy = k.buddy;
  if (k.show === '' || (R.SSS.indexOf(k.show) >= 0 && S.top[k.show])) S.show = k.show;
  S.dressed = true;
  return {};
}

/* ---------------- ข้อมูลที่ส่งกลับ ---------------- */
function rexView_(db, who) {
  var S = db.of(who.id), w = rexSum_(db, who.id, db.week), o = JSON.parse(JSON.stringify(S)), w0 = db.room().week0, today = 0;
  db.log.forEach(function (l) { if (l.id === who.id && l.day === db.day) today += l.exp; });
  delete o.done; delete o.wk;
  o.grade = ROSTER_GRADES.indexOf(who.grade) + 6; o.today = today; o.box = RexRules.CONFIG.box;
  o.week = { n: db.week - w0, days: w.days, exp: w.exp, right: w.right, done: w.n, paid: S.wk.n === db.week && S.wk.paid };
  // สัปดาห์ก่อนของตัวเอง ไว้สรุปให้เด็กเห็นตอนต้นสัปดาห์
  var l1 = rexSum_(db, who.id, db.week - 1), l2 = rexSum_(db, who.id, db.week - 2);
  o.lastWeek = l1.exp ? { exp: l1.exp, days: l1.days.length, done: l1.n, right: l1.right, before: l2.exp } : null;
  o.awards.forEach(function (a) { a.week -= w0; });
  return o;
}
function rexFace_(S) { return { kid: S.kid, show: S.show, title: S.title, buddy: S.buddy }; }
// เด็กเห็นเฉพาะ 3 อันดับแรก กับอันดับของตัวเอง ไม่ส่งข้อมูลคนอื่นไป
function rexBoard_(db, ro, meId) {
  var rk = RexRules.rankWeek(rexStanding_(db, ro, db.week)), T = RexRules.CONFIG.champ.top, at = -1, by = {}, last = db.room().results.slice(-1)[0];
  ro.forEach(function (s) { by[s.id] = s; });
  rk.forEach(function (p, i) { if (p.id === meId) at = i; });
  function card(p, i) { return { pos: i + 1, me: p.id === meId, nick: by[p.id].nick, grade: by[p.id].grade, exp: Math.round(p.exp), days: p.days, face: rexFace_(db.of(p.id)) }; }
  var win = last && by[last.list[0].id];
  return { top: rk.slice(0, T).map(card), own: at >= T ? card(rk[at], at) : null, last: win ? { week: last.week - db.room().week0, nick: win.nick } : null };
}
// ห้องพักครู (ผ่านรหัสครูแล้ว): ความคืบหน้าทุกคน กระดานสัปดาห์นี้ และผลย้อนหลังพร้อมจุดผิดสังเกต
function rexTeacher_() {
  var ro = fillIds_().list; if (!ro.length) return { ok: true, list: [], results: [] };
  var db = rexSync_(ro), by = {}, w0 = db.room().week0, R = RexRules; ro.forEach(function (s) { by[s.id] = s; });
  function nick(id) { return by[id] ? by[id].grade + ' ' + by[id].nick : 'ไม่อยู่ในรายชื่อแล้ว'; }
  db.save();
  return { ok: true, week: db.week - w0,
    list: rexStanding_(db, ro, db.week).map(function (p) {
      var S = db.of(p.id);
      return { nick: by[p.id].nick, grade: by[p.id].grade, exp: p.exp, days: p.days, right: p.right, n: p.n, flags: R.flagsOf(p), total: S.exp, level: R.levelOf(S.exp).level, boxes: S.boxes, opened: S.bag.opened,
        figs: R.ITEMS.filter(function (i) { return i.kind === 'figure' && S.bag.own[i.id]; }).length, top: S.top, face: rexFace_(S) };
    }).sort(function (a, b) { return b.exp - a.exp; }),
    results: db.room().results.slice().reverse().map(function (r) {
      return { week: r.week - w0, figure: r.figure && nick(r.figure), star: r.star && nick(r.star), list: r.list.map(function (p) { return { nick: nick(p.id), exp: p.exp, days: p.days, right: p.right, n: p.n, flags: p.flags }; }) };
    }) };
}
