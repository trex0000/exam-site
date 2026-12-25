/* xmas.js — ธีมคริสต์มาส (คู่กับ css/xmas.css) ไม่มีไฟล์อื่นพึ่งไฟล์นี้
   เปิดเองทุกปี 1 ธ.ค. ถึงสิ้นวันที่ 10 ม.ค. ตามเวลาเครื่อง
   ปิดทันที: เปลี่ยน ON เป็น false
   ถอดออกถาวร: ลบ js/xmas.js, css/xmas.css และสองบรรทัดที่โหลดไฟล์นี้ใน index.html, exam.html, teacher.html
   ลองดูนอกช่วง: เติม ?xmas=1 (เปิด) หรือ ?xmas=0 (ปิด) ท้ายลิงก์ จำไว้จนปิดแท็บ */
(function () {
  'use strict';
  var ON = true, FROM = [12, 1], TO = [1, 10]; // [เดือน, วัน] รวมวันสุดท้ายทั้งวัน

  var root = document.documentElement;
  function inSeason(d) {
    var n = (d.getMonth() + 1) * 100 + d.getDate();
    return n >= FROM[0] * 100 + FROM[1] || n <= TO[0] * 100 + TO[1];
  }
  function wanted() {
    if (!ON) return false;
    var t = (/[?&]xmas=([01])\b/.exec(location.search) || [])[1];
    try { if (t) sessionStorage.setItem('xmas', t); else t = sessionStorage.getItem('xmas'); } catch (e) { /* ignore */ }
    return t ? t === '1' : inSeason(new Date());
  }
  if (!wanted()) return;
  root.classList.add('xmas');

  /* ---------- สโนว์แมนหมวกทรงสูง: แอบมองจากหลังขอบกระดาษ สีมาจากตัวแปรใน xmas.css ----------
     peek = อยากรู้อยากเห็น (หน้าแรก) · joy / smile / warm = หน้าผล ตามช่วงคะแนนเดียวกับคำชมในเว็บ (80, 50) */
  var FACE = {
    peek: ['M69 98c5-8 16-9 22-3', 'M127 105c6-5 16-5 22 0', 'M108 158c8 5 19 3 25-6'],
    joy: ['M69 97c5-7 16-7 22-1', 'M129 96c6-6 17-6 22 1', 'M100 156c9 4 24 3 33-6 1 13-7 20-16 20-8 0-14-5-17-14z'],
    smile: ['M69 99c5-6 16-6 22-1', 'M129 98c6-5 17-5 22 1', 'M106 158c9 5 21 3 27-6'],
    warm: ['M70 101c6-5 15-5 20-1', 'M130 100c5-4 14-4 20 1', 'M108 157c7 4 17 3 22-3']
  };
  var HANDS = '<path class="gv" d="M20 10c4-10 30-10 34 0 3 12 2 26-6 30-6 3-18 3-23-1-7-6-8-18-5-29zM168 10c4-10 30-10 34 0 3 12 1 24-5 29-6 4-17 4-23 1-8-4-9-18-6-30z"/><path class="cf" d="M22 14c10-4 20-4 30 0M170 14c10-4 20-4 30 0"/>';
  function man(pose) {
    var f = FACE[pose], look = pose === 'peek' ? [80, 127, 132, 126] : [85, 123, 135, 123];
    function dot(c, x, y, r) { return '<circle class="' + c + '" cx="' + x + '" cy="' + y + '" r="' + r + '"/>'; }
    var eyes = pose === 'joy'
      ? '<path class="ln" d="M72 126c4-11 20-11 24 0M124 126c4-11 20-11 24 0"/>'
      : '<g class="eyes">' + dot('ey', 84, 122, 13) + dot('ey', 136, 122, 13) + '<g class="pu">' + dot('dk', look[0], look[1], 7) + dot('dk', look[2], look[3], 7) + dot('gl', look[0] + 2.5, look[1] - 2.5, 2.2) + dot('gl', look[2] + 2.5, look[3] - 2.5, 2.2) + '</g></g>';
    return '<path class="sn" d="M34 140c0-44 32-72 76-72s78 28 76 74c-1 42-32 70-76 70s-76-30-76-72z"/><path class="sh" d="M186 142c-1 42-32 70-76 70 44-12 66-48 58-112 12 10 19 24 18 42z"/><path class="ou" d="M34 140c0-44 32-72 76-72s78 28 76 74c-1 42-32 70-76 70s-76-30-76-72z"/>' +
      '<g class="top' + (pose === 'joy' ? ' tip' : '') + '"><path class="hat" d="M66 62 58 6c30-6 64-6 92-1l-4 58z"/><path class="bd" d="m64 48 82-1 1 17H67z"/><path class="hat" d="M36 66c44-9 100-10 148-2 4 1 4 9 0 10-46 7-100 7-148 1-5-1-5-8 0-9z"/><path class="lf" d="M128 50c8-12 20-12 26-8-2 9-14 16-26 8zM130 50c10 0 18 8 18 14-9 3-18-3-18-14z"/><circle class="bd" cx="128" cy="51" r="5"/></g>' +
      eyes + '<path class="ln bw" d="' + f[0] + '"/><path class="ln" d="' + f[1] + '"/><path class="' + (pose === 'joy' ? 'mo' : 'ln') + '" d="' + f[2] + '"/>' +
      '<path class="ca" d="M108 132c7 0 11 6 7 11-9 8-22 14-36 16 6-13 15-24 29-27z"/>';
  }
  function svg(box, inner) { return '<svg class="x-man" viewBox="' + box + '" focusable="false">' + inner + '</svg>'; }
  // ฉากป่าหิมะเตี้ย ๆ บนหัวเว็บหน้าแรก: [ตำแหน่ง, ความสูงต้นสน]
  function wood() {
    var P = [[40, 60], [92, 44], [300, 40], [352, 60], [400, 46], [640, 52], [690, 38], [1230, 56], [1290, 44], [1370, 62]].map(function (t) {
      var x = t[0], h = t[1], w = h * .36;
      return '<path d="M' + x + ' ' + (112 - h) + 'l' + w + ' ' + h * .5 + 'h-' + w * .4 + 'l' + w * .7 + ' ' + h * .5 + 'h-' + w * 2.6 + 'l' + w * .7 + '-' + h * .5 + 'h-' + w * .4 + 'z"/>';
    }).join('');
    return '<svg viewBox="0 0 1440 120" preserveAspectRatio="xMidYMax slice" focusable="false"><g>' + P + '</g><path class="hill" d="M0 104c200-22 420-8 640 0s560-16 800 0v20H0z"/></svg>';
  }
  function put(parent, html, cls) {
    var d = document.createElement('div');
    d.className = cls; d.setAttribute('aria-hidden', 'true'); d.innerHTML = html;
    return parent.appendChild(d);
  }
  var still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // หิมะบาง ๆ บนปกเท่านั้น อยู่หลังกระดาษและตัวหนังสือ ตกสองรอบแล้วหยุดเอง
  function snow() {
    if (still) return;
    var box = document.body.insertBefore(put(document.body, '', 'x-snow'), document.body.firstChild), n = window.innerWidth < 600 ? 7 : 16;
    for (var i = 0; i < n; i++) {
      var f = document.createElement('i'), s = f.style, side = i % 4;
      // จอกว้าง: ส่วนใหญ่อยู่ริมปกซ้ายขวา ที่เหลืออยู่แถบหัวเว็บ
      s.left = (n > 7 && side < 2 ? (side ? 95.5 : 0.5) + Math.random() * 4 : 4 + Math.random() * 92) + '%';
      s.width = s.height = 3 + (i * 7 % 4) + 'px';
      s.animationDuration = 11 + (i * 5 % 8) + 's'; s.animationDelay = (i * 1.3 % 9) + 's';
      f.addEventListener('animationend', function () { this.remove(); if (!box.children.length) box.remove(); });
      box.appendChild(f);
    }
  }
  function home() {
    var body = document.body, first = document.querySelector('.site');
    // อยู่หลังหัวเว็บและกระดาษ ปุ่มบนหัวเว็บจึงอยู่ชั้นบนเสมอ ส่วนถุงมืออยู่หน้ากระดาษ
    body.insertBefore(put(body, wood(), 'x-wood'), first);
    var peek = body.insertBefore(put(body, svg('0 0 220 210', man('peek')), 'x-peek'), first).firstChild;
    var hands = put(body, svg('0 0 220 44', HANDS), 'x-hands').firstChild;
    snow();
    if (still || !peek.animate) return;
    var ease = 'cubic-bezier(.22, 1, .36, 1)', last = [];
    function part(c) { return peek.querySelector(c); }
    function blink(wait) { part('.eyes').animate([{ transform: 'scaleY(1)' }, { transform: 'scaleY(.08)' }, { transform: 'scaleY(1)' }], { duration: 170, delay: wait }); }
    // โผล่ขึ้นมาครั้งเดียว: มือเกาะขอบก่อน แล้วหัวตาม
    hands.animate([{ transform: 'scale(.8)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 260, delay: 250, easing: ease, fill: 'backwards' });
    peek.animate([{ transform: 'translateY(82%)' }, { transform: 'none' }], { duration: 720, delay: 480, easing: ease, fill: 'backwards' }).onfinish = function () { blink(260); };
    // เหลือบตาไปทางที่เพิ่งกดแล้วกลับมาที่เดิม กดรัว ๆ จะเริ่มใหม่ ไม่ซ้อนกัน
    function glance(x, y, hop) {
      var to = 'translate(' + x + 'px,' + y + 'px)', o = { duration: 1100, easing: 'ease-in-out' };
      last.forEach(function (a) { a.cancel(); });
      last = [part('.pu').animate([{ transform: 'none' }, { transform: to, offset: .2 }, { transform: to, offset: .75 }, { transform: 'none' }], o),
        part('.bw').animate([{ transform: 'none' }, { transform: 'translateY(-4px)', offset: .2 }, { transform: 'translateY(-4px)', offset: .75 }, { transform: 'none' }], o)];
      if (hop) last.push(part('.top').animate([{ transform: 'none' }, { transform: 'translateY(-7px) rotate(-5deg)', offset: .4 }, { transform: 'none' }], { duration: 420, delay: 160, easing: 'ease-out' }));
    }
    var next = document.getElementById('quote-next'), nick = document.getElementById('nick');
    if (next) next.addEventListener('click', function () { glance(-3, 3); });
    // เลือกชื่อเสร็จ (event ที่เว็บส่งเอง ไม่ใช่การพิมพ์): มองไปที่ช่องชื่อแล้วขยับหมวกทัก
    if (nick) nick.addEventListener('input', function (e) { if (!e.isTrusted && nick.value) glance(10, 1, true); });
  }
  // หน้าผลคะแนน: รอจนเว็บเปลี่ยนไปหน้านั้นเอง ระหว่างทำข้อสอบไม่มีอะไรเพิ่มนอกจากหิมะนิ่งบนขอบกระดาษ
  function result() {
    var top = document.querySelector('.score');
    if (!top) return;
    var seen = new MutationObserver(function () {
      if (document.body.getAttribute('data-view') !== 'result') return;
      seen.disconnect();
      var pct = parseInt(document.getElementById('res-pct').textContent, 10);
      put(top, svg('0 -14 220 224', '<defs><clipPath id="x-cut"><path d="M0-20h220v196H0z"/></clipPath></defs><g clip-path="url(#x-cut)">' + man(pct >= 80 ? 'joy' : pct >= 50 ? 'smile' : 'warm') + '</g><path class="edge" d="M3 177h214"/><g transform="translate(0 157)">' + HANDS + '</g>'), 'x-spot');
    });
    seen.observe(document.body, { attributes: true, attributeFilter: ['data-view'] });
  }
  document.addEventListener('DOMContentLoaded', function () {
    if (document.body.getAttribute('data-page') === 'home') home(); else result();
  });
})();
