/* recommend.js — จากผลสอบรายข้อ บอกว่าควรเรียนหัวข้อไหนต่อ
   ฟังก์ชันล้วน ไม่แตะหน้าเว็บ ใช้ได้ทั้งเบราว์เซอร์ (window.examRecommend) และ node (require)
   topics = เนื้อหาใน data/topics.json */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make(); else root.examRecommend = make();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // หัวข้อของข้อหนึ่ง: ดู "พาร์ต:topic" ก่อน (คำเดียวกันแต่คนละทักษะ เช่น time ในคำศัพท์กับบทสนทนา) แล้วจึงดู topic ถ้าไม่รู้จัก (เช่นข้อที่ครูเพิ่มเอง) ใช้หัวข้อหลักของพาร์ต
  function groupOf(item, topics) {
    var groups = (topics && topics.groups) || [], back = ((topics && topics.partFallback) || {})[item.part];
    function has(t) { return groups.filter(function (g) { return (g.topics || []).indexOf(t) >= 0; })[0]; }
    return has(item.part + ':' + item.topic) || has(item.topic)
      || groups.filter(function (g) { return g.id === back; })[0] || null;
  }

  // results = [{ topic, part, ok }] ข้อที่เว็บตรวจไม่ได้ (ok เป็น null) ไม่นับ
  // คืนทุกกลุ่มที่มีข้อผิด เรียงตามจำนวนข้อที่ผิด แล้วอัตราผิด · gain = คะแนนที่จะได้เพิ่มถ้าทำหัวข้อนั้นถูกครบ
  // strong = ควรเรียนจริงๆ (ผิดตั้งแต่ 2 ข้อ หรือผิดทุกข้อที่มี) นอกนั้นคือพลาดข้อเดียวจากหลายข้อ
  function recommend(results, topics) {
    var by = {}, order = [];
    (results || []).forEach(function (r) {
      if (!r || typeof r.ok !== 'boolean') return;
      var g = groupOf(r, topics); if (!g) return;
      if (!by[g.id]) { by[g.id] = { id: g.id, name: g.name, th: g.th, tip: g.tip, example: g.example, slides: g.slides, wrong: 0, total: 0 }; order.push(by[g.id]); }
      by[g.id].total++; if (!r.ok) by[g.id].wrong++;
    });
    order.forEach(function (x, i) { x.rate = x.wrong / x.total; x.gain = x.wrong; x.strong = x.wrong >= 2 || (x.wrong > 0 && x.wrong === x.total); x.at = i; });
    return order.filter(function (x) { return x.wrong; })
      .sort(function (a, b) { return b.wrong - a.wrong || b.rate - a.rate || a.at - b.at; })
      .map(function (x) { delete x.at; return x; });
  }

  return { recommend: recommend, groupOf: groupOf };
});
