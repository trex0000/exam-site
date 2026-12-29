/* office-app.js — ห้องพักครูแบบติดตั้งเป็นแอป (โหลดเฉพาะ teacher.html)
   ตั้งใจไม่ใช้ service worker: ทุกครั้งที่เปิดจะโหลดจากเว็บจริง จึงไม่มีรุ่นเก่าค้างในเครื่อง และไม่กระทบหน้าของนักเรียน
   แอปที่เปิดค้างไว้: กลับมาแล้วเช็กรุ่นใหม่ ถ้าหายไปนานและไม่มีงานค้างจะโหลดใหม่เอง ถ้าไม่อย่างนั้นขึ้นแถบให้กดอัปเดต */
(function () {
  'use strict';
  var PAGE = 'teacher.html', AWAY = 10 * 60e3, EVERY = 15 * 60e3;
  var $ = function (id) { return document.getElementById(id); };
  var hook = window.__officeApp || {};
  var ua = navigator.userAgent;
  var ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  function installed() { return navigator.standalone === true || matchMedia('(display-mode: standalone)').matches; }

  /* ---------- สีแถบบนของแอปตามโหมดสว่าง/มืด ---------- */
  var root = document.documentElement, tint = document.querySelector('meta[name="theme-color"]');
  function paint() { tint.content = root.getAttribute('data-mode') === 'dark' ? '#2b0a16' : '#64142f'; }
  new MutationObserver(paint).observe(root, { attributes: true, attributeFilter: ['data-mode'] }); paint();

  // ในแอปไม่มีปุ่มย้อนกลับ หน้าของนักเรียนจึงเปิดแยกหน้าต่าง
  if (installed()) { var mk = document.querySelector('.mk'); mk.target = '_blank'; mk.rel = 'noopener'; }

  /* ---------- รุ่นใหม่ ---------- */
  function assets(doc) { return Array.prototype.map.call(doc.querySelectorAll('script[src], link[rel="stylesheet"]'), function (e) { return e.getAttribute('src') || e.getAttribute('href'); }).filter(function (u) { return !/^https?:/.test(u); }).join(' '); }
  function get(cache) { return fetch(PAGE, { cache: cache }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); }); }
  function sign(t) { var h = 0; for (var i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0; return String(h); }
  var mine = assets(document), first = get('default').catch(function () { return null; });
  var hiddenAt = 0, running = false;

  // โหลดใหม่ได้โดยไม่มีอะไรหาย: ไม่มีหน้าต่างเปิดอยู่ ไม่ได้พิมพ์ค้าง และบันทึกลงชีตครบแล้ว
  function idle() {
    var a = document.activeElement;
    return $('modal').hidden && !(a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) && !$('todo-text').value.trim() && ($('login').hidden || !$('pin').value) && !(hook.busy && hook.busy());
  }
  function reload() { if (hook.keepPage) hook.keepPage(); location.reload(); }
  function check(away) {
    if (running || document.hidden) return;
    running = true;
    Promise.all([first, get('no-store')]).then(function (t) {
      var now = t[1], stale = (t[0] !== null && t[0] !== now) || assets(new DOMParser().parseFromString(now, 'text/html')) !== mine;
      if (away && installed() && idle()) { reload(); return; }
      if (!stale) return;
      // หน้าใส่รหัสยังไม่มีอะไรให้หาย โหลดใหม่ได้เลย (รุ่นละครั้งเดียว กันวนซ้ำ)
      var s = sign(now), tried = null;
      try { tried = sessionStorage.getItem('office.update'); } catch (e) { tried = s; }
      if (!$('login').hidden && !$('pin').value && !$('login-form').querySelector('button').disabled && tried !== s) {
        try { sessionStorage.setItem('office.update', s); reload(); return; } catch (e) { /* ขึ้นแถบแทน */ }
      }
      $('app-update').hidden = false;
    }).catch(function () { /* ออฟไลน์: ใช้หน้าที่เปิดอยู่ต่อ */ }).then(function () { running = false; });
  }
  // กดอัปเดต: รอให้บันทึกลงชีตครบก่อนเสมอ (iPhone ไม่ถามก่อนออกจากหน้า) ถ้าบันทึกไม่ได้จะไม่โหลดใหม่
  var go = $('app-update-go'), note = $('app-update').firstElementChild;
  go.addEventListener('click', function () {
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    var until = Date.now() + 15e3;
    go.disabled = true;
    (function wait() {
      if (!$('modal').hidden) { note.textContent = 'ห้องพักครูมีรุ่นใหม่'; go.disabled = false; return; } // เปิดฟอร์มระหว่างรอ ยกเลิกไว้ก่อน
      if (!(hook.busy && hook.busy())) { reload(); return; }
      if (Date.now() > until) { note.textContent = 'ยังบันทึกงานล่าสุดไม่ได้ เช็กเน็ตแล้วกดอีกครั้ง'; go.disabled = false; return; }
      note.textContent = 'กำลังบันทึกก่อนอัปเดต…'; setTimeout(wait, 200);
    })();
  });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { hiddenAt = Date.now(); return; }
    check(hiddenAt > 0 && Date.now() - hiddenAt >= AWAY);
  });
  setInterval(function () { check(false); }, EVERY);
  check(false);

  /* ---------- แถว "ติดตั้งเป็นแอป" ในหน้าตั้งค่า ---------- */
  var ask = null, row = $('app-row'), btn = $('app-install'), how = $('app-how');
  function paintRow() {
    row.hidden = installed(); btn.hidden = !ask;
    how.textContent = ask ? 'มีไอคอนของตัวเองและเปิดเต็มจอ ข้อมูลชุดเดียวกับบนเว็บ'
      : ios ? 'เปิดหน้านี้ใน Safari กดปุ่มแชร์ แล้วเลือก "เพิ่มไปยังหน้าจอโฮม"'
      : /Android/.test(ua) ? 'เปิดหน้านี้ใน Chrome กดเมนู ⋮ แล้วเลือก "เพิ่มลงในหน้าจอหลัก" หรือ "ติดตั้งแอป"'
      : 'เปิดหน้านี้ใน Chrome หรือ Edge แล้วกดไอคอนติดตั้งที่ท้ายช่องที่อยู่เว็บ ถ้าติดตั้งไว้แล้วให้เปิดจากไอคอนห้องพักครู';
  }
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); ask = e; paintRow(); });
  window.addEventListener('appinstalled', function () { ask = null; paintRow(); });
  btn.addEventListener('click', function () { if (!ask) return; var a = ask; ask = null; a.prompt(); a.userChoice.then(paintRow, paintRow); });
  paintRow();
})();
