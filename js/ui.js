/* ui.js — โหมดขาว/ดำ, ขนาดตัวอักษร, ไอคอน และคำคมหน้าแรก (ใช้ร่วมทุกหน้า รวมห้องพักครู) */
(function () {
  'use strict';
  var root = document.documentElement;
  var SCALES = [0.9, 1, 1.12, 1.25, 1.4];

  function get(k, d) { try { return localStorage.getItem(k) || d; } catch (e) { return d; } }
  function set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } }
  function btn(label, title, fn) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'tool-btn'; b.textContent = label; b.title = title; b.setAttribute('aria-label', title);
    b.addEventListener('click', fn);
    return b;
  }

  /* ---------- ไอคอนเส้น: <i data-ic="flag"></i> หรือ uiIcon('flag') ---------- */
  var ICONS = {
    hl: 'm9 11-6 6v3h9l3-3M22 12l-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4',
    pen: 'M21.2 6.8a1 1 0 0 0-4-4L3.8 16.2a2 2 0 0 0-.5.8L2 21.4a.5.5 0 0 0 .6.6L7 20.7a2 2 0 0 0 .8-.5zM15 5l4 4',
    clear: 'm7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21M22 21H7M5 11l9 9',
    flag: 'M4 22V4M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1',
    sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M6.3 17.7l-1.4 1.4M19.1 4.9l-1.4 1.4',
    moon: 'M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9',
    x: 'M18 6 6 18M6 6l12 12', check: 'M20 6 9 17l-5-5', left: 'm15 18-6-6 6-6', right: 'm9 18 6-6-6-6',
    undo: 'M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11',
    // ห้องพักครู
    desk: 'M4 4h6v7H4zM14 4h6v4h-6zM14 12h6v8h-6zM4 15h6v5H4z',
    calendar: 'M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z',
    chart: 'M3 3v18h18M8 17v-5M13 17V7M18 17v-8',
    users: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75',
    book: 'M12 7v14M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z',
    board: 'M2 4h20M4 4v12h16V4M8 21l4-5 4 5',
    sliders: 'M4 6h10M18 6h2M16 4v4M4 12h2M10 12h10M8 10v4M4 18h8M16 18h4M14 16v4',
    eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6',
    eyeoff: 'M10.7 5.1A10.7 10.7 0 0 1 22 12a10.8 10.8 0 0 1-1.5 2.5M14.1 14.2a3 3 0 0 1-4.3-4.3M17.5 17.5A10.7 10.7 0 0 1 2 12a10.8 10.8 0 0 1 4.5-5.5M2 2l20 20',
    plus: 'M12 5v14M5 12h14', download: 'M12 3v12M7 10l5 5 5-5M4 21h16', ext: 'M7 17 17 7M8 7h9v9', text: 'M4 7V4h16v3M12 4v16M9 20h6',
    grip: 'M9 5h.01M9 12h.01M9 19h.01M15 5h.01M15 12h.01M15 19h.01', box: 'M4 4h16v16H4z', boxed: 'M4 4h16v16H4zM8 12l3 3 5-6',
    trash: 'M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M5 6l1 14a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1l1-14M10 11v6M14 11v6',
    refresh: 'M3 12a9 9 0 0 1 15.4-6.4L21 8M21 3v5h-5M21 12a9 9 0 0 1-15.4 6.4L3 16M3 21v-5h5'
  };
  function icon(n) {
    var ns = 'http://www.w3.org/2000/svg', s = document.createElementNS(ns, 'svg'), p = document.createElementNS(ns, 'path');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'ic'); s.setAttribute('aria-hidden', 'true');
    p.setAttribute('d', ICONS[n] || ''); s.appendChild(p);
    return s;
  }
  window.uiIcon = icon;
  function staticIcons() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-ic]'), function (n) { n.parentNode.replaceChild(icon(n.getAttribute('data-ic')), n); });
  }

  /* ---------- ปุ่มบนแถบหัวเว็บ ---------- */
  function headerTools() {
    var head = document.querySelector('header.site');
    if (!head) return;
    var box = document.createElement('div');
    box.className = 'head-tools';
    // ลิงก์ไปมาระหว่างห้องเรียน (ห้องสอบ) กับห้องพักครู
    var office = document.body.classList.contains('office');
    var link = document.createElement('a');
    link.className = 'tool-btn room-link';
    link.href = office ? 'index.html' : 'teacher.html';
    link.textContent = office ? 'ห้องสอบ' : 'ห้องพักครู';
    link.title = office ? 'ไปหน้าห้องสอบของนักเรียน' : 'ไปห้องพักครู (ครูเท่านั้น)';
    if (office) link.target = '_blank';
    box.appendChild(link);
    var scale = parseFloat(get('ui.fscale', '1')) || 1;
    function applyScale() { root.style.setProperty('--fscale', scale); set('ui.fscale', scale); }
    function step(d) {
      var i = SCALES.indexOf(scale); if (i < 0) i = 1;
      scale = SCALES[Math.max(0, Math.min(SCALES.length - 1, i + d))];
      applyScale();
    }
    box.appendChild(btn('ก−', 'ลดขนาดตัวอักษร', function () { step(-1); }));
    box.appendChild(btn('ก+', 'เพิ่มขนาดตัวอักษร', function () { step(1); }));
    var mode = btn('', 'สลับโหมดขาว/ดำ', function () {
      var next = root.getAttribute('data-mode') === 'dark' ? 'light' : 'dark';
      root.setAttribute('data-mode', next); set('ui.mode', next); paintMode();
    });
    function paintMode() {
      var dark = root.getAttribute('data-mode') === 'dark';
      mode.textContent = ''; mode.appendChild(icon(dark ? 'sun' : 'moon'));
      mode.title = dark ? 'เปลี่ยนเป็นโหมดสว่าง' : 'เปลี่ยนเป็นโหมดมืด';
      mode.setAttribute('aria-label', mode.title);
    }
    paintMode();
    box.appendChild(mode);
    head.appendChild(box);
  }

  /* ---------- คำคมหน้าแรก ---------- */
  var QUOTES = [
    { en: 'The limits of my language mean the limits of my world.', th: 'ขอบเขตของภาษาของฉัน คือขอบเขตของโลกของฉัน', by: 'Ludwig Wittgenstein', src: 'Tractatus Logico-Philosophicus, 5.6' },
    { en: 'Learning without thought is labour lost; thought without learning is perilous.', th: 'เรียนโดยไม่คิดย่อมสูญเปล่า คิดโดยไม่เรียนย่อมอันตราย', by: 'Confucius', src: 'The Analects, 2.15' },
    { en: 'When you know a thing, to hold that you know it; and when you do not know a thing, to allow that you do not know it — this is knowledge.', th: 'รู้ก็ว่ารู้ ไม่รู้ก็ว่าไม่รู้ นี่แหละคือความรู้', by: 'Confucius', src: 'The Analects, 2.17' },
    { en: 'Wonder is the feeling of a philosopher, and philosophy begins in wonder.', th: 'ความสงสัยใคร่รู้คือหัวใจของนักปราชญ์ และปัญญาเริ่มต้นจากความสงสัยใคร่รู้', by: 'Plato', src: 'Theaetetus, 155d' },
    { en: 'All men by nature desire to know.', th: 'มนุษย์ทุกคนปรารถนาที่จะรู้มาตั้งแต่กำเนิด', by: 'Aristotle', src: 'Metaphysics, Book I' },
    { en: 'A journey of a thousand miles begins with a single step.', th: 'การเดินทางพันลี้ เริ่มต้นจากก้าวแรก', by: 'Laozi', src: 'Tao Te Ching, ch. 64' },
    { en: 'The unexamined life is not worth living.', th: 'ชีวิตที่ไม่เคยใคร่ครวญ ไม่คุ้มค่าแก่การมีชีวิตอยู่', by: 'Socrates', src: "Plato's Apology, 38a" },
    { en: 'If I have seen further, it is by standing on the shoulders of giants.', th: 'หากข้าพเจ้ามองเห็นได้ไกลกว่า ก็เพราะได้ยืนอยู่บนไหล่ของยักษ์ใหญ่', by: 'Isaac Newton', src: 'Letter to Robert Hooke, 1675' },
    { en: 'While we teach, we learn.', th: 'ขณะที่เราสอน เราก็กำลังเรียนรู้', by: 'Seneca', src: 'Letters to Lucilius, 7.8' }
  ];
  // วางคำคมทุกข้อซ้อนในช่องเดียวกัน แสดงทีละข้อ ความสูงจึงเท่าข้อที่สูงสุดเสมอ กดเปลี่ยนแล้วหน้าไม่กระโดด
  function quotes() {
    var box = document.getElementById('quote'), stack = document.getElementById('q-stack');
    if (!box || !stack) return;
    function add(parent, tag, cls, text) {
      var e = document.createElement(tag);
      if (cls) e.className = cls;
      if (text) e.textContent = text;
      return parent.appendChild(e);
    }
    var nodes = QUOTES.map(function (q) {
      var n = add(stack, 'div', 'q'), len = q.en.length;
      n.setAttribute('data-len', len <= 45 ? 1 : len <= 60 ? 2 : len <= 90 ? 3 : 4);
      add(n, 'blockquote', 'q-en', q.en).lang = 'en';
      add(n, 'p', 'q-th', q.th);
      var by = add(add(n, 'figcaption', 'q-by'), 'span');
      add(by, 'b', '', q.by); by.appendChild(document.createTextNode(', ' + q.src));
      return n;
    });
    var i = Math.floor(Math.random() * QUOTES.length);
    nodes[i].classList.add('on');
    document.getElementById('quote-next').addEventListener('click', function () {
      i = (i + 1 + Math.floor(Math.random() * (QUOTES.length - 1))) % QUOTES.length;
      nodes.forEach(function (n, k) { n.classList.toggle('on', k === i); });
    });
  }

  function init() { staticIcons(); headerTools(); quotes(); }
  window.__uiInit = init;
  init(); // สคริปต์อยู่ท้ายหน้า DOM พร้อมแล้ว
})();
