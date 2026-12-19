/* ui.js — โหมดขาว/ดำ, ขนาดตัวอักษร และคำคมหน้าแรก (ใช้ร่วมทุกหน้า) */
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
    link.textContent = office ? '📝 ห้องสอบ' : '🍵 ห้องพักครู';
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
      mode.textContent = dark ? '☀' : '☾';
      mode.title = dark ? 'เปลี่ยนเป็นโหมดสว่าง' : 'เปลี่ยนเป็นโหมดมืด';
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
  function quotes() {
    var box = document.getElementById('quote');
    if (!box) return;
    var en = box.querySelector('.q-en'), th = box.querySelector('.q-th'), by = box.querySelector('.q-by');
    var i = Math.floor(Math.random() * QUOTES.length);
    function paint() {
      var q = QUOTES[i];
      en.textContent = q.en; th.textContent = q.th;
      by.textContent = '';
      var line = document.createElement('span'), name = document.createElement('b');
      name.textContent = q.by;
      line.appendChild(name); line.appendChild(document.createTextNode(', ' + q.src));
      by.appendChild(line);
    }
    paint();
    var more = document.getElementById('quote-next');
    if (more) more.addEventListener('click', function () {
      i = (i + 1 + Math.floor(Math.random() * (QUOTES.length - 1))) % QUOTES.length;
      box.classList.add('swap');
      setTimeout(function () { paint(); box.classList.remove('swap'); }, 180);
    });
  }

  function init() { headerTools(); quotes(); }
  window.__uiInit = init;
  init(); // สคริปต์อยู่ท้ายหน้า DOM พร้อมแล้ว
})();
