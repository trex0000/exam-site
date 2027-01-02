/* rexbox-ui.js — หน้าต่างกล่อง Rex ในหน้าเดิมของเว็บ โหลดเมื่อกดเปิดเท่านั้น (เปิดจาก js/rexbox.js)
   ตัวเลขอยู่ใน rexbox-rules.js ภาพอยู่ใน rexbox-art.js ของและ EXP จริงอยู่ที่หลังบ้าน ไฟล์นี้แค่แสดงและส่งคำสั่ง
   อยู่ใน shadow root สไตล์ของสองฝั่งจึงไม่ปนกัน */
(function () {
  'use strict';
  var R = window.RexRules, A = window.RexArt, C = R.CONFIG, calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  var root = null, env = null, key = '', S = null, board = null, pend = null, op = null, undo = null, view = 'room', tabNow = 'kid', loud = false, banks = null;
  function $(id) { return root.getElementById(id); }
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 10); }

  /* ---------- ข้อมูลของแต่ละชิ้น ---------- */
  // คู่หู: [สำนวน, ความหมาย, ประโยคตัวอย่าง, คำแปล, ทำไมถนัดทักษะนี้]
  var FIGS = {
    bookworm: ['bookworm', 'คนที่ชอบอ่านหนังสือมาก', 'My sister is a real bookworm. She finishes two novels a week.', 'พี่สาวฉันเป็นหนอนหนังสือตัวจริง อ่านนิยายจบสัปดาห์ละสองเล่ม', 'อยู่กับหนังสือทั้งวัน'],
    earlybird: ['early bird', 'คนที่ตื่นเช้า หรือมาถึงก่อนเวลา', 'Dad is an early bird. He goes running before sunrise.', 'พ่อเป็นคนตื่นเช้า ออกไปวิ่งก่อนพระอาทิตย์ขึ้น', 'จำคำใหม่ตั้งแต่เช้า'],
    copycat: ['copycat', 'คนที่ชอบทำตามคนอื่น (มักใช้ล้อหรือตำหนิ)', 'Don’t be a copycat. Try your own idea.', 'อย่าเอาแต่ทำตามคนอื่น ลองใช้ไอเดียของตัวเองสิ', 'ดูประโยคตัวอย่างแล้วจำวิธีใช้คำ'],
    busybee: ['busy bee', 'คนขยันที่มีอะไรทำตลอด', 'Mum is a busy bee. She is always working on something.', 'แม่ขยันมาก มีงานอะไรทำอยู่ตลอด', 'คุยงานกับทุกคนทั้งวัน'],
    beaver: ['eager beaver', 'คนที่กระตือรือร้นและขยันมาก', 'Ben is an eager beaver. He started the project before anyone else.', 'เบนกระตือรือร้นมาก เริ่มทำโครงงานก่อนใคร', 'ต่อประโยคทีละชิ้นเหมือนสร้างเขื่อน'],
    snail: ['at a snail’s pace', 'ช้ามาก ๆ', 'The traffic is moving at a snail’s pace.', 'รถติดจนขยับได้ช้ามาก', 'อ่านช้า ๆ ทีละบรรทัดจนเข้าใจ'],
    guineapig: ['guinea pig', 'คนที่ถูกให้ลองของใหม่เป็นคนแรก', 'I made a new cake. Will you be my guinea pig?', 'ฉันทำเค้กสูตรใหม่ มาช่วยชิมเป็นคนแรกหน่อยได้ไหม', 'กล้าลองใช้คำใหม่ก่อนใคร'],
    frog: ['have a frog in your throat', 'เสียงแหบ พูดลำบากเพราะคอแห้งหรืออยากไอ', 'Sorry, I have a frog in my throat. Can I have some water?', 'ขอโทษที เสียงฉันแหบ ขอน้ำหน่อยได้ไหม', 'ซ้อมพูดจนเสียงแหบ'],
    monkey: ['monkey business', 'พฤติกรรมซุกซนหรือไม่ซื่อตรง', 'No monkey business while I’m away!', 'ตอนครูไม่อยู่ ห้ามเล่นซนนะ', 'เห็นประโยคแปลก ๆ แล้วรู้ทัน'],
    nightowl: ['night owl', 'คนที่ชอบอยู่ดึก', 'My uncle is a night owl. He often paints until midnight.', 'ลุงเป็นคนชอบอยู่ดึก มักวาดรูปถึงเที่ยงคืน', 'อ่านต่อจนจบบท'],
    bigfish: ['big fish', 'คนสำคัญหรือมีอิทธิพลในกลุ่มหรือวงการ', 'In our small town, the mayor is a big fish.', 'ในเมืองเล็ก ๆ ของเรา นายกเทศมนตรีถือเป็นคนสำคัญ', 'รู้จักคำเยอะกว่าใครในโหล'],
    butterfly: ['social butterfly', 'คนที่ชอบเข้าสังคม คุยกับคนได้ทั่ว', 'Mint is a social butterfly. She talks to everyone at parties.', 'มิ้นท์เข้าสังคมเก่ง ไปงานไหนก็คุยกับทุกคน', 'ชวนใครคุยก็ได้'],
    lonewolf: ['lone wolf', 'คนที่ชอบอยู่หรือทำอะไรคนเดียว', 'He is a lone wolf who prefers to work alone.', 'เขาเป็นคนชอบฉายเดี่ยว ชอบทำงานคนเดียวมากกว่า', 'นั่งหาจุดผิดในประโยคเงียบ ๆ'],
    darkhorse: ['dark horse', 'คนที่ไม่มีใครคาดว่าจะเก่ง แต่กลับทำได้ดีหรือชนะ', 'Nobody knew her name, but she was the dark horse of the contest and won.', 'ไม่มีใครรู้จักชื่อเธอ แต่เธอกลายเป็นม้ามืดของการแข่งขันและชนะ', 'อ่านเงียบ ๆ แล้วทำคะแนนนำ'],
    elephant: ['the elephant in the room', 'เรื่องใหญ่ที่ทุกคนรู้แต่ไม่มีใครพูดถึง', 'We all failed the test, but nobody talked about it. It was the elephant in the room.', 'พวกเราสอบตกกันหมดแต่ไม่มีใครพูดถึง เป็นเรื่องที่ทุกคนรู้อยู่แก่ใจ', 'กล้าเปิดบทสนทนาที่คนอื่นเลี่ยง'],
    eagle: ['eagle eye', 'สายตาที่สังเกตเห็นทุกอย่างแม้เรื่องเล็ก ๆ', 'Our teacher has an eagle eye. She notices every mistake.', 'ครูของเราตาไวมาก เห็นที่ผิดทุกจุด', 'มองเห็นจุดผิดในประโยค'],
    bull: ['take the bull by the horns', 'ลงมือจัดการเรื่องยากอย่างกล้าหาญ', 'I was afraid of maths, so I took the bull by the horns and joined the maths club.', 'ฉันกลัวเลข เลยสู้กับมันตรง ๆ ด้วยการเข้าชมรมคณิตศาสตร์', 'เจอกฎยากก็พุ่งเข้าใส่'],
    lion: ['the lion’s share', 'ส่วนที่ใหญ่ที่สุดของบางอย่าง', 'My brother ate the lion’s share of the cake.', 'พี่ชายกินเค้กไปเกือบทั้งก้อน', 'ได้คะแนนก้อนใหญ่จากบทอ่าน'],
    topdog: ['top dog', 'คนที่เก่งหรือมีอำนาจที่สุดในกลุ่ม', 'After years of hard work, she became the top dog in her company.', 'หลังทำงานหนักมาหลายปี เธอก็ขึ้นเป็นเบอร์หนึ่งของบริษัท', 'พูดแล้วทุกคนฟัง'],
    rex: ['The pen is mightier than the sword.', 'ถ้อยคำและความคิดมีพลังกว่าการใช้กำลัง (สุภาษิต)', 'Her article changed the law. The pen is mightier than the sword.', 'บทความของเธอเปลี่ยนกฎหมายได้ ปากกาคมกว่าดาบจริง ๆ', 'ถือปากกาไปทุกห้องสอบ']
  };
  // SSS+: [ชื่อ, คำเรียกไทย, สำนวน, ความหมาย, ตัวอย่าง, คำแปล]
  var TOP = {
    inferno: ['Inferno T-Rex', 'ตุ๊กตาทีเร็กซ์ไฟลุก', 'on fire', 'ทำได้ดีสุด ๆ กำลังฟอร์มร้อนแรง (ภาษาพูด)', 'Five wins in a row! Our team is on fire.', 'ชนะห้านัดติด ทีมเราฟอร์มร้อนแรงมาก'],
    boulder: ['Boulderback', 'ยักษ์ภูเขาไฟสะเทือนเมือง', 'a force to be reckoned with', 'คนหรือกลุ่มที่เก่งและมีพลังจนใครก็มองข้ามไม่ได้', 'With their new captain, they are a force to be reckoned with.', 'พอได้กัปตันคนใหม่ ทีมนี้ก็กลายเป็นทีมที่ใครก็มองข้ามไม่ได้']
  };
  var NAMES = { // ของชิ้นอื่น: [อังกฤษ, ไทย]
    'we-hoodie': ['hoodie', 'เสื้อฮู้ด'], 'we-jersey': ['jersey', 'เสื้อกีฬาเบอร์ 9'], 'we-cap': ['cap', 'หมวกแก๊ป Rex'], 'we-pencil': ['giant pencil', 'ดินสอยักษ์'], 'we-varsity': ['varsity jacket', 'แจ็กเกตทีมโรงเรียน'], 'we-rain': ['raincoat', 'เสื้อกันฝน'], 'we-phones': ['headphones', 'หูฟัง'], 'we-lens': ['magnifying glass', 'แว่นขยาย'], 'we-space': ['spacesuit', 'ชุดนักบินอวกาศ'], 'we-crown': ['crown', 'มงกุฎ'], 'we-trophy': ['trophy', 'ถ้วยรางวัล'],
    'fr-pencil': ['pencil frame', 'กรอบดินสอ'], 'fr-tape': ['tape frame', 'กรอบเทปกระดาษ'], 'fr-stamp': ['stamp frame', 'กรอบแสตมป์'], 'fr-film': ['film frame', 'กรอบฟิล์ม'], 'fr-gold': ['golden frame', 'กรอบทอง'], 'fr-dino': ['dino frame', 'กรอบไดโนเสาร์'],
    'bg-board': ['chalkboard', 'กระดานดำ'], 'bg-desk': ['desk by the window', 'โต๊ะริมหน้าต่าง'], 'bg-library': ['library', 'ห้องสมุด'], 'bg-morning': ['sunrise', 'พระอาทิตย์ขึ้น'], 'bg-night': ['crescent moon', 'คืนพระจันทร์เสี้ยว'], 'bg-stage': ['stage', 'เวทีใหญ่'],
    '': ['New Explorer', 'นักสำรวจหน้าใหม่'], 'ti-learner': ['Quick Learner', 'คนเรียนรู้ไว'], 'ti-words': ['Word Collector', 'นักสะสมคำ'], 'ti-detective': ['Grammar Detective', 'นักสืบไวยากรณ์'], 'ti-cookie': ['Smart Cookie', 'คนหัวไว'], 'ti-mind': ['Mastermind', 'เจ้าแห่งแผนการ'], 'ti-legend': ['Living Legend', 'ตำนานที่ยังมีชีวิต']
  };
  var KINDS = { figure: 'คู่หู', wear: 'ชุดและของใช้', frame: 'กรอบ', bg: 'พื้นหลัง', title: 'ฉายา' };
  var GRADES = { 6: 'ป.6', 7: 'ม.1', 8: 'ม.2', 9: 'ม.3', 10: 'ม.4', 11: 'ม.5', 12: 'ม.6' };
  var DAYS = ['จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส', 'อา'];
  var STAGE = ['', 'มือใหม่', 'มือโปร', 'รุ่นพิเศษ'];
  var PARTS = { 'vocabulary': 'Vocabulary', 'grammar': 'Grammar', 'conversation': 'Conversation', 'cloze': 'Cloze Test', 'error': 'Error Identification', 'reading': 'Reading', 'question-response': 'Question–Response', 'text-completion': 'Text Completion', 'paragraph-organization': 'Paragraph Organization' };
  var BANK = { 6: 'p6', 7: 'p6', 8: 'm2', 9: 'm2', 10: 'm4', 11: 'm5', 12: 'm6' }; // ชุดฝึกที่ได้ EXP เต็มของแต่ละชั้น
  var PRAC = '<a class="btn" href="index.html" data-home>ฝึกทำข้อสอบ</a>';
  var MSG = { net: 'ต่อเน็ตไม่ได้ตอนนี้ ของที่มีไม่หาย ลองอีกครั้งได้เลย', 'not-listed': 'ยังไม่มีชื่อนี้ในรายชื่อของครู บอกครูให้เพิ่มชื่อก่อนนะ', old: 'กล่อง Rex ยังไม่เปิดใช้ ทำข้อสอบได้ตามปกติ' };

  /* ---------- สถานะ ---------- */
  // ของในกล่องที่ยังเปิดไม่จบ ยังไม่นับว่ามี จะได้ไม่เฉลยก่อนเปิด
  function has(id) { return (S.bag.own[id] || 0) - (pend && pend.got && pend.got.id === id ? 1 : 0) > 0; }
  function buddy() { return S.buddy && has(S.buddy) ? S.buddy : ''; }
  function stars() { return S.stars - (pend && pend.got ? pend.got.stars : 0); }
  function waiting() { return S.boxes + (pend && pend.got && !(op && op.live) ? 1 : 0); } // รวมกล่องที่เปิดค้างไว้
  function mine() { var b = buddy(); return A.portrait({ bg: S.bg, frame: S.frame, kid: S.kid, buddy: b, stage: b ? stage(b) : 1, show: S.show, showStars: S.show ? S.top[S.show] - 1 : 0 }, 'โปรไฟล์ของ ' + esc(env.who.nick) + (S.show ? ' กับ ' + TOP[S.show][0] : b ? ' กับคู่หู ' + FIGS[b][0] : '')); }
  function badge() { return S.show ? A.sssIcon(S.show) : ''; }
  function nameOf(id) { return FIGS[id] ? FIGS[id] : NAMES[id]; }
  function thOf(id) { return id === 'rex' ? (has(id) ? 'Rex' : 'ตัวลับ') : FIGS[id] ? FIGS[id][0] : NAMES[id][1]; }
  function stage(id) { return R.stageOf(S.grow[id] || 0); }
  function skillTh(id) { return id === 'all' ? 'ทุกทักษะ' : R.SKILLS.filter(function (s) { return s.id === id; })[0].th; }
  function trainTh(id) { return id === 'all' ? 'ทักษะไหนก็ได้' : skillTh(id); }
  function tag(t) { return '<span class="tg ' + t + '">' + R.tier(t).th + '</span>'; }
  function pct(x) { x *= 100; return (x >= 10 || x === 0 ? Math.round(x) : x.toFixed(1)) + '%'; }
  function bar(x, cls) { return '<div class="bar ' + (cls || '') + '"><i style="transform:scaleX(' + Math.max(0, Math.min(1, x)).toFixed(3) + ')"></i></div>'; }
  function pic(id, st) { // ภาพของชิ้นใดก็ได้
    var k = R.item(id).kind, o;
    if (k === 'figure') return A.fig(id, st || 1);
    if (k === 'frame') return A.scene('', id);
    if (k === 'bg') return A.scene(id, null);
    if (k === 'title') return '';
    o = JSON.parse(JSON.stringify(S.kid)); o[A.SLOT[id]] = id; if (A.SLOT[id] !== 'head') o.head = ''; if (A.SLOT[id] !== 'hand') o.hand = ''; return A.avatar(o);
  }
  function toast(t) { var e = $('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(function () { e.classList.remove('on'); }, 2600); }

  function send(o, extra) { return env.call(o, extra); }
  function take(r, quiet) { // รับสถานะใหม่จากหลังบ้าน การแต่งตัวที่ยังส่งไม่เสร็จคงไว้
    var keep = dirty || sending ? look() : null; S = r.state; if (r.board) board = r.board;
    if (keep) wearLook(keep); if (!quiet) { if (view === 'box' && $('stage') && !(op && !op.live)) chrome(); else refresh('force'); }
  }
  function load() {
    var me = key; note('');
    return send('get').then(function (r) { if (key === me) { take(r, view === 'champ' && !!$('cs')); if (dirty) flush(); if (pend && !pend.got) ask(); } }, function (e) { if (key === me) { note(MSG[e.why] || MSG.net, e.why === 'net' || !MSG[e.why]); if (!S) $('view').innerHTML = ''; } });
  }
  function note(t, again) { var n = $('net'); n.hidden = !t; n.innerHTML = t ? '<span>' + t + '</span>' + (again ? '<button type="button" class="link" id="again">ลองอีกครั้ง</button>' : '') : ''; }

  /* การแต่งตัว: เปลี่ยนบนจอทันที แล้วรวมส่งทีเดียว */
  var dirty = false, sending = false, lookT = 0;
  function look() { return { kid: S.kid, frame: S.frame, bg: S.bg, title: S.title, buddy: S.buddy, show: S.show }; }
  function wearLook(k) { for (var x in k) if (x !== 'buddy' || k[x]) S[x] = k[x]; }
  function dressed() { S.dressed = true; dirty = true; env.put({ state: S }); clearTimeout(lookT); lookT = setTimeout(flush, 900); }
  function flush() {
    clearTimeout(lookT); if (!dirty || !S) return; dirty = false; sending = true; var me = key;
    send('look', { look: JSON.parse(JSON.stringify(look())) }).then(function (r) { if (key !== me) return; sending = false; note(''); take(r, true); chrome(); },
      function (e) { if (key !== me) return; sending = false; if (e.why !== 'net') return note(MSG[e.why] || MSG.net, true); dirty = true; note('ยังบันทึกการแต่งตัวไม่ได้ ' + MSG.net, true); });
  }

  /* ---------- ที่ 1 ของสัปดาห์ ---------- */
  function boardRow(p) { var f = p.face || {}; return '<li class="' + (p.me ? 'me' : '') + '"><b class="pos">' + p.pos + '</b>' + A.face(f.kid || S.kid) + '<span class="who"><b>' + esc(p.nick) + '</b><small>' + esc(p.grade) + ' ฝึก ' + p.days + ' วัน</small></span>' + (R.SSS.indexOf(f.show) >= 0 ? A.sssIcon(f.show) : '') + '<b class="num">' + p.exp + ' EXP</b></li>'; }
  function vBoard() { // เห็น 3 อันดับแรก กับอันดับของตัวเองเท่านั้น
    var T = C.champ, w = S.week, b = board || { top: [] }, n = b.top.length, on = b.own || b.top.some(function (p) { return p.me; }), h;
    h = n ? '<ol class="board">' + b.top.map(boardRow).join('') + (b.own ? boardRow(b.own).replace('class="me"', 'class="me own"') : '') + '</ol>' : '<p class="empty">สัปดาห์นี้ยังไม่มีใครติดอันดับ อันดับแรกจะขึ้นเมื่อมีคนฝึกครบ ' + T.days + ' วัน</p>';
    if (!on) h += '<p class="dim gap">' + (w.days.length >= T.days && w.exp >= T.minExp ? 'อันดับของเธอจะขึ้นเมื่อตอบถูกอย่างน้อย 3 ใน 10 ข้อ ลองช้าลงแล้วตัดตัวเลือกก่อนตอบ' : 'อันดับของเธอจะขึ้นเมื่อฝึกครบ ' + T.days + ' วันและได้ ' + T.minExp + ' EXP ในสัปดาห์นี้ ตอนนี้ ' + w.days.length + ' วัน ' + Math.round(w.exp) + ' EXP') + '</p>';
    return h;
  }
  function vChamp() {
    if (S.awards.length) return '<h1 class="sr">รับรางวัลที่ 1 ของสัปดาห์</h1><div id="crown">' + vPick() + '</div>';
    var T = C.champ, last = board && board.last;
    return '<h1 class="sr">ที่ 1 ของสัปดาห์</h1><p class="dim">นับ EXP ตั้งแต่วันจันทร์ถึงวันอาทิตย์ ที่ 1 ได้ตุ๊กตา SSS+ ที่ไม่มีในกล่องและแลกด้วยดาวไม่ได้</p><div class="tops">' + R.SSS.map(function (id) { var n = S.top[id]; return '<button type="button" class="topc ' + id + '" data-top="' + id + '">' + A.sss(id, n - 1) + '<span class="sss-tag">SSS+</span><b lang="en">' + TOP[id][0] + '</b><small>' + (n ? 'เป็นของเธอแล้ว' + (n > 1 ? ' ดาวติดฐาน ' + (n - 1) + ' ดวง' : '') : TOP[id][1]) + '</small></button>'; }).join('') + '</div>' +
      '<div class="h-row"><h2>สัปดาห์ที่ ' + (S.week.n + 1) + '</h2><p class="dim">' + (last ? 'ที่ 1 ของสัปดาห์ที่ ' + (last.week + 1) + ' คือ ' + esc(last.nick) : '') + '</p></div>' + vBoard() +
      '<div class="h-row"><h2>กติกา</h2></div><ul class="plain"><li>ฝึกอย่างน้อย ' + T.days + ' วัน ได้ ' + T.minExp + ' EXP ขึ้นไป และตอบถูกอย่างน้อย ' + Math.round(T.minAcc * 100) + '% ในสัปดาห์นั้น</li><li>EXP เท่ากัน ดูจำนวนวันที่ฝึกก่อน แล้วดูความแม่นยำ</li><li>ชนะครั้งแรกเลือกตุ๊กตาได้ 1 ตัว แล้วพักรับตุ๊กตา ' + T.rest + ' สัปดาห์ ระหว่างพักถ้าชนะอีกได้ดาวติดฐาน ตุ๊กตาของสัปดาห์นั้นเป็นของอันดับ 2 หรือ 3</li><li>พ้น ' + T.rest + ' สัปดาห์แล้วชนะอีก ได้ตุ๊กตาอีกตัว มีครบสองตัวแล้วได้ดาวติดฐานทุกครั้ง</li><li>จบวันอาทิตย์แล้วรางวัลมาถึงเอง คนที่ไม่ชนะยังมีกล่อง ดาว และคู่หูครบเหมือนเดิม</li></ul>';
  }
  /* ฉากรับ SSS+ */
  function vPick() {
    var w = S.awards[0], star = w.t === 'star', own = R.SSS.filter(function (x) { return S.top[x]; }), ids = star ? (own.length ? own : R.SSS) : R.SSS.filter(function (x) { return !S.top[x]; }); if (!ids.length) { ids = R.SSS; star = true; }
    return '<section class="crown"><p class="wk">' + (w.rank === 1 ? 'ที่ 1' : 'อันดับ ' + w.rank) + ' ของสัปดาห์ที่ ' + (w.week + 1) + '</p><h2 id="crown-h" tabindex="-1">' + (star ? 'ติดดาวที่ฐานให้ตัวไหน' : ids.length > 1 ? 'เลือกตุ๊กตา SSS+ ของเธอ' : 'ตัวที่สองมาแล้ว') + '</h2><p>' + (w.rank === 1 ? 'สัปดาห์นี้ได้ ' + w.exp + ' EXP มากที่สุดในห้อง' : 'ที่ 1 เพิ่งได้ตุ๊กตาไป รางวัลนี้จึงเป็นของเธอ') + (!star && ids.length > 1 ? ' อีกตัวรอให้ชนะครั้งหน้า' : '') + '</p><div class="picks">' + ids.map(function (id) { return '<button type="button" data-crown="' + id + '" data-star="' + (star ? 1 : 0) + '">' + A.sss(id, S.top[id] - 1) + '<b lang="en">' + TOP[id][0] + '</b><small>' + TOP[id][1] + '</small><span class="btn">' + (star ? 'ติดดาวให้ตัวนี้' : 'รับตัวนี้') + '</span></button>'; }).join('') + '</div></section>';
  }
  function claim(id, star, b) { // หลังบ้านบันทึกก่อนเริ่มฉาก ปิดหน้ากลางคันของไม่หาย
    var me = key, t = b.querySelector('.btn'), old = t.textContent; if (claim.busy) return; claim.busy = true; t.textContent = 'กำลังรับ';
    flush(); send('crown', { id: id, req: claim.req || (claim.req = uid()) }).then(function (r) { claim.busy = false; claim.req = ''; if (key !== me) return; take(r, true); if ($('crown')) { chrome(); crown(id, star); } },
      function (e) { claim.busy = false; if (key !== me) return; if (e.why === 'no-award') { claim.req = ''; if (e.state) take(e, true); return refresh('force'); } t.textContent = old; toast(MSG.net); });
  }
  function crown(id, star) {
    var n = S.top[id] - 1, t = TOP[id], calmNow = calm.matches || !document.body.animate, H = '';
    if (id === 'inferno') for (var i = 0; i < 9; i++) H += '<i class="ft" style="left:' + (i * 12.5 - 6) + '%;--i:' + i + '"></i>';
    else H = '<div class="sky">' + [34, 58, 44, 72, 40, 64, 50, 78, 46, 60].map(function (h) { return '<i style="height:' + h + '%"></i>'; }).join('') + '</div>' + [8, 20, 34, 62, 76, 90].map(function (x, i) { return '<i class="rk" style="left:' + x + '%;--i:' + i + '"></i>'; }).join('');
    $('crown').innerHTML = '<section class="crown show ' + id + (calmNow ? ' done' : '') + '" id="cs"><div class="beam"></div><div class="fxs" aria-hidden="true">' + H + '</div><div class="hero">' + A.sss(id, n) + '</div><p class="say" id="c-say" aria-live="polite"></p><button type="button" class="skip" id="c-skip">ข้าม</button></section><div id="c-won"></div>';
    var cs = $('cs'), over = false, T = [];
    $('view').scrollTop = 0;
    function end() {
      if (over) return; over = true; T.forEach(clearTimeout); if (!$('cs')) return; cs.getAnimations({ subtree: false }).forEach(function (a) { a.cancel(); }); cs.classList.add('done'); $('c-skip').style.visibility = 'hidden';
      $('c-say').innerHTML = '<span class="sss-tag">SSS+</span> ' + (star ? 'ดาวดวงที่ ' + n : t[0]);
      $('c-won').innerHTML = '<section class="prize-t"><div><h2 lang="en" id="won-h" tabindex="-1">' + t[2] + '</h2><p class="mean">' + t[3] + '</p><p class="ex" lang="en">' + t[4] + '</p><p>' + t[5] + '</p></div><div class="btns"><button type="button" class="btn" data-nav="room">ไปดูในห้อง</button>' + (S.awards.length ? '<button type="button" class="btn ghost" data-nav="champ" id="c-next">รับรางวัลถัดไป</button>' : '') + (S.show === id ? '' : '<button type="button" class="btn ghost" data-show="' + id + '">โชว์ในโปรไฟล์</button>') + '</div></section>';
      sound('big'); $('won-h').focus({ preventScroll: true });
    }
    $('c-skip').addEventListener('click', end); if (calmNow) return end();
    $('c-skip').focus({ preventScroll: true });
    var say = id === 'inferno' ? ['อากาศเริ่มร้อน', 'ไฟลุกแล้ว'] : ['พื้นกำลังสั่น', 'มีอะไรใหญ่มากกำลังมา']; $('c-say').textContent = say[0];
    T.push(setTimeout(function () { if ($('c-say')) $('c-say').textContent = say[1]; }, 1100));
    if (id === 'boulder') [300, 950, 1600].forEach(function (at, k) { T.push(setTimeout(function () { sound('step'); cs.animate([{ transform: 'none' }, { transform: 'translateY(' + (6 + k * 4) + 'px)' }, { transform: 'translateY(-' + (3 + k) + 'px)' }, { transform: 'none' }], { duration: 300 }); }, at)); });
    else T.push(setTimeout(function () { sound('tear'); }, 500));
    T.push(setTimeout(end, 2900));
  }
  function topDialog(id) {
    var t = TOP[id], n = S.top[id];
    show('<div class="fd"><div class="pic big">' + A.sss(id, n - 1) + '</div><div><h2 id="dlg-h" lang="en">' + t[0] + '</h2><p><span class="sss-tag">SSS+</span> ' + t[1] + '</p><p class="ex" lang="en"><b>' + t[2] + '</b></p><p class="mean">' + t[3] + '</p><p class="ex" lang="en">' + t[4] + '</p><p>' + t[5] + '</p><p class="dim" style="margin-top:10px">' + (n ? 'ชนะแล้ว ' + n + ' ครั้งกับตัวนี้ ตัวนี้โชว์ในโปรไฟล์แทนคู่หู ส่วนคู่หูยังฝึกและโตต่อตามปกติ' : 'ได้จากการเป็นที่ 1 ของสัปดาห์เท่านั้น ไม่เพิ่ม EXP') + '</p><div class="btns" style="margin-top:16px">' + (n ? '<button type="button" class="btn" data-show="' + (S.show === id ? '' : id) + '" data-close>' + (S.show === id ? 'กลับไปโชว์คู่หู' : 'โชว์ในโปรไฟล์') + '</button>' : '') + '<button type="button" class="btn ghost" data-close>ปิด</button></div></div></div>');
  }

  /* ---------- ห้อง ---------- */
  function suggest(b) { // ชุดฝึกของชั้นนี้ที่ทำให้คู่หูโต
    var id = BANK[S.grade], k = banks && banks.filter(function (x) { return x.level === id; })[0], sk = R.item(b).skill; if (!k) return [];
    return Object.keys(k.pick || {}).filter(function (p) { return PARTS[p] && (sk === 'all' || R.skillOf(p) === sk); }).slice(0, 3).map(function (p) { return { url: 'exam.html?bank=' + id + '&part=' + p, name: k.label + ' ' + PARTS[p], n: k.pick[p] }; });
  }
  function vRoom() {
    var W = waiting(), L = R.levelOf(S.exp), into = Math.floor(S.exp % C.box), h = '', b = buddy(), wd = (new Date(Date.now() + 7 * 3600000).getUTCDay() + 6) % 7, lw = S.lastWeek, T = NAMES[S.title] || NAMES[''];
    if (!S.bag.opened || (pend && S.bag.opened === 1)) h += '<section class="start"><div><h2>เริ่มตรงนี้</h2><ol><li><b>1</b> สร้างตัวละครของตัวเอง</li><li><b>2</b> เปิดกล่องแรก ได้คู่หูแน่นอน</li><li><b>3</b> ทำข้อสอบ เก็บ EXP ไปเปิดกล่องถัดไป</li></ol></div><div class="btns">' + (S.dressed ? '<button type="button" class="btn" data-nav="box">เปิดกล่องแรก</button>' : '<button type="button" class="btn" data-nav="dress">สร้างตัวละคร</button><button type="button" class="btn ghost" data-nav="box">เปิดกล่องเลย</button>') + '</div></section>';
    else if (lw && !S.week.exp) h += '<section class="start"><div><h2>สัปดาห์ก่อนเธอฝึก ' + (lw.days ? lw.days + ' วัน' : 'ไปแล้ว') + '</h2><p>ตอบถูก ' + lw.right + ' ข้อ ได้ ' + lw.exp + ' EXP' + (lw.before && lw.exp > lw.before ? ' มากกว่าสัปดาห์ก่อนหน้านั้น ' + (lw.exp - lw.before) + ' EXP' : '') + '</p></div><div class="btns">' + PRAC + '</div></section>';
    h += '<h1 class="sr">ห้องของฉัน</h1><div class="room"><section class="me-card"><div>' + mine() + '</div><div class="me-t"><p class="ti" lang="en">' + T[0] + '</p><p class="dim">' + T[1] + '</p><p class="nm">' + esc(env.who.nick) + ' ' + esc(env.who.grade) + badge() + '</p><div class="lv-row"><b>เลเวล ' + L.level + '</b><span class="dim num">' + Math.floor(L.into) + '/' + L.need + '</span></div>' + bar(L.into / L.need, 'thin m') + '<button type="button" class="btn ghost block" data-nav="dress">แต่งโปรไฟล์</button></div></section><div>';
    h += '<section class="next' + (W ? ' has' : '') + '"><div>' + A.box(1) + '</div><div><h2>' + (W ? 'มี ' + W + ' กล่องรอเปิด' : 'อีก ' + (C.box - into) + ' EXP ได้กล่องถัดไป') + '</h2>' + bar(into / C.box) + '<p class="dim num">' + into + '/' + C.box + ' EXP ทำชุดไหนก็เติมแถบเดียวกัน</p><div class="btns">' + (W ? '<button type="button" class="btn" data-nav="box">เปิดกล่อง</button>' + PRAC.replace('class="btn"', 'class="btn ghost"') : PRAC) + '</div></div></section>';
    if (b) {
      var st = stage(b), g = Math.round(S.grow[b] || 0), to = C.stage[st] || 0, from = C.stage[st - 1], sk = skillTh(R.item(b).skill), sg = st < 3 ? suggest(b) : [];
      h += '<section class="bud"><button type="button" class="bud-i" data-fig="' + b + '" aria-label="ดู ' + FIGS[b][0] + '">' + A.fig(b, st) + '</button><div><h2>คู่หูฝึก: <span lang="en">' + (b === 'rex' ? 'Rex' : FIGS[b][0]) + '</span></h2><p>ขั้น' + STAGE[st] + ' ถนัด<b>' + sk + '</b></p>' +
        (st < 3 ? bar((g - from) / (to - from), 'thin') + '<p class="dim num">ฝึก' + trainTh(R.item(b).skill) + 'อีก ' + Math.max(1, to - g) + ' EXP เป็น' + STAGE[st + 1] + '</p>' : '<p class="dim">โตเต็มที่แล้ว เลือกตัวใหม่มาฝึกต่อได้</p><button type="button" class="link" data-nav="dress" data-tab="figure">เลือกคู่หู</button>') +
        (sg.length ? '<div class="sugs">' + sg.map(function (s) { return '<a href="' + s.url + '" data-exam><b>' + s.name + '</b><span>' + s.n + ' ข้อ</span></a>'; }).join('') + '</div>' : '') + '</div></section>';
    }
    h += '<section class="week"><div><h3>สัปดาห์นี้ฝึก ' + S.week.days.length + ' วัน</h3><p class="dim">' + (S.week.paid ? 'ครบ ' + C.week.days + ' วัน ได้ ' + C.week.stars + ' ดาวแล้ว' : 'ครบ ' + C.week.days + ' วันได้ ' + C.week.stars + ' ดาว วันไหนก็ได้ ไม่ต้องติดกัน') + '</p></div><div class="dots" role="img" aria-label="ฝึกแล้ว ' + S.week.days.length + ' วันในสัปดาห์นี้">' + DAYS.map(function (d, i) { return '<span class="' + (S.week.days.indexOf(i) >= 0 ? 'on ' : '') + (i === wd ? 'now' : '') + '">' + d + '</span>'; }).join('') + '</div></section></div></div>';
    if (S.awards.length) h += '<button type="button" class="claim" data-nav="champ">' + A.sssIcon('inferno') + A.sssIcon('boulder') + '<b>รางวัลที่ 1 ของสัปดาห์มาแล้ว</b><span class="btn">เปิดรับ</span></button>';
    var figs = R.ITEMS.filter(function (i) { return i.kind === 'figure'; }), n = figs.filter(function (i) { return has(i.id); }).length;
    h += '<div class="h-row"><h2>ชั้นวางคู่หู <span class="num">' + n + '/' + figs.length + '</span></h2><p class="dim">' + (n === figs.length ? 'ครบทั้งซีรีส์แล้ว เก่งมาก' : 'ซีรีส์ 1 <span lang="en">Animal Idioms</span> แต่ละตัวคือหนึ่งสำนวน') + '</p></div><div class="shelf">' + figs.map(function (i) {
      var own = has(i.id);
      return '<button type="button" class="slot ' + (own ? '' : 'lock') + (i.id === b ? ' is' : '') + '" data-fig="' + i.id + '"' + (own ? '' : ' aria-label="คู่หูที่ยังไม่เจอ ถนัด' + skillTh(i.skill) + '"') + '><span class="pic">' + A.fig(i.id, own ? stage(i.id) : 1) + '</span><span class="nm" lang="en">' + (own ? (i.id === 'rex' ? 'Rex' : FIGS[i.id][0]) : '?') + '</span><small>' + (i.id === b ? 'คู่หูตอนนี้' : skillTh(i.skill)) + '</small></button>';
    }).join('') + '</div>';
    return h;
  }
  function figDialog(id) {
    var own = has(id), it = R.item(id), f = FIGS[id], st = stage(id), h;
    if (!own) h = '<div class="fd"><div class="pic big slot lock"><span>' + A.fig(id, 1) + '</span></div><div><h2 id="dlg-h">ยังไม่เจอตัวนี้</h2><p class="mean">' + tag(it.tier) + '</p><p>ถนัด' + skillTh(it.skill) + ' เปิดเจอในกล่อง หรือแลกด้วย ' + R.tier(it.tier).price + ' ดาว</p><div class="btns" style="margin-top:16px"><button type="button" class="btn" data-nav="shop" data-close>ไปร้านดาว</button><button type="button" class="btn ghost" data-close>ปิด</button></div></div></div>';
    else h = '<div class="fd"><div class="pic big">' + A.fig(id, st) + '</div><div><h2 id="dlg-h" lang="en">' + f[0] + '</h2><p class="mean">' + f[1] + '</p><p class="ex" lang="en">' + f[2] + '</p><p>' + f[3] + '</p></div></div><div class="stg">' + [1, 2, 3].map(function (s) { return '<div class="' + (st >= s ? '' : 'off') + '"><div class="pic">' + A.fig(id, s) + '</div><b>' + STAGE[s] + '</b>' + (st >= s ? 'ได้แล้ว' : C.stage[s - 1] + ' EXP') + '</div>'; }).join('') + '</div><p>ถนัด<b>' + skillTh(it.skill) + '</b> เพราะ' + f[4] + '' + (st < 3 ? ' โตเมื่อเป็นคู่หูแล้วฝึก' + trainTh(it.skill) + ' ตอนนี้ ' + Math.round(S.grow[id] || 0) + ' จาก ' + C.stage[st] + ' EXP' : ' โตเต็มที่แล้ว') + '</p><div class="btns" style="margin-top:16px">' + (S.buddy === id ? '<button type="button" class="btn" disabled>เป็นคู่หูอยู่</button>' : '<button type="button" class="btn" data-buddy="' + id + '">ให้เป็นคู่หู</button>') + '<button type="button" class="btn ghost" data-close>ปิด</button></div>';
    show(h);
  }
  function show(h) { $('dlg-in').innerHTML = h; if (!$('dlg').open) $('dlg').showModal(); $('dlg').scrollTop = 0; }


  /* ---------- เปิดกล่อง ---------- */
  function vBox() {
    var h = '<h1 class="sr">เปิดกล่อง</h1>', into = Math.floor(S.exp % C.box);
    if (op || pend || S.boxes) h += '<div id="opening"></div>';
    else h += '<section class="wait"><div>' + A.box(1) + '</div><div><h2>อีก ' + (C.box - into) + ' EXP ได้กล่องถัดไป</h2>' + bar(into / C.box) + '<p>' + (S.today >= C.rest[1].from ? 'วันนี้ฝึกเยอะแล้ว พักได้เลย EXP ที่เก็บไว้ไม่หายไปไหน' : 'ราว ' + Math.max(1, Math.round((C.box - into) / 5)) + ' นาทีของการฝึกแบบตั้งใจ') + '</p>' + PRAC + '</div></section>';
    return h + '<div id="odds">' + vOdds() + '</div>';
  }
  function vOdds() {
    var B = pend && pend.before || S.bag, ch = R.chances(B), P = B.pity; // ระหว่างเปิด แสดงโอกาสของกล่องที่กำลังเปิด
    return '<div class="h-row"><h2>' + (pend ? 'กล่องนี้' : 'กล่องถัดไป') + 'มีโอกาสได้อะไร</h2><p class="dim">' + (B.opened ? 'เปิดไปแล้ว ' + B.opened + ' กล่อง' : 'กล่องแรกได้คู่หูระดับทั่วไปแน่นอน') + '</p></div><div class="odds">' + C.tiers.map(function (t) {
      var w = R.weights(B, t.id), left = t.pity - (P[t.id] || 0);
      return '<details><summary>' + tag(t.id) + '<b class="num">' + pct(ch[t.id]) + '</b><span class="dim">' + (!t.pity ? 'ได้เมื่อไม่ออกระดับอื่น' : !B.opened ? 'การันตีภายใน ' + t.pity + ' กล่อง' : left <= 1 ? 'กล่องถัดไปได้ระดับนี้ขึ้นไปแน่นอน' : 'อย่างช้าอีก ' + left + ' กล่องได้แน่นอน') + '</span><span class="more">ดู ' + R.ITEMS.filter(function (i) { return i.tier === t.id; }).length + ' ชิ้น</span></summary><ul>' + w.map(function (x) { return '<li class="' + (has(x.item.id) ? 'got' : '') + '"><span>' + (x.item.kind === 'figure' ? (has(x.item.id) ? '<span lang="en">' + (x.item.id === 'rex' ? 'Rex' : FIGS[x.item.id][0]) + '</span>' : 'คู่หูที่ยังไม่เจอ (' + skillTh(x.item.skill) + ')') : thOf(x.item.id)) + (has(x.item.id) ? ' มีแล้ว' : '') + '</span><span class="num">' + pct(ch[t.id] * x.p) + '</span></li>'; }).join('') + '</ul></details>';
    }).join('') + '</div><p class="dim" style="margin-top:12px">ชิ้นที่ยังไม่มีออกง่ายกว่าชิ้นที่มีแล้ว 2 เท่า ถ้าได้ของซ้ำจะเปลี่ยนเป็นดาวไว้แลกชิ้นที่อยากได้ กล่องได้จากการฝึกเท่านั้น ซื้อด้วยเงินไม่ได้</p>';
  }
  var HINT = { figure: 'หนักและกลิ้งไปมา น่าจะเป็นคู่หู', wear: 'มีอะไรขยับเบา ๆ เหมือนของใช้', frame: 'เบาและแบน เหมือนแผ่นกระดาษ', bg: 'เบาและแบน เหมือนแผ่นกระดาษ', title: 'เบามาก เหมือนการ์ดใบเดียว' };
  var STEP = [['เขย่ากล่อง', 'ลองเขย่าดู ข้างในมีอะไร'], ['ฉีกซีล', 'ลากแถบเหลืองไปทางขวา'], ['ยกฝา', 'ลากฝาขึ้นข้างบน']];
  var WAIT = ['เขย่าต่ออีกนิด', 'ใกล้แล้ว เขย่าอีก', 'เสียงเริ่มดังขึ้น'];
  function startOpening() {
    if (!$('opening') || op) return; if (!pend && !S.boxes) return;
    op = { it: pend && pend.got || null, live: !!pend, at: Date.now(), step: 0, shake: 0, tear: 0, lift: 0, busy: false, skip: false };
    $('opening').innerHTML = '<div class="stage" id="stage"><div class="rays"></div><div class="act" id="act"><div class="prize" id="prize"></div><div class="boxwrap" id="bw">' + A.box() + '</div></div><div class="ctl"><p class="hint" id="hint" aria-live="polite"></p><div class="steps" id="steps" aria-hidden="true"><i></i><i></i><i></i></div><div class="row"><button type="button" class="btn" id="o-do"></button><button type="button" class="skip" id="o-skip">ข้าม</button></div></div></div><div id="won"></div>';
    bindBox(); paintStep();
  }
  function begin() { // เขย่าครั้งแรก = ตกลงเปิด หลังบ้านตัดสินของระหว่างที่เขย่า · จำรหัสคำขอไว้ รีเฟรชกลางคันได้ของชิ้นเดิม
    if (!op) return; if (op.live) { if (op.fail) { op.fail = false; ask(); } return; } var kept = env.pend(); op.live = true; op.at = Date.now();
    if (kept) { pend = kept; op.it = kept.got || null; if (op.it) return; } // อีกแท็บเปิดค้างไว้
    else { pend = { req: uid(), before: JSON.parse(JSON.stringify(S.bag)) }; S.boxes--; env.pend(pend); }
    if ($('odds')) $('odds').innerHTML = vOdds(); chrome(); ask();
  }
  function ask() {
    var me = key, p = pend; if (!p || p.busy) return; p.busy = true;
    send('open', { req: p.req }).then(function (r) {
      p.busy = false; if (key !== me || pend !== p) return; p.got = r.got; env.pend({ req: p.req, before: p.before, got: r.got });
      if (op && op.live) op.it = r.got; take(r, true); chrome(); if (op && op.live) ready(); else if (view !== 'box') refresh();
    }, function (e) {
      p.busy = false; if (key !== me || pend !== p) return;
      if (e.why !== 'net') { pend = null; env.pend(null); op = null; if (e.state) S = e.state; refresh('force'); toast(e.why === 'no-box' ? 'กล่องนี้เปิดไปแล้วในอีกหน้าต่าง' : MSG[e.why] || MSG.net); return; }
      if (op && op.live && $('hint')) { op.fail = true; op.skip = false; paintStep('เน็ตสะดุด กล่องยังอยู่ ลองอีกครั้ง'); $('o-do').textContent = 'ลองอีกครั้ง'; } else note(MSG.net, true);
    });
  }
  function q(s) { return $('stage') && $('stage').querySelector(s); }
  function paintStep(hint) { if (!op || !$('hint')) return; $('hint').textContent = hint || STEP[op.step][1]; $('o-do').textContent = STEP[op.step][0]; [].forEach.call($('steps').children, function (e, i) { e.className = i <= op.step ? 'on' : ''; }); }
  function pose(rot, x, y) { var b = q('.box-svg'); if (b) b.style.transform = 'translate(' + (x || 0) + 'px,' + (y || 0) + 'px) rotate(' + (rot || 0) + 'deg)'; }
  function shakeTick(n) { // แต่ละจังหวะบอกใบ้ตามของจริงข้างใน · ยังไม่รู้ผล เขย่าต่อได้เรื่อย ๆ
    begin(); if (!op) return; op.shake += n; sound('rattle');
    if (op.shake >= 3 && !op.it) paintStep(Date.now() - op.at > 7000 ? 'กล่องกำลังมา เขย่าต่อได้' : WAIT[op.shake % WAIT.length]);
    else if (op.shake >= 3) { op.step = 1; paintStep(op.it.tier === 'epic' || op.it.tier === 'secret' ? 'กล่องนี้สั่นแปลก ๆ ฉีกซีลเลย' : 'ได้ยินชัดแล้ว ฉีกซีลเลย'); }
    else paintStep(op.shake >= 2 ? op.it ? HINT[op.it.kind] : 'มีอะไรขยับอยู่ข้างใน' : 'มีเสียงกุกกัก เขย่าอีก');
  }
  function setTear(t) { op.tear = Math.max(0, Math.min(1, t)); var s = q('.bx-strip'), tab = q('.bx-tab'); if (!s) return; s.style.clipPath = 'inset(-10% 0 -10% ' + op.tear * 100 + '%)'; tab.style.transform = 'translate(' + op.tear * 222 + 'px,' + Math.sin(op.tear * 9) * 4 + 'px) rotate(' + op.tear * 8 + 'deg)'; }
  function ready() { // ผลมาถึงแล้ว
    if (!op) return; if (op.skip) return reveal(true);
    if (op.step === 0 && op.shake >= 3) { op.step = 1; paintStep(op.it.tier === 'epic' || op.it.tier === 'secret' ? 'กล่องนี้สั่นแปลก ๆ ฉีกซีลเลย' : 'ได้ยินชัดแล้ว ฉีกซีลเลย'); }
  }
  function torn() { op.step = 2; sound('tear'); var s = q('.bx-seal'); s.style.transition = calm.matches ? '' : 'transform 420ms ease-in, opacity 420ms'; s.style.transform = 'translate(60px,190px) rotate(24deg)'; s.style.opacity = 0; paintStep(); }
  function setLift(v) { op.lift = Math.max(0, v); var l = q('.bx-lid'); if (l) l.style.transform = 'translateY(' + -op.lift + 'px) rotate(' + -op.lift * .05 + 'deg)'; }
  function tween(ms, fn, done) { var t0 = performance.now(), me = op; if (calm.matches || document.hidden) { fn(1); done && done(); return; } me.busy = true; (function f(t) { if (op !== me || !$('stage')) return; var k = Math.min(1, Math.max(0, t - t0) / ms); fn(k); if (k < 1) requestAnimationFrame(f); else { me.busy = false; done && done(); } })(t0); }
  function doStep() {
    if (!op || op.busy || op.step > 2) return;
    if (op.step === 0) tween(360, function (k) { pose(Math.sin(k * 19) * 9 * (1 - k), Math.sin(k * 15) * 14 * (1 - k)); }, function () { shakeTick(1); });
    else if (op.step === 1) { var a = op.tear; tween(480, function (k) { setTear(a + (1 - a) * k); }, torn); }
    else { var b = op.lift; tween(220, function (k) { setLift(b + (110 - b) * k); }, burst); }
  }
  function bindBox() {
    var w = $('bw'), d = null;
    w.addEventListener('pointerdown', function (e) { if (!op || op.busy || op.step > 2) return; d = { x: e.clientX, y: e.clientY, lx: e.clientX, t: op.tear, l: op.lift, s: 280 / w.getBoundingClientRect().width, id: e.pointerId, step: op.step }; try { w.setPointerCapture(e.pointerId); } catch (x) { /* ไม่รองรับก็ลากต่อได้ */ } });
    w.addEventListener('pointermove', function (e) {
      if (!d || e.pointerId !== d.id || !op || op.busy) return;
      var dx = e.clientX - d.x, dy = e.clientY - d.y;
      if (d.step !== op.step) return; // จบขั้นแล้ว ต้องปล่อยนิ้วก่อนเริ่มขั้นถัดไป
      if (op.step === 0) { var m = e.clientX - d.lx; op.run = (op.run || 0) + Math.abs(m); d.lx = e.clientX; pose(Math.max(-16, Math.min(16, dx * .16)), Math.max(-60, Math.min(60, dx * .5)), Math.max(-30, Math.min(0, dy * .4))); if (op.run > 150) { op.run = 0; shakeTick(1); } // สะสมข้ามการปัดหลายครั้ง ปัดสั้น ๆ ก็นับ
      }
      else if (op.step === 1) { setTear(d.t + dx * d.s / 222); if (op.tear >= .96) { setTear(1); torn(); } }
      else if (op.step === 2) { setLift(d.l - dy * d.s); if (op.lift > 100) burst(); }
    });
    function up(e) {
      if (!d || e.pointerId !== d.id) return; var moved = Math.abs(e.clientX - d.x) + Math.abs(e.clientY - d.y), st = d.step; d = null;
      if (!op) return; var b = q('.box-svg');
      if (b && !calm.matches) { b.style.transition = 'transform 320ms cubic-bezier(.22,1,.36,1)'; setTimeout(function () { b.style.transition = ''; }, 330); } pose(0);
      if (moved < 6 && e.type === 'pointerup' && st === op.step) return doStep(); // แตะเฉย ๆ ก็เล่นได้
      if (op.step === 2 && st === 2 && op.lift < 100) { var l = op.lift; tween(160, function (k) { setLift(l * (1 - k)); }); }
    }
    w.addEventListener('pointerup', up); w.addEventListener('pointercancel', up);
    $('o-do').addEventListener('click', doStep); $('o-skip').addEventListener('click', function () { if (!op || op.step > 3) return; begin(); if (!op) return; if (op.it) return reveal(true); op.skip = true; paintStep('กำลังเปิดให้'); });
  }
  function burst() { // ฝาลอยออก กล่องหล่นลง ของลอยขึ้นเป็นเงา แล้วค่อยเห็นสี
    if (!op || op.step > 2) return; op.step = 3; sound('pop'); $('o-do').style.visibility = 'hidden';
    var l = q('.bx-lid'), w = $('bw'), me = op, big = op.it.tier === 'secret';
    if (calm.matches || !w.animate) return reveal();
    l.animate([{ transform: 'translateY(' + -op.lift + 'px)' }, { transform: 'translate(70px,-330px) rotate(38deg)' }], { duration: 420, easing: 'cubic-bezier(.3,.6,.5,1)', fill: 'forwards' });
    if (big) { // ตัวลับ: เสียงฝีเท้าก่อน
      $('hint').textContent = 'เดี๋ยวนะ มีเสียงฝีเท้า';
      [350, 800, 1250].forEach(function (t) { setTimeout(function () { if (op !== me || me.step > 3 || !$('stage')) return; sound('step'); $('act').animate([{ transform: 'translateY(0)' }, { transform: 'translateY(12px)' }, { transform: 'translateY(-4px)' }, { transform: 'none' }], { duration: 260 }); }, t); });
    } else $('hint').textContent = 'นั่นไง';
    setTimeout(function () { if (op === me && me.step === 3) reveal(); }, big ? 1750 : 380);
  }
  function reveal(quick) {
    if (!op || op.step > 3 || !$('stage')) return; op.step = 4; var me = op, it = op.it, st = $('stage'), p = $('prize'), w = $('bw'), slow = !quick && !calm.matches && p.animate;
    p.innerHTML = '<div class="in">' + (it.kind === 'title' ? '<div class="ti-card" lang="en">' + NAMES[it.id][0] + '</div>' : pic(it.id, it.kind === 'figure' ? Math.max(1, stage(it.id)) : 2)) + '</div>';
    st.dataset.tier = it.tier; p.style.visibility = 'visible'; $('steps').style.visibility = 'hidden';
    pend = null; env.pend(null); // เห็นของแล้ว หลังบ้านบันทึกไว้ตั้งแต่ก่อนเปิดฉาก
    setTimeout(function () { if ($('odds')) $('odds').innerHTML = vOdds(); }, slow ? 1200 : 0);
    function end() { if (op !== me || !$('stage')) return; $('hint').textContent = it.dup ? 'มี ' + thOf(it.id) + ' แล้ว เปลี่ยนเป็น ' + it.stars + ' ดาว' : 'ได้ ' + thOf(it.id); won(it); }
    if (!slow) { w.style.visibility = 'hidden'; st.classList.add('won'); return end(); }
    w.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateY(260px)', opacity: 0 }], { duration: 420, easing: 'ease-in', fill: 'forwards' });
    p.firstChild.animate([{ transform: 'translateY(120px) scale(.35)', filter: 'brightness(0)' }, { transform: 'translateY(-10px) scale(1.04)', filter: 'brightness(0)', offset: .55 }, { transform: 'none', filter: 'brightness(0)', offset: .8 }, { transform: 'scale(1.1)', filter: 'brightness(1.6)', offset: .86 }, { transform: 'none', filter: 'brightness(1)' }], { duration: it.tier === 'common' ? 1000 : 1350, easing: 'ease-out' });
    setTimeout(function () { if (op !== me || !$('stage')) return; st.classList.add('won'); sound(it.tier === 'common' ? 'win' : 'big'); if (it.tier !== 'common') bits(it.tier === 'rare' ? 22 : 44); end(); }, it.tier === 'common' ? 840 : 1130);
  }
  function bits(n) { var a = $('act'), c = ['#f2c230', '#fff', '#c9365c', '#2f8089'], i; for (i = 0; i < n; i++) { (function () { var b = document.createElement('i'), x = (Math.random() - .5) * Math.min(760, innerWidth), y = -80 - Math.random() * 190; b.className = 'bit'; b.style.background = c[i % 4]; a.appendChild(b); b.animate([{ transform: 'none', opacity: 1 }, { transform: 'translate(' + x * .7 + 'px,' + y + 'px) rotate(' + x + 'deg)', opacity: 1, offset: .4 }, { transform: 'translate(' + x + 'px,320px) rotate(' + x * 3 + 'deg)', opacity: 0 }], { duration: 1500 + Math.random() * 900, easing: 'cubic-bezier(.2,.7,.6,1)' }).onfinish = function () { b.remove(); }; })(); } }
  function won(it) {
    var f = nameOf(it.id), fig = it.kind === 'figure', use = { figure: 'ให้เป็นคู่หู', wear: 'ใส่เลย', frame: 'ใช้กรอบนี้', bg: 'ใช้พื้นหลังนี้', title: 'ใช้ฉายานี้' }[it.kind], on = fig && S.buddy === it.id;
    $('won').innerHTML = '<section class="prize-t"><div><p>' + tag(it.tier) + ' <span class="dim">' + KINDS[it.kind] + (fig ? ' ถนัด' + skillTh(R.item(it.id).skill) : '') + '</span></p><h2 lang="en" id="won-h" tabindex="-1">' + f[0] + '</h2><p class="mean">' + f[1] + '</p>' + (fig ? '<p class="ex" lang="en">' + f[2] + '</p><p>' + f[3] + '</p>' : '') + (it.dup ? '<p style="margin-top:8px">' + A.star() + ' ของซ้ำเปลี่ยนเป็น ' + it.stars + ' ดาว ตอนนี้มี ' + stars() + ' ดาว</p>' : '') + (fig && !it.dup ? '<div class="stg sm">' + [1, 2, 3].map(function (n) { return '<div class="' + (stage(it.id) >= n ? '' : 'off') + '"><div class="pic">' + A.fig(it.id, n) + '</div><b>' + STAGE[n] + '</b></div>'; }).join('') + '</div><p>' + (on ? 'ตัวนี้เป็นคู่หูของเธอแล้ว ' : 'เลือกเป็นคู่หู แล้ว') + 'ฝึก' + trainTh(R.item(it.id).skill) + 'ครบ ' + C.stage[1] + ' EXP จะเลื่อนเป็นมือโปร</p>' : '') + '</div><div class="btns">' + (S.boxes ? '<button type="button" class="btn" id="o-again">เปิดอีกกล่อง (' + S.boxes + ')</button>' : PRAC) + (on ? '' : '<button type="button" class="btn ghost" data-use="' + it.id + '">' + use + '</button>') + '<button type="button" class="btn ghost" data-nav="room">ไปดูในห้อง</button></div></section>';
    $('o-do').parentNode.style.visibility = 'hidden'; chrome();
    if (!root.activeElement || ($('stage') && $('stage').contains(root.activeElement))) $('won-h').focus({ preventScroll: true });
    op = null;
  }
  function use(id) { var k = R.item(id).kind; undo = null; if (k === 'figure') { S.buddy = id; S.show = ''; } else if (k === 'wear') S.kid[A.SLOT[id]] = id; else S[k] = id; dressed(); chrome(); toast(k === 'figure' ? 'เปลี่ยนคู่หูแล้ว' : 'ใส่ในโปรไฟล์แล้ว'); }

  /* ---------- เสียง (ปิดไว้จนกว่าจะเปิดเอง) ---------- */
  var ac = null;
  function sound(n) {
    if (!loud) return;
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume();
      var t = ac.currentTime, note = function (f, at, d, type, v, to) { var o = ac.createOscillator(), g = ac.createGain(); o.type = type || 'triangle'; o.frequency.setValueAtTime(f, t + at); if (to) o.frequency.exponentialRampToValueAtTime(to, t + at + d); g.gain.setValueAtTime(v || .12, t + at); g.gain.exponentialRampToValueAtTime(.001, t + at + d); o.connect(g); g.connect(ac.destination); o.start(t + at); o.stop(t + at + d); };
      var noise = function (at, d, v, hz) { var b = ac.createBuffer(1, ac.sampleRate * d, ac.sampleRate), c = b.getChannelData(0), i; for (i = 0; i < c.length; i++) c[i] = (Math.random() * 2 - 1) * (1 - i / c.length); var s = ac.createBufferSource(), g = ac.createGain(), f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = hz; s.buffer = b; g.gain.value = v; s.connect(f); f.connect(g); g.connect(ac.destination); s.start(t + at); };
      if (n === 'rattle') { noise(0, .06, .5, 900); noise(.09, .05, .4, 1200); noise(.17, .06, .3, 800); } else if (n === 'tear') noise(0, .35, .5, 3200); else if (n === 'pop') note(180, 0, .16, 'sine', .25, 520); else if (n === 'step') note(70, 0, .28, 'sine', .5, 38);
      else if (n === 'win') [523, 659, 784].forEach(function (f, i) { note(f, i * .08, .3); }); else if (n === 'big') [523, 659, 784, 1047, 1319].forEach(function (f, i) { note(f, i * .09, .45); });
    } catch (e) { /* ไม่มีเสียงก็เล่นต่อได้ */ }
  }

  /* ---------- หน้า: แต่งโปรไฟล์ ---------- */
  function vDress() {
    var T = [['kid', 'ตัวละคร'], ['figure', 'คู่หู'], ['frame', 'กรอบ'], ['bg', 'พื้นหลัง'], ['title', 'ฉายา'], ['sss', 'SSS+']];
    return '<h1 class="sr">แต่งโปรไฟล์</h1><div class="dress"><div class="dress-l"><div>' + mine() + '</div><div class="btns"><button type="button" class="btn" id="d-rand">สุ่มหน้าตา</button><button type="button" class="btn ghost" id="d-undo"' + (undo ? '' : ' disabled') + '>ย้อนกลับ</button></div></div><div><div class="seg" role="group" aria-label="ส่วนที่แต่ง" style="margin-top:0">' + T.map(function (t) { return '<button type="button" data-tab="' + t[0] + '" aria-pressed="' + (tabNow === t[0]) + '">' + t[1] + '</button>'; }).join('') + '</div>' + (tabNow === 'kid' ? dKid() : tabNow === 'sss' ? dTop() : dItems(tabNow)) + '</div></div>';
  }
  function dKid() {
    var k = S.kid;
    function prev(o) { var c = JSON.parse(JSON.stringify(k)), x; for (x in o) c[x] = o[x]; return c; }
    function grid(title, key, list, head) { return '<fieldset class="grp"><h3>' + title + '</h3><div class="pk">' + list.map(function (v) { var o = {}; o[key] = v[0]; if (key === 'hair') o.head = ''; var lock = /^we-/.test(v[0]) && !has(v[0]); return '<button type="button" class="' + (lock ? 'no' : '') + '" data-k="' + key + '" data-v="' + v[0] + '" aria-pressed="' + (k[key] === v[0]) + '"' + (lock ? ' data-lock="' + v[0] + '"' : '') + '><span class="pv">' + (head ? A.face(prev(o)).replace('class="face"', 'class="fig"') : A.avatar(prev(o))) + '</span><span>' + (v[1] || NAMES[v[0]][1]) + (lock ? '<br>อยู่ในกล่อง' : '') + '</span></button>'; }).join('') + '</div></fieldset>'; }
    function sw(title, key, cols) { return '<fieldset class="grp"><h3>' + title + '</h3><div class="sw">' + cols.map(function (c, i) { return '<button type="button" data-k="' + key + '" data-v="' + i + '" aria-pressed="' + (k[key] === i) + '" aria-label="' + title + ' แบบที่ ' + (i + 1) + '" style="--sw:' + c + '"></button>'; }).join('') + '</div></fieldset>'; }
    function idx(a) { return a.map(function (x, i) { return [i, x[0]]; }); } function keys(o) { return Object.keys(o).map(function (x) { return [x, o[x][0]]; }); }
    return sw('สีผิว', 'skin', A.SKIN) + grid('ทรงผม', 'hair', idx(A.HAIR), 1) + sw(k.hair === 8 ? 'สีผ้าคลุม' : 'สีผม', 'hairc', A.HAIRC) + grid('หน้าตา', 'face', idx(A.FACE), 1) + grid('แว่น', 'glass', idx(A.GLASS), 1) + grid('ชุด', 'wear', keys(A.WEAR)) + sw('สีชุด', 'color', A.CLOTH) + grid('ของสวมหัว', 'head', keys(A.HEAD), 1) + grid('ของในมือ', 'hand', keys(A.HAND));
  }
  function dTop() { return '<p class="dim" style="margin-bottom:12px">ตัว SSS+ โชว์แทนคู่หูในโปรไฟล์ คู่หูยังฝึกและโตต่อตามปกติ</p><div class="pk wide"><button type="button" data-show="" aria-pressed="' + !S.show + '"><span class="pv">' + (buddy() ? A.fig(buddy(), stage(buddy())) : A.avatar(S.kid)) + '</span><span>โชว์คู่หู</span></button>' + R.SSS.map(function (id) { var o = S.top[id]; return '<button type="button" class="' + (o ? '' : 'no') + '" ' + (o ? 'data-show' : 'data-top') + '="' + id + '" aria-pressed="' + (S.show === id) + '"><span class="pv">' + A.sss(id, o - 1, '', true) + '</span><span><span lang="en">' + TOP[id][0] + '</span>' + (o ? '' : '<br>รางวัลที่ 1') + '</span></button>'; }).join('') + '</div>'; }
  function dItems(kind) {
    var cur = kind === 'figure' ? S.buddy : S[kind], list = R.ITEMS.filter(function (i) { return i.kind === kind; }).sort(function (a, b) { return has(b.id) - has(a.id); });
    if (kind === 'title') return '<div class="til"><button type="button" data-set="title" data-v="" aria-pressed="' + !cur + '"><b lang="en">' + NAMES[''][0] + '</b><span>' + NAMES[''][1] + '</span></button>' + list.map(function (i) { var o = has(i.id); return '<button type="button" class="' + (o ? '' : 'no') + '" data-set="title" data-v="' + i.id + '"' + (o ? '' : ' data-lock="' + i.id + '"') + ' aria-pressed="' + (cur === i.id) + '"><b lang="en">' + NAMES[i.id][0] + '</b><span>' + NAMES[i.id][1] + (o ? '' : ' (อยู่ในกล่อง)') + '</span></button>'; }).join('') + '</div>';
    var h = kind === 'figure' ? (S.buddy ? '' : '<p class="dim" style="margin-bottom:12px">ยังไม่มีคู่หู เปิดกล่องแรกก่อนนะ</p>') : '<button type="button" data-set="' + kind + '" data-v="" aria-pressed="' + !cur + '"><span class="pv sc">' + (kind === 'bg' ? A.scene('', null) : A.scene('', '')) + '</span><span>แบบเริ่มต้น</span></button>';
    return (kind === 'figure' ? h : '') + '<div class="pk wide">' + (kind === 'figure' ? '' : h) + list.map(function (i) { var o = has(i.id); return '<button type="button" class="' + (o ? '' : 'no') + '" data-set="' + kind + '" data-v="' + i.id + '"' + (o ? '' : ' data-lock="' + i.id + '"') + ' aria-pressed="' + (cur === i.id) + '"><span class="pv ' + (kind === 'figure' ? '' : 'sc') + '">' + pic(i.id, o ? stage(i.id) : 1) + '</span><span>' + (kind === 'figure' ? (o ? '<span lang="en">' + (i.id === 'rex' ? 'Rex' : FIGS[i.id][0]) + '</span><br>' : '') + skillTh(i.skill) : NAMES[i.id][1]) + (o ? '' : '<br>อยู่ในกล่อง') + '</span></button>'; }).join('') + '</div>';
  }
  function randomKid() {
    function r(n) { return Math.floor(Math.random() * n); } function one(o) { var a = Object.keys(o).filter(function (x) { return !/^we-/.test(x) || has(x); }); return a[r(a.length)]; }
    undo = JSON.parse(JSON.stringify(S.kid));
    S.kid = { skin: r(A.SKIN.length), hair: r(A.HAIR.length), hairc: r(A.HAIRC.length), face: r(A.FACE.length), glass: Math.random() < .6 ? 0 : r(A.GLASS.length), wear: one(A.WEAR), color: r(A.CLOTH.length), head: Math.random() < .5 ? '' : one(A.HEAD), hand: Math.random() < .5 ? '' : one(A.HAND) };
  }

  /* ---------- หน้า: ร้านดาว ---------- */
  function vShop() {
    var h = '<div class="h-row" style="margin-top:0;border:0;padding:0"><h1>ร้านดาว</h1><p class="purse">' + A.star() + '<span class="num">' + stars() + ' ดาว</span></p></div><p class="dim">ดาวมาจากของซ้ำ เลเวลที่ขึ้น (' + C.level.stars + ' ดาว) และการฝึกครบ ' + C.week.days + ' วันในสัปดาห์ (' + C.week.stars + ' ดาว) ของในร้านไม่หมดอายุ ค่อย ๆ เก็บได้</p>', any = false;
    Object.keys(KINDS).forEach(function (k) {
      var a = R.ITEMS.filter(function (i) { return i.kind === k && !has(i.id); }); if (!a.length) return; any = true;
      h += '<div class="h-row"><h2>' + KINDS[k] + '</h2><p class="dim">ยังขาด ' + a.length + ' ชิ้น</p></div><div class="goods">' + a.map(function (i) { var p = R.tier(i.tier).price, n = nameOf(i.id); return '<div class="good' + (i.id === 'rex' ? ' lock' : '') + '"><div class="pv">' + (k === 'title' ? '<span class="tt" lang="en">' + n[0] + '</span>' : pic(i.id)) + '</div><p class="nm"' + (k === 'figure' ? ' lang="en"' : '') + '>' + (k === 'figure' ? thOf(i.id) : n[1]) + '</p>' + tag(i.tier) + '<button type="button" class="btn ' + (stars() >= p ? '' : 'ghost') + '" data-buy="' + i.id + '" aria-label="แลก ' + thOf(i.id) + ' ' + p + ' ดาว"' + (stars() >= p ? '' : ' disabled') + '>' + A.star() + p + '</button></div>'; }).join('') + '</div>';
    });
    return h + (any ? '' : '<p class="empty" style="margin-top:24px">มีครบทุกชิ้นแล้ว ดาวที่เหลือเก็บไว้ใช้กับซีรีส์ต่อไป</p>');
  }
  function buyDialog(id) { var i = R.item(id), p = R.tier(i.tier).price; show('<h2 id="dlg-h">แลก ' + thOf(id) + ' ด้วย ' + p + ' ดาว</h2><p>แลกแล้วจะเหลือ ' + (stars() - p) + ' ดาว</p><div class="btns" style="margin-top:20px"><button type="button" class="btn" data-pay="' + id + '">แลกเลย</button><button type="button" class="btn ghost" data-close>ยังก่อน</button></div>'); }
  function pay(id, b) {
    var me = key, n = nameOf(id), k = R.item(id).kind; if (pay.busy) return; pay.busy = true; b.disabled = true; b.textContent = 'กำลังแลก'; if (pay.id !== id) { pay.id = id; pay.req = uid(); }
    send('buy', { id: id, req: pay.req }).then(function (r) {
      pay.busy = false; pay.id = ''; if (key !== me) return; take(r); if (!$('dlg').open) return toast('ได้ ' + thOf(id) + ' แล้ว');
      show('<div class="fd"><div class="pic big">' + (k === 'title' ? '<p class="tt" lang="en">' + n[0] + '</p>' : pic(id)) + '</div><div><h2 id="dlg-h" lang="en">' + n[0] + '</h2><p class="mean">' + n[1] + '</p>' + (k === 'figure' ? '<p class="ex" lang="en">' + n[2] + '</p><p>' + n[3] + '</p>' : '') + '<div class="btns gap"><button type="button" class="btn" data-use="' + id + '" data-close>' + (k === 'figure' ? 'ให้เป็นคู่หู' : 'ใช้เลย') + '</button><button type="button" class="btn ghost" data-close>ปิด</button></div></div></div>');
    }, function (e) {
      pay.busy = false; if (key !== me) return; if (e.why !== 'net') pay.id = ''; if (e.state) take(e);
      if ($('dlg').open) $('dlg').close(); toast(e.why === 'cannot-buy' ? 'มีชิ้นนี้แล้ว อาจอยู่ในกล่องที่เปิดค้างไว้' : e.why === 'no-stars' ? 'ดาวยังไม่พอ' : 'ยังแลกไม่ได้ ดาวไม่หาย ลองอีกครั้งได้เลย');
    });
  }

  /* ---------- โครงหน้าต่าง ---------- */
  var VIEWS = { room: ['ห้อง', vRoom], box: ['เปิดกล่อง', vBox], dress: ['แต่งตัว', vDress], shop: ['ร้านดาว', vShop], champ: ['ที่ 1', vChamp] };
  function chrome() {
    var n = S ? waiting() : 0;
    [].forEach.call($('tabs').children, function (b) {
      var v = b.getAttribute('data-nav'), on = v === view, c = v === 'box' ? n : v === 'champ' && S ? S.awards.length : 0;
      b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; b.innerHTML = VIEWS[v][0] + (c ? '<span class="n" aria-label="' + c + (v === 'box' ? ' กล่อง' : ' รางวัล') + '">' + c + '</span>' : '');
    });
    $('sound').innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9z' + (loud ? 'M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11' : 'M17 10l5 5M22 10l-5 5') + '"/></svg>'; $('sound').setAttribute('aria-pressed', String(loud)); $('sound').setAttribute('aria-label', loud ? 'ปิดเสียง' : 'เปิดเสียง');
  }
  function sel(e) { // จำปุ่มที่โฟกัสไว้ วาดใหม่แล้วคืนให้ คนใช้คีย์บอร์ดจะไม่หลุดตำแหน่ง
    if (!e || !$('view').contains(e)) return ''; if (e.id) return '#' + e.id; var s = ''; [].forEach.call(e.attributes, function (a) { if (/^data-/.test(a.name) && a.name !== 'data-lock') s += '[' + a.name + '="' + a.value + '"]'; }); return s;
  }
  function refresh(how) {
    if (!S) return; if (view === 'box' && op && how !== 'force') return chrome();
    var v = $('view'), f = sel(root.activeElement), y = v.scrollTop, d = [].map.call(v.querySelectorAll('details'), function (x) { return x.open; });
    if (view === 'box' && op && !op.live) op = null;
    chrome(); v.innerHTML = VIEWS[view][1](); [].forEach.call(v.querySelectorAll('details'), function (x, i) { if (d[i]) x.open = true; });
    if (view === 'box') startOpening(); v.scrollTop = y; var e = f && v.querySelector(f); if (e) e.focus({ preventScroll: true });
  }
  function go(v, focus) { op = null; view = v; $('wrap').setAttribute('data-view', v); $('view').setAttribute('aria-labelledby', 't-' + v); if (S) refresh('force'); else chrome(); $('view').scrollTop = 0; if (focus) $('view').focus({ preventScroll: true }); }
  function needBox(id) { toast('ชิ้นนี้อยู่ในกล่อง หรือแลกที่ร้านดาว ' + R.tier(R.item(id).tier).price + ' ดาว'); }

  function build(css) {
    var host = document.createElement('div'); host.id = 'rx-host'; document.body.appendChild(host); root = host.attachShadow({ mode: 'open' });
    root.innerHTML = '<div id="wrap"><dialog id="main" aria-labelledby="ttl"><div class="dlg-h"><h2 id="ttl" tabindex="-1">กล่อง Rex</h2><span class="sub" id="sub"></span><button type="button" class="tool" id="sound"></button><button type="button" class="tool" id="shut" aria-label="ปิด"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg></button></div><div class="bk-tabs" id="tabs" role="tablist" aria-label="กล่อง Rex">' + Object.keys(VIEWS).map(function (v) { return '<button type="button" role="tab" id="t-' + v + '" aria-controls="view" data-nav="' + v + '"></button>'; }).join('') + '</div><div class="net" id="net" role="status" hidden></div><div class="pg" id="view" role="tabpanel" tabindex="-1"></div><div class="toast" id="toast" role="status"></div></dialog><dialog id="dlg" aria-labelledby="dlg-h"><div class="dlg-in" id="dlg-in"></div></dialog></div>';
    root.addEventListener('click', click);
    $('main').addEventListener('cancel', function (e) { e.preventDefault(); env.close(); });
    $('main').addEventListener('click', function (e) { if (e.target === this) env.close(); });
    $('dlg').addEventListener('click', function (e) { if (e.target === this) this.close(); });
    $('tabs').addEventListener('keydown', function (e) { var k = { ArrowRight: 1, ArrowLeft: -1 }[e.key], all = Object.keys(VIEWS); if (!k) return; e.preventDefault(); go(all[(all.indexOf(view) + k + all.length) % all.length]); $('t-' + view).focus(); });
    window.addEventListener('pagehide', function () { if (env && $('main').open) flush(); });
    window.addEventListener('online', function () { if (env && $('main').open && !$('net').hidden) load(); });
    return new Promise(function (ok, no) { var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = css; l.onload = ok; l.onerror = function () { host.remove(); root = null; no(new Error('css')); }; root.insertBefore(l, root.firstChild); });
  }
  function click(e) {
    var b = e.target.closest('button, a'), d; if (!b) return; d = b.dataset;
    if (d.close !== undefined) $('dlg').close();
    if (b.id === 'shut') return env.close();
    if (b.id === 'again') { if (pend && !pend.got) { note(''); return ask(); } return load(); }
    if (b.id === 'sound') { loud = !loud; try { localStorage.setItem('rex.sound', loud ? '1' : ''); } catch (x) { /* ไม่จำก็ได้ */ } chrome(); return sound('win'); }
    if (d.home !== undefined || d.exam !== undefined) { // ออกไปทำข้อสอบในนามคนที่กำลังเปิดอยู่
      e.preventDefault(); var url = b.getAttribute('href'), stay = d.home !== undefined && env.home; flush();
      try { localStorage.setItem('exam.student', JSON.stringify({ grade: env.who.grade, nick: env.who.nick })); } catch (x) { /* ไม่จำก็ได้ */ }
      return env.close(function () { if (stay) { var t = document.getElementById('set-title'); if (t) t.scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth', block: 'start' }); } else location.href = url; });
    }
    if (!S) return d.nav ? go(d.nav) : undefined;
    if (d.nav) { if (d.tab) tabNow = d.tab; if (b.id === 'c-next') { go('champ'); return $('crown-h').focus({ preventScroll: true }); } return go(d.nav, b.getAttribute('role') !== 'tab'); }
    if (d.fig) return figDialog(d.fig);
    if (d.top) return topDialog(d.top);
    if (d.show !== undefined) { S.show = d.show; dressed(); toast(d.show ? 'โชว์ ' + TOP[d.show][0] + ' แล้ว' : 'กลับไปโชว์คู่หูแล้ว'); if ($('cs')) { b.disabled = true; return chrome(); } return refresh(); }
    if (d.crown) return claim(d.crown, d.star === '1', b);
    if (d.buddy) { use(d.buddy); $('dlg').close(); return refresh(); }
    if (d.use) { use(d.use); if (view === 'box') { b.disabled = true; b.textContent = 'ใช้อยู่'; } else refresh(); return; }
    if (d.tab) { tabNow = d.tab; return refresh(); }
    if (d.lock) return needBox(d.lock);
    if (d.k) { undo = JSON.parse(JSON.stringify(S.kid)); S.kid[d.k] = /^(wear|head|hand)$/.test(d.k) ? d.v : +d.v; dressed(); return refresh(); }
    if (d.set) { if (d.set === 'figure') S.show = ''; S[d.set === 'figure' ? 'buddy' : d.set] = d.v; dressed(); return refresh(); }
    if (d.buy) return buyDialog(d.buy);
    if (d.pay) return pay(d.pay, b);
    if (b.id === 'o-again') { op = null; refresh('force'); $('view').scrollTop = 0; if ($('o-do')) $('o-do').focus({ preventScroll: true }); return; }
    if (b.id === 'd-rand') { randomKid(); dressed(); return refresh(); }
    if (b.id === 'd-undo') { var t = S.kid; S.kid = undo; undo = t; dressed(); return refresh(); }
  }

  window.RexUI = {
    open: function (o) {
      return (root ? Promise.resolve() : build(o.css)).then(function () {
        env = o; key = o.key + '#' + uid(); S = o.cached ? o.cached.state : null; board = o.cached ? o.cached.board : null; pend = o.pend(); op = null; undo = null; dirty = sending = false; pay.busy = claim.busy = false; pay.id = claim.req = ''; tabNow = 'kid';
        try { loud = localStorage.getItem('rex.sound') === '1'; } catch (e) { loud = false; }
        $('wrap').setAttribute('data-mode', document.documentElement.getAttribute('data-mode') || 'light'); $('sub').textContent = o.who.nick + ' ' + o.who.grade; $('view').innerHTML = S ? '' : '<div class="loading" role="status" aria-label="กำลังโหลด"><i></i><i></i><i></i></div>';
        $('main').showModal(); go(o.tab && VIEWS[o.tab] ? o.tab : 'room'); $('ttl').focus({ preventScroll: true }); load();
        if (!banks) fetch('exams/index.json').then(function (r) { return r.json(); }).then(function (x) { banks = x.banks; if (view === 'room') refresh(); }).catch(function () { /* ไม่มีชุดแนะนำก็เล่นได้ */ });
      });
    },
    back: function () { if (!$('dlg').open) return false; $('dlg').close(); return true; },
    hide: function () { if (S) { flush(); try { env.put({ pic: mine() }); } catch (e) { /* ใช้ภาพเดิม */ } } op = null; key = ''; if ($('dlg').open) $('dlg').close(); $('main').close(); $('view').innerHTML = ''; env.closed(); }
  };
})();
