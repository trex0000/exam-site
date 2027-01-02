/* rexbox-rules.js — ตัวเลขและสูตรทั้งหมดของกล่อง Rex (แก้สมดุลที่ CONFIG ที่เดียว)
   ตรรกะล้วน ไม่แตะหน้าเว็บ ใช้ได้ทั้งเบราว์เซอร์ (window.RexRules) และ node (require) */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make(); else root.RexRules = make();
})(this, function () {
  'use strict';

  var CONFIG = {
    /* ---- ค่าแรงรายข้อ = วินาทีที่ควรใช้ ---- */
    wpm: { 6: 80, 7: 85, 8: 90, 9: 100, 10: 100, 11: 110, 12: 120 }, // ความเร็วอ่านแบบทำข้อสอบ (คำต่อนาที) ตามชั้นของชุด
    think: {                                                          // เวลาคิดต่อข้อ (วินาที) นอกเหนือจากเวลาอ่าน
      'vocabulary': 30, 'grammar': 32, 'conversation': 28, 'cloze': 37, 'error': 35, 'reading': 35,
      'question-response': 25, 'text-completion': 38, 'paragraph-organization': 50
    },
    expPerMin: 7,                 // EXP ต่อ 1 นาทีของงาน ถ้าถูกทุกข้อ (ถูก 70% จะเหลือราว 5)

    /* ---- ความพยายามกับความถูกต้อง ---- */
    effort: 0.3, correct: 0.7, guess: 0.25,
    /* ส่วนความพยายามได้เมื่อแม่นกว่าการเดา ดูจากชุดนี้รวมกับราว look ข้อล่าสุดของเด็ก (ชุดสั้นชุดเดียวบอกไม่ได้ว่าเดาหรือตั้งใจ)
       ถูกถึง full = เต็ม, ต่ำกว่า none = 0 · เด็กใหม่ที่ยังไม่มีประวัติเริ่มด้วยความเชื่อใจเท่ากับเคยถูก 40% มา start ข้อ */
    care: { none: 0.27, full: 0.34, look: 120, start: 15, cap: 0.4, weight: 15 },

    /* ---- ข้อที่เคยทำ ---- */
    repeat: { rightToday: 0, fixedToday: 0.1, known: 0.2, knownMid: 0.6, midDays: 7, knownOld: 1, oldDays: 14, recovered: 1, wrongAgain: 0.5 },

    /* ---- ความเร็ว (เวลาที่ใช้ ÷ เวลาที่ควรใช้) ---- */
    speed: { goodAcc: 0.7, goodMin: 0.1, goodFull: 0.4, lowMin: 0.25, lowFull: 0.5, recoveredFull: 0.6 },

    /* ---- ชุดต่ำกว่าชั้นของเด็กกี่ชั้น (0, 1, 2, 3 ขึ้นไป) ---- */
    below: [1, 1, 0.6, 0.3],
    fullBonus: 0.1, fullMinPace: 0.5, fullMinDone: 0.9,

    /* ---- จุดพักต่อวัน ---- */
    rest: [{ from: 450, x: 0.1 }, { from: 300, x: 0.5 }],

    /* ---- กล่อง เลเวล คู่หู ---- */
    box: 100,
    level: { first: 100, step: 25, max: 400, stars: 10 },
    stage: [0, 100, 400],         // EXP ของทักษะที่ถนัด ตอนเป็นคู่หู: มือใหม่, มือโปร, รุ่นพิเศษ
    week: { days: 3, minExp: 30, stars: 40 },

    /* ---- โอกาสได้ของ ---- */
    tiers: [
      { id: 'secret', th: 'ลับ', p: 0.02, pity: 40, dup: 150, price: 800 },
      { id: 'epic', th: 'หายากมาก', p: 0.09, pity: 15, dup: 60, price: 350 },
      { id: 'rare', th: 'หายาก', p: 0.27, pity: 5, dup: 25, price: 150 },
      { id: 'common', th: 'ทั่วไป', p: 0.62, pity: 0, dup: 10, price: 60 }
    ],
    kindWeight: { figure: 3, wear: 1, frame: 1, bg: 1, title: 1 },
    newWeight: 2,                 // ชิ้นที่ยังไม่มี ออกง่ายกว่าชิ้นที่มีแล้วกี่เท่า

    /* ---- ที่ 1 ของสัปดาห์ (จันทร์ถึงอาทิตย์) ได้ SSS+ ---- */
    champ: { days: 3, minExp: 200, minAcc: 0.3, rest: 3, top: 3 }, // ฝึกอย่างน้อยกี่วัน, EXP ขั้นต่ำ, ได้ตุ๊กตาแล้วเว้นกี่สัปดาห์จึงได้ตุ๊กตาอีก, โชว์กี่อันดับ
    flag: { fastPace: 0.5, fastAcc: 0.95, fastSets: 2, jump: 0.2, minItems: 40, guessAcc: 0.32, guessItems: 60 } // จุดผิดสังเกตให้ครูดู ไม่ตัดสิทธิ์เอง
  };

  /* ทักษะ 4 กลุ่ม ทุกชั้นมีพาร์ตให้ฝึกครบ */
  var SKILLS = [
    { id: 'reading', th: 'การอ่าน', parts: ['reading', 'paragraph-organization'] },
    { id: 'words', th: 'คำและบริบท', parts: ['vocabulary', 'cloze', 'text-completion'] },
    { id: 'talk', th: 'บทสนทนา', parts: ['conversation', 'question-response'] },
    { id: 'grammar', th: 'ไวยากรณ์', parts: ['grammar', 'error'] }
  ];
  function skillOf(part) { for (var i = 0; i < SKILLS.length; i++) if (SKILLS[i].parts.indexOf(part) >= 0) return SKILLS[i].id; return ''; }

  /* ของทุกชิ้น: [รหัส, ชนิด, ระดับ, ทักษะที่ถนัด (เฉพาะคู่หู · all = ทุกทักษะ)] ชื่อและภาพอยู่ใน rexbox.js ซีรีส์ใหม่เพิ่มต่อท้ายได้ */
  var ITEMS = [
    ['bookworm', 'figure', 'common', 'reading'], ['earlybird', 'figure', 'common', 'words'], ['copycat', 'figure', 'common', 'words'],
    ['busybee', 'figure', 'common', 'talk'], ['beaver', 'figure', 'common', 'grammar'],
    ['snail', 'figure', 'common', 'reading'], ['guineapig', 'figure', 'common', 'words'], ['frog', 'figure', 'common', 'talk'], ['monkey', 'figure', 'common', 'grammar'],
    ['nightowl', 'figure', 'rare', 'reading'], ['bigfish', 'figure', 'rare', 'words'], ['butterfly', 'figure', 'rare', 'talk'], ['lonewolf', 'figure', 'rare', 'grammar'],
    ['elephant', 'figure', 'rare', 'talk'], ['eagle', 'figure', 'rare', 'grammar'], ['bull', 'figure', 'rare', 'grammar'],
    ['darkhorse', 'figure', 'epic', 'reading'], ['topdog', 'figure', 'epic', 'talk'], ['lion', 'figure', 'epic', 'reading'], ['rex', 'figure', 'secret', 'all'],
    ['we-hoodie', 'wear', 'common'], ['we-jersey', 'wear', 'common'], ['we-cap', 'wear', 'common'], ['we-pencil', 'wear', 'common'],
    ['we-varsity', 'wear', 'rare'], ['we-rain', 'wear', 'rare'], ['we-phones', 'wear', 'rare'], ['we-lens', 'wear', 'rare'],
    ['we-space', 'wear', 'epic'], ['we-crown', 'wear', 'epic'], ['we-trophy', 'wear', 'epic'],
    ['fr-pencil', 'frame', 'common'], ['fr-tape', 'frame', 'common'], ['fr-stamp', 'frame', 'rare'], ['fr-film', 'frame', 'rare'], ['fr-gold', 'frame', 'epic'], ['fr-dino', 'frame', 'epic'],
    ['bg-board', 'bg', 'common'], ['bg-desk', 'bg', 'common'], ['bg-library', 'bg', 'rare'], ['bg-morning', 'bg', 'rare'], ['bg-night', 'bg', 'epic'], ['bg-stage', 'bg', 'epic'],
    ['ti-learner', 'title', 'common'], ['ti-words', 'title', 'common'], ['ti-detective', 'title', 'rare'], ['ti-cookie', 'title', 'rare'], ['ti-mind', 'title', 'epic'], ['ti-legend', 'title', 'epic']
  ].map(function (x) { return { id: x[0], kind: x[1], tier: x[2], skill: x[3] || '' }; });

  /* ตัวของที่ 1 ประจำสัปดาห์ ไม่อยู่ใน ITEMS จึงไม่มีทางออกจากกล่องหรือซื้อด้วยดาว */
  var SSS = ['inferno', 'boulder'];

  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
  function tier(id) { return CONFIG.tiers.filter(function (t) { return t.id === id; })[0]; }
  function item(id) { return ITEMS.filter(function (i) { return i.id === id; })[0]; }
  // ตัวสุ่มแบบกำหนดเมล็ด ใช้ตอนจำลองผลให้ได้ตัวเลขเดิมทุกครั้ง
  function seeded(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  /* ---------- ค่าแรง ---------- */
  function itemSec(part, grade, itemWords, passageWords) {
    return (itemWords + (passageWords || 0)) / (CONFIG.wpm[grade] || 100) * 60 + (CONFIG.think[part] || 30);
  }
  // ข้อทั้งหมดในคลังของชุด [{ sec, part }] (ชุดเต็มเรียงตามพาร์ต)
  function itemsOf(set) {
    var out = [];
    set.mix.forEach(function (m) { var s = itemSec(m.part, set.grade, m.iw, m.pw); for (var i = 0; i < m.pool; i++) out.push({ sec: s, part: m.part }); });
    return out;
  }
  function minutesOf(set, n) { var a = itemsOf(set), s = a.reduce(function (x, i) { return x + i.sec; }, 0); return s / a.length * (n || set.n) / 60; }
  function levelX(playerGrade, setGrade) { var d = playerGrade - setGrade; return d <= 0 ? 1 : CONFIG.below[Math.min(d, CONFIG.below.length - 1)]; }
  function restX(todayExp) { for (var i = 0; i < CONFIG.rest.length; i++) if (todayExp >= CONFIG.rest[i].from) return CONFIG.rest[i].x; return 1; }

  // สถานะของข้อจากประวัติ h = { d: วันที่ทำล่าสุด, ok: ล่าสุดถูกไหม } · วันเป็นเลขลำดับวัน
  function kindOf(h, day) {
    if (!h) return 'new';
    if (h.d === day) return h.ok ? 'rightToday' : 'fixedToday';
    if (!h.ok) return 'recovered';
    return day - h.d >= CONFIG.repeat.oldDays ? 'knownOld' : day - h.d >= CONFIG.repeat.midDays ? 'knownMid' : 'known';
  }

  // รวมผลย้อนหลังราว look ข้อ · list = [{ right, n }] เรียงเก่าไปใหม่
  function recentOf(list) { var o = { right: 0, n: 0 }; for (var i = list.length - 1; i >= 0 && o.n < CONFIG.care.look; i--) { o.right += list[i].right; o.n += list[i].n; } return o; }
  function careX(right, n, recent) { // 0 = แม่นเท่าการเดา, 1 = ตั้งใจทำ
    var K = CONFIG.care, r = recent || { right: 0, n: 0 }, old = Math.min(K.cap, (r.right + K.cap * K.start) / (r.n + K.start));
    return clamp(((right + K.weight * old) / (n + K.weight) - K.none) / (K.full - K.none), 0, 1);
  }

  /* ---------- คิด EXP ของการทำ 1 ชุด ----------
     run = { items: [{ sec, part, ok: true/false/null (ไม่ตอบ), hist }], usedSec, gapSec (เวลาตั้งแต่ส่งชุดก่อน กันเปิดหลายแท็บ), day,
             playerGrade, setGrade, full, todayExp (ก่อนเริ่มชุดนี้), recent: recentOf(ชุดก่อน ๆ) }
     คืน { exp, lines: [{ id, v, ... }] รวมกันเท่ากับ exp พอดี, skills: { ทักษะ: EXP }, pace, acc, speed, ... } */
  function score(run) {
    var C = CONFIG, done = run.items.filter(function (i) { return i.ok !== null && i.ok !== undefined; });
    var need = done.reduce(function (s, i) { return s + i.sec; }, 0), right = done.filter(function (i) { return i.ok; }).length;
    var used = Math.min(run.usedSec, run.gapSec == null ? Infinity : run.gapSec);
    var pace = need ? used / need : 0, acc = done.length ? right / done.length : 0, p1 = Math.min(1, pace);
    var good = acc >= C.speed.goodAcc, loss = C.guess / (1 - C.guess);
    var speed = good ? (pace < C.speed.goodMin ? 0 : Math.min(1, pace / C.speed.goodFull))
      : clamp((pace - C.speed.lowMin) / (C.speed.lowFull - C.speed.lowMin), 0, 1);
    var care = careX(right, done.length, run.recent), perSec = C.expPerMin / 60, counts = {}, bySkill = {}, effort = 0, plus = 0, minus = 0, after = 0;
    done.forEach(function (i) {
      var k = kindOf(i.hist, run.day), v = i.sec * perSec, x = k === 'new' ? 1 : C.repeat[k];
      counts[k] = (counts[k] || 0) + 1;
      if (k === 'known' || k === 'knownMid' || k === 'knownOld') x *= p1;            // จำคำตอบมากดเร็ว ๆ ไม่ได้ของ
      if (k === 'recovered') x *= Math.min(1, pace / C.speed.recoveredFull) / (Math.min(1, pace / C.speed.goodFull) || 1);
      if (k === 'fixedToday' && !i.ok) x = 0;
      var e = v * C.effort * p1 * care, c = i.ok ? v * C.correct : 0, g = i.ok ? 0 : v * C.correct * loss, net = k === 'recovered' && !i.ok ? C.repeat.wrongAgain * e - g : x * (e + c - g), s = skillOf(i.part);
      effort += e; plus += c; minus += g; after += net;
      bySkill[s] = (bySkill[s] || 0) + net;
    });
    var lines = [], cum = 0;
    function to(id, v, extra) { v = Math.max(0, v); var a = Math.round(cum), b = Math.round(v), o = { id: id, v: b - a }; cum = v; for (var k in extra) o[k] = extra[k]; lines.push(o); }
    to('effort', effort, { pace: pace, care: care });
    to('correct', effort + plus, { right: right, n: done.length });
    to('guess', effort + plus - minus, { wrong: done.length - right });
    to('repeat', after, { counts: counts });
    var lx = levelX(run.playerGrade, run.setGrade), rx = restX(run.todayExp || 0), v = Math.max(0, after);
    to('speed', v *= speed, { x: speed, good: good });
    to('level', v *= lx, { x: lx });
    var bonus = !!run.full && pace >= C.fullMinPace && done.length >= run.items.length * C.fullMinDone;
    to('full', v *= bonus ? 1 + C.fullBonus : 1, { on: bonus });
    to('rest', v *= rx, { x: rx });
    // แบ่ง EXP ให้ทักษะตามที่ทำได้จริง (ทักษะที่ติดลบนับเป็นศูนย์) รวมแล้วไม่เกิน EXP ที่ได้
    var exp = Math.round(v), pos = 0, skills = {}, s;
    for (s in bySkill) pos += Math.max(0, bySkill[s]);
    for (s in bySkill) skills[s] = pos ? exp * Math.max(0, bySkill[s]) / pos : 0;
    return { exp: exp, raw: v, lines: lines, skills: skills, pace: pace, acc: acc, care: care, speed: speed, good: good, levelX: lx, restX: rx, needSec: need, right: right, n: done.length, counts: counts };
  }
  // EXP ที่คู่หูตัวนี้ได้จากผลครั้งหนึ่ง (ไม่กระทบ EXP ของเด็ก)
  function buddyExp(id, res) { var it = item(id); return !it ? 0 : it.skill === 'all' ? res.exp : res.skills[it.skill] || 0; }

  /* ---------- หยิบข้อแบบเว็บจริง: ข้อที่เคยเจอน้อยที่สุดก่อน ที่เหลือสุ่ม ---------- */
  function pick(hist, pool, n, rnd) {
    var a = []; for (var i = 0; i < pool; i++) a.push({ i: i, k: ((hist[i] && hist[i].c) || 0) + rnd() });
    return a.sort(function (x, y) { return x.k - y.k; }).slice(0, n).map(function (x) { return x.i; });
  }
  function remember(hist, i, ok, day) { var h = hist[i]; hist[i] = { d: day, ok: ok ? 1 : 0, c: ((h && h.c) || 0) + 1 }; }

  /* ---------- เลเวล ---------- */
  function needFor(level) { var L = CONFIG.level; return Math.min(L.max, L.first + L.step * (level - 1)); }
  function levelOf(total) { var l = 1, left = total; while (left >= needFor(l)) { left -= needFor(l); l++; } return { level: l, into: left, need: needFor(l) }; }
  function stageOf(exp) { var s = CONFIG.stage; return exp >= s[2] ? 3 : exp >= s[1] ? 2 : 1; }

  /* ---------- กล่อง ----------
     bag = { own: { รหัส: จำนวนครั้งที่ได้ }, pity: { ระดับ: เปิดไปกี่กล่องแล้วตั้งแต่ได้ระดับนั้น }, opened } */
  function chances(bag) { // โอกาสจริงของกล่องถัดไป รวมการันตี
    var out = {}, forced = CONFIG.tiers.filter(function (t) { return t.pity && (bag.pity[t.id] || 0) + 1 >= t.pity; })[0], better = 0, hit = false;
    CONFIG.tiers.forEach(function (t) {
      if (!bag.opened) { out[t.id] = t.id === 'common' ? 1 : 0; return; }
      if (!forced) { out[t.id] = t.p; return; }
      if (hit) { out[t.id] = 0; return; }
      if (t === forced) { out[t.id] = 1 - better; hit = true; } else { out[t.id] = t.p; better += t.p; }
    });
    return out;
  }
  function weights(bag, tierId) { // กล่องแรกเป็นคู่หูเสมอ
    var list = ITEMS.filter(function (i) { return i.tier === tierId && (bag.opened || i.kind === 'figure'); }), sum = 0;
    list = list.map(function (i) { var w = CONFIG.kindWeight[i.kind] * (bag.own[i.id] ? 1 : CONFIG.newWeight); sum += w; return { item: i, w: w }; });
    list.forEach(function (x) { x.p = x.w / sum; });
    return list;
  }
  function open(bag, rnd) {
    var ch = chances(bag), r = rnd(), got = 'common', i, list, t;
    for (i = 0; i < CONFIG.tiers.length; i++) { t = CONFIG.tiers[i]; if (r < ch[t.id]) { got = t.id; break; } r -= ch[t.id]; }
    list = weights(bag, got); r = rnd();
    for (i = 0; i < list.length - 1; i++) { if (r < list[i].p) break; r -= list[i].p; }
    var it = list[i].item, dup = !!bag.own[it.id], at = CONFIG.tiers.indexOf(tier(got));
    bag.opened++;
    // ได้ของระดับสูงกว่า นับว่าผ่านการันตีของระดับที่ต่ำกว่าด้วย
    CONFIG.tiers.forEach(function (x, j) { if (x.pity) bag.pity[x.id] = j >= at ? 0 : (bag.pity[x.id] || 0) + 1; });
    bag.own[it.id] = (bag.own[it.id] || 0) + 1;
    return { id: it.id, kind: it.kind, tier: got, dup: dup, stars: dup ? tier(got).dup : 0 };
  }
  function newBag() { return { own: {}, pity: { rare: 0, epic: 0, secret: 0 }, opened: 0 }; }

  /* ---------- ที่ 1 ของสัปดาห์ ----------
     p = { id, exp, days, right, n, restUntil: เลขสัปดาห์ที่กลับมารับตุ๊กตาได้, figs: มีตุ๊กตา SSS+ กี่ตัว } */
  function canRank(p) { return p.days >= CONFIG.champ.days && p.exp >= CONFIG.champ.minExp && p.right >= p.n * CONFIG.champ.minAcc; }
  function rankWeek(list) { // เสมอกันดูจำนวนวันฝึก แล้วความแม่นยำ
    return list.filter(canRank).sort(function (a, b) { return Math.round(b.exp) - Math.round(a.exp) || b.days - a.days || b.right / (b.n || 1) - a.right / (a.n || 1); });
  }
  /* ที่ 1 ได้รางวัลเสมอ: ได้ตุ๊กตา ยกเว้นเพิ่งได้ไปไม่นานหรือมีครบสองตัวแล้ว จะได้ดาวติดฐานแทน
     แล้วตุ๊กตาส่งต่อให้อันดับ 2 หรือ 3 ที่มีสิทธิ์ ไม่มีใครเสียอะไร → { star: คนที่ได้ดาว, figure: คนที่ได้ตุ๊กตา } */
  function awardWeek(ranked, week) {
    var ok = ranked.slice(0, CONFIG.champ.top).filter(function (p) { return !(p.restUntil > week) && (p.figs || 0) < SSS.length; })[0] || null;
    return { figure: ok, star: ranked.length && ranked[0] !== ok ? ranked[0] : null };
  }
  // got = { inferno: จำนวนครั้ง, boulder: จำนวนครั้ง } → เลือกตัวไหนได้บ้าง
  function prizeFor(got) { var miss = SSS.filter(function (x) { return !got[x]; }); return { star: !miss.length, ids: miss.length ? miss : SSS }; }
  // p เพิ่ม { fast: จำนวนชุดที่เร็วและถูกเกือบหมด, prevAcc, prevN }
  function flagsOf(p) {
    var F = CONFIG.flag, out = [], acc = p.right / (p.n || 1);
    if (p.fast >= F.fastSets) out.push('fast');
    if (p.n >= F.minItems && p.prevN >= F.minItems && acc - p.prevAcc >= F.jump) out.push('jump');
    if (p.n >= F.guessItems && acc < F.guessAcc) out.push('guess');
    return out;
  }
  function isFast(r) { return r.pace < CONFIG.flag.fastPace && r.acc >= CONFIG.flag.fastAcc; }

  /* ---------- จำลองการทำ 1 ชุด (ใช้ในหน้าตัวอย่างและ simulate.js) ----------
     who = { grade, acc, pace, random: เดารายข้อ } · hist = ประวัติข้อของชุดนี้ */
  function play(set, n, who, hist, day, todayExp, rnd, opt) {
    opt = opt || {};
    var all = itemsOf(set), ids = opt.ids || pick(hist, all.length, n, rnd), need = 0, ok = {};
    var order = ids.map(function (i) { return { i: i, r: rnd() }; }).sort(function (a, b) { return a.r - b.r; });
    var exact = who.acc * ids.length, k = Math.floor(exact + 1e-9) + (rnd() < exact % 1 ? 1 : 0);
    order.forEach(function (o, j) { ok[o.i] = who.random ? rnd() < who.acc : j < k; });
    var items = ids.map(function (i) { need += all[i].sec; return { sec: all[i].sec, part: all[i].part, ok: ok[i], hist: hist[i] }; });
    var used = opt.usedSec || need * who.pace;
    var res = score({ items: items, usedSec: used, gapSec: opt.gapSec, day: day, playerGrade: who.grade, setGrade: set.grade, full: set.full, todayExp: todayExp, recent: opt.log && recentOf(opt.log) });
    if (opt.log) opt.log.push({ right: res.right, n: res.n });
    ids.forEach(function (i) { remember(hist, i, ok[i], day); });
    res.usedSec = used;
    return res;
  }

  return { CONFIG: CONFIG, SKILLS: SKILLS, ITEMS: ITEMS, item: item, tier: tier, skillOf: skillOf, seeded: seeded, itemSec: itemSec, itemsOf: itemsOf, minutesOf: minutesOf,
    recentOf: recentOf, careX: careX, levelX: levelX, restX: restX, kindOf: kindOf, score: score, buddyExp: buddyExp, pick: pick, remember: remember, needFor: needFor, levelOf: levelOf, stageOf: stageOf,
    chances: chances, weights: weights, open: open, newBag: newBag, play: play,
    SSS: SSS, canRank: canRank, rankWeek: rankWeek, awardWeek: awardWeek, prizeFor: prizeFor, flagsOf: flagsOf, isFast: isFast };
});
