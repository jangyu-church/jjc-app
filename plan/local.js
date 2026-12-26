/* 연습 모드: 서버 주소가 없을 때 이 기기(localStorage)에만 저장합니다. 서버(Code.gs)와 같은 요청을 받습니다. */
window.JLocal = (function () {
  var K = 'jjcplan_demo', P = window.JPlan;
  function get() { try { return JSON.parse(localStorage.getItem(K)) || {}; } catch (e) { return {}; } }
  return async function run(b) {
    if (b.action === 'batch') { var out = []; for (var n = 0; n < b.ops.length; n++) out.push(await run(b.ops[n])); return { ok: true, results: out }; }
    var d = Object.assign({ items: [], steps: [], weeks: [], tpl: [], conf: {} }, get()), r = {}, me = '담임목사';
    var A = {
      login: function () { r = { role: b.role, token: 'demo' }; },
      load: function () { r = Object.assign({ me: me, ext: [] }, d); },
      saveItem: function () { d.items = d.items.filter(function (i) { return i.id !== b.item.id; }).concat(b.item); if (b.steps) d.steps = d.steps.filter(function (s) { return s.itemId !== b.item.id; }).concat(b.steps); r.item = b.item; },
      delItem: function () { d.items = d.items.filter(function (i) { return i.id !== b.id; }); d.steps = d.steps.filter(function (s) { return s.itemId !== b.id; }); },
      step: function () { var s = d.steps.find(function (x) { return x.id === b.id; }); s.done = b.done; s.doneAt = b.done ? P.ymd(new Date()) : ''; s.doneBy = b.done ? me : ''; r.step = s; },
      importWeeks: function () { d.weeks = d.weeks.filter(function (w) { return w.date.slice(0, 4) !== String(b.year); }).concat(b.weeks); },
      importItems: function () { var f = b.items.filter(function (i) { return !d.items.some(function (x) { return x.date === i.date && P.norm(x.title) === P.norm(i.title); }); }), ids = f.map(function (i) { return i.id; }); d.items = d.items.concat(f); d.steps = d.steps.concat(b.steps.filter(function (s) { return ids.indexOf(s.itemId) > -1; })); r = { added: f.length, skipped: b.items.length - f.length, items: f }; },
      undoImport: function () { var ids = d.items.filter(function (i) { return i.batch === b.batch; }).map(function (i) { return i.id; }); d.items = d.items.filter(function (i) { return i.batch !== b.batch; }); d.steps = d.steps.filter(function (s) { return ids.indexOf(s.itemId) < 0; }); r = { removed: ids.length, left: 0 }; },
      saveTpl: function () { d.tpl = d.tpl.filter(function (t) { return t.type !== b.type; }); if (b.json) d.tpl.push({ type: b.type, json: b.json }); },
      conf: function () { Object.assign(d.conf, b.conf); r.conf = d.conf; },
      ext: function () { r.ext = []; },
      sync: function () { r.changed = 0; }
    };
    A[b.action](); if (!/^(login|load|ext|sync)$/.test(b.action)) localStorage.setItem(K, JSON.stringify(d));
    r.ok = true; return JSON.parse(JSON.stringify(r));
  };
})();
