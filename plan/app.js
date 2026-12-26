(function () {
  'use strict';
  var P = window.JPlan, URL_ = window.JJC_PLAN.GAS_URL, ROLES = ['담임목사', '부목사', '간사', '사역자'];
  var $ = function (q, el) { return (el || document).querySelector(q); }, $$ = function (q, el) { return Array.from((el || document).querySelectorAll(q)); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); };
  var ico = function (n) { return '<svg class="i" aria-hidden="true"><use href="#i-' + n + '"/></svg>'; };
  var ls = { get: function (k) { try { return localStorage.getItem('jjcplan_' + k); } catch (e) { return null; } }, set: function (k, v) { try { v == null ? localStorage.removeItem('jjcplan_' + k) : localStorage.setItem('jjcplan_' + k, v); } catch (e) {} } };
  var today = function () { return P.ymd(new Date()); };
  var S = { items: [], steps: [], weeks: [], tpl: [], ext: [], me: '' }, V = { tab: 'home', who: null, month: today().slice(0, 7), day: '', year: 0, q: '' };

  /* ---------- 서버 ---------- */
  async function api(action, o) {
    var b = Object.assign({ action: action, token: ls.get('token') }, o), r;
    if (!URL_) r = await window.JLocal(b);
    else {
      try { r = await (await fetch(URL_, { method: 'POST', body: JSON.stringify(b) })).json(); }
      catch (e) { throw new Error('인터넷 연결을 확인해 주세요.'); }
    }
    if (r.auth) { ls.set('token', null); ls.set('cache', null); showLogin(); }
    if (!r.ok) throw new Error(r.error || '잠시 뒤에 다시 해 주세요.');
    return r;
  }
  /* 자료 읽기. 읽는 사이에 고친 것이 있으면 옛 자료로 덮어쓰지 않고, 다 보낸 뒤 다시 읽습니다. */
  var ver = 0, loadAt = 0, extAt = 0, keep = function () { if (URL_ && S.me) ls.set('cache', JSON.stringify(S)); };
  function take(r) { Object.assign(S, r); loadAt = Date.now(); keep(); draw(); }
  async function load(quiet, all) {
    var v = ver;
    try { if (box.length) { flush(); return; } var r = await api('load'); if (v !== ver) return; take(r); if (all || Date.now() - extAt > 6e5) loadExt(); }
    catch (e) { if (!quiet) toast(e.message); }
  }
  async function loadExt() {   // 캘린더 읽기는 느려서 화면을 먼저 보여 준 뒤 따로 합니다
    if (!canEdit()) return; extAt = Date.now(); var v = ver;
    try { var r = await api('ext'); if (v !== ver) { extAt = 0; return; } S.ext = r.ext; if (r.calError) toast(r.calError); keep(); draw(); } catch (e) { extAt = 0; }
  }
  /* 보낼 것 상자: 화면에 먼저 반영하고 뒤에서 저장합니다. 보내기 전에 앱을 닫아도 다음에 열 때 이어서 보냅니다. */
  var box = []; try { box = JSON.parse(ls.get('box')) || []; } catch (e) {}
  var sending = false, retryT, slowT;
  function stat(m) { var e = $('#sav'); e.textContent = m; e.hidden = !m; }
  function send(action, o) { ver++; box.push(Object.assign({ action: action, n: P.uid() }, o)); ls.set('box', JSON.stringify(box)); keep(); return flush(); }
  async function flush() {
    if (sending || !box.length || !(URL_ ? ls.get('token') : true)) return; sending = true; clearTimeout(retryT); clearTimeout(slowT);
    slowT = setTimeout(function () { if (sending) stat('저장하는 중…'); }, 600);
    var part = box.slice(0, 20), bad = '', ok = true;
    try {
      var r = await api('batch', { ops: part }); box = box.slice(part.length); ls.set('box', box.length ? JSON.stringify(box) : null);
      r.results.forEach(function (x, i) {
        var o = part[i]; if (!x.ok || x.warn) bad = x.ok ? x.warn : '저장하지 못했습니다: ' + x.error; if (!x.ok) { ok = false; return; }
        if (x.item && !box.some(function (q) { return q.action !== 'step' && (q.id || q.item.id) === x.item.id; })) S.items = S.items.map(function (y) { return y.id === x.item.id ? x.item : y; });
        if (x.step && !box.some(function (q) { return q.action === 'step' ? q.id === x.step.id : q.item && q.item.id === x.step.itemId; })) { var t = S.steps.find(function (y) { return y.id === x.step.id; }); if (t) Object.assign(t, x.step); }
      });
      stat(''); keep(); if (bad) toast(bad);
    } catch (e) { stat(ls.get('token') || !URL_ ? '아직 저장하지 못했습니다. 연결되면 다시 보냅니다.' : ''); retryT = setTimeout(flush, 8000); sending = false; return; }
    finally { clearTimeout(slowT); }
    sending = false; if (box.length) return flush(); if (!ok) { ver++; await load(true); }
  }
  window.addEventListener('online', flush);
  var toastT; function toast(m) { var t = $('#toast'); t.textContent = m; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(function () { t.hidden = true; }, Math.min(8000, 2200 + m.length * 60)); }
  async function busy(btn, f) { if (btn.disabled) return; var t = btn.textContent; btn.disabled = true; btn.textContent = '잠시만요…'; try { return await f(); } catch (e) { toast(e.message); } finally { btn.disabled = false; btn.textContent = t; } }
  var canEdit = function () { return S.me !== '사역자'; };

  /* ---------- 글자 만들기 ---------- */
  var md = function (d) { return (+d.slice(5, 7)) + '/' + (+d.slice(8)); }, wd = function (d) { return P.WD[P.dt(d).getDay()]; };
  var long = function (d) { return (+d.slice(5, 7)) + '월 ' + (+d.slice(8)) + '일(' + (wd(d) === '일' ? '주일' : wd(d)) + ')'; };
  function when(i) { return long(i.date) + (i.end ? ' ~ ' + long(i.end) : '') + (i.time ? ' ' + clock(i.time) + (i.endTime ? '~' + clock(i.endTime) : '') : ''); }
  function clock(t) { var h = +t.slice(0, 2), m = +t.slice(3); return (h < 12 ? '오전 ' : '오후 ') + (h % 12 || 12) + '시' + (m ? ' ' + m + '분' : ''); }
  function dd(d) { var n = P.diff(d, today()); return n === 0 ? '오늘' : n > 0 ? 'D-' + n : -n + '일 지남'; }
  function tpl(k) { var base = JTpl.base[k] || JTpl.base.etc, c = S.tpl.find(function (t) { return t.type === k; }); if (c) try { return Object.assign({}, base, JSON.parse(c.json)); } catch (e) {} return base; }
  var stepsOf = function (id) { return S.steps.filter(function (s) { return s.itemId === id; }).sort(function (a, b) { return a.due < b.due ? -1 : a.due > b.due ? 1 : 0; }); };
  var itemOf = function (id) { return S.items.find(function (i) { return i.id === id; }); };
  var byDate = function (a, b) { return (a.date + (a.time || '')) < (b.date + (b.time || '')) ? -1 : 1; };
  var on = function (i, d) { return i.date <= d && (i.end || i.date) >= d; };
  var openEnd = function (i) { return i.end || i.date; };

  function evRow(i, o) {
    o = o || {}; var st = i.id ? stepsOf(i.id) : [], dn = st.filter(function (s) { return s.done; }).length;
    var day = o.week ? '<span class="day">' + md(i.date) + '(' + wd(i.date) + ')</span>' : '<span class="day' + (wd(i.date) === '일' ? ' sun' : '') + '">' + (+i.date.slice(5, 7)) + '월<b>' + (+i.date.slice(8)) + '</b>' + wd(i.date) + '</span>';
    var sub = [i.end ? '~ ' + md(i.end) + '(' + wd(i.end) + ')' : '', i.time ? clock(i.time) : '', i.owner || '', st.length ? '준비 ' + dn + '/' + st.length : ''].filter(Boolean).join(' · ');
    return '<button type="button" class="ev" ' + (i.id ? 'data-item="' + esc(i.id) + '"' : 'data-ext="' + esc(i.calId + '|' + i.date) + '"') + '>' + day + '<span class="m"><b>' + esc(i.title) + (i.check ? ' <span class="tag w">확인</span>' : '') + (i.id ? '' : ' <span class="tag">캘린더</span>') + '</b>' + (sub ? '<small>' + esc(sub) + '</small>' : '') +
      (!o.week && st.length ? '<span class="bar" style="display:block"><i style="width:' + Math.round(dn / st.length * 100) + '%"></i></span>' : '') + '</span></button>';
  }
  function todoRow(s, o) {
    var i = itemOf(s.itemId); o = o || {};
    return '<li class="todo' + (s.done ? ' done' : '') + '"><label><input type="checkbox" data-step="' + esc(s.id) + '"' + (s.done ? ' checked' : '') + ' aria-label="' + esc(s.text) + ' 완료"></label>' +
      (o.inItem ? '<div class="t">' : '<button type="button" class="t" data-item="' + esc(s.itemId) + '">') + '<b>' + esc(s.text) + '</b><small>' + (o.inItem ? esc(s.done ? s.doneBy + ' · ' + s.doneAt.slice(5, 10).replace('-', '/') : s.owner && s.owner !== i.owner ? s.owner : '') : esc(md(i.date) + ' ' + i.title + ((s.owner || i.owner) ? ' · ' + (s.owner || i.owner) : ''))) + '</small>' + (o.inItem ? '</div>' : '</button>') +
      '<span class="due' + (!s.done && s.due <= today() ? ' now' : '') + '">' + (s.due === today() ? '오늘' : md(s.due) + '(' + wd(s.due) + ')') + '</span></li>';
  }

  /* ---------- 화면 ---------- */
  var TABS = [['home', '할 일', 'home'], ['cal', '달력', 'cal'], ['plan', '목회계획', 'plan'], ['more', '더보기', 'more']];
  function draw() {
    if (!S.me) return; $('#login').hidden = true; $('#app').hidden = false; $('#demo').hidden = !!URL_; $('#add').hidden = !canEdit() || V.tab === 'more';
    $('#tabs').innerHTML = TABS.map(function (t) { return '<button type="button" data-tab="' + t[0] + '"' + (V.tab === t[0] ? ' aria-current="page"' : '') + '>' + ico(t[2]) + t[1] + '</button>'; }).join('');
    $('#view').innerHTML = { home: home, cal: cal, plan: plan, more: more }[V.tab]();
  }
  function home() {
    var t = today(), all = S.items.filter(function (i) { return i.type !== 'ref'; }), next = all.filter(function (i) { return openEnd(i) >= t && i.type !== 'notice' && i.type !== 'rest'; }).sort(byDate)[0];
    var sun = P.add(t, (7 - P.dt(t).getDay()) % 7), wk = S.weeks.find(function (w) { return w.date === sun; });
    if (V.who == null) V.who = S.me === '담임목사' || S.me === '사역자' ? '' : S.me;
    var mine = S.steps.filter(function (s) { var i = itemOf(s.itemId); return i && !s.done && (!V.who || (s.owner || i.owner) === V.who); }).sort(function (a, b) { return a.due < b.due ? -1 : a.due > b.due ? 1 : 0; });
    var late = mine.filter(function (s) { return s.due < t; }), soon = mine.filter(function (s) { return s.due >= t && s.due <= P.add(t, 7); }), chk = S.items.filter(function (i) { return i.check; }).sort(byDate);
    var ev = all.concat(S.ext).filter(function (i) { return openEnd(i) >= t && i.date <= P.add(t, 21); }).sort(byDate);
    return '<header class="hero"><div class="wrap"><p class="d">' + long(t) + '</p>' + (next ? '<button type="button" data-item="' + esc(next.id) + '"><b>' + esc(next.title) + '</b><span class="dd">' + (next.date <= t ? '오늘' : dd(next.date)) + '</span></button>' : '<p style="font-size:1.75rem;font-weight:800;margin-top:.875rem">잡힌 일정이 없습니다</p>') +
      (wk ? '<p class="w">' + (sun === t ? '오늘은 ' : '이번 주일은 ') + esc(wk.church) + '</p>' : '') + '</div></header><div class="wrap">' +
      (!S.items.length ? '<div class="note info">아직 넣은 일정이 없습니다. 1년 목회계획표(한글 파일)를 올리면 일정과 준비 체크리스트가 한 번에 만들어집니다.</div>' + (canEdit() ? '<p style="margin-top:.75rem"><button type="button" class="btn" data-act="import">주간목회계획 불러오기</button></p>' : '') :
      '<div class="chips" role="group" aria-label="담당 고르기">' + ['', '담임목사', '부목사', '간사'].map(function (r) { return '<button type="button" class="chip" data-who="' + r + '" aria-pressed="' + (V.who === r) + '">' + (r || '모두') + '</button>'; }).join('') + '</div>' +
      '<div class="cols"><div>' +
      (late.length ? '<section class="sec late"><h2>날짜가 지났어요 <small>' + late.length + '개</small></h2><ul>' + late.slice(0, V.allLate ? 999 : 5).map(function (s) { return todoRow(s); }).join('') + '</ul>' + (late.length > 5 && !V.allLate ? '<button type="button" class="link" data-act="late">' + (late.length - 5) + '개 더 보기</button>' : '') + '</section>' : '') +
      '<section class="sec"><h2>7일 안에 할 일 <small>' + soon.length + '개</small></h2>' + (soon.length ? '<ul>' + soon.slice(0, V.allSoon ? 999 : 8).map(function (s) { return todoRow(s); }).join('') + '</ul>' + (soon.length > 8 && !V.allSoon ? '<button type="button" class="link" data-act="soon">' + (soon.length - 8) + '개 더 보기</button>' : '') : '<p class="empty">7일 안에 마감인 일이 없습니다.</p>') + '</section></div><div>' +
      (chk.length ? '<section class="sec"><h2>날짜를 확인해 주세요 <small>' + chk.length + '개</small></h2>' + chk.slice(0, V.allChk ? 999 : 4).map(function (i) { return evRow(i); }).join('') + (chk.length > 4 && !V.allChk ? '<button type="button" class="link" data-act="chk">' + (chk.length - 4) + '개 더 보기</button>' : '') + '</section>' : '') +
      '<section class="sec"><h2>3주 안의 일정</h2>' + (ev.map(function (i) { return evRow(i); }).join('') || '<p class="empty">3주 안에 잡힌 일정이 없습니다.</p>') + '</section></div></div>') + '</div>';
  }
  function cal() {
    var y = +V.month.slice(0, 4), m = +V.month.slice(5), first = V.month + '-01', st = P.add(first, -P.dt(first).getDay()), t = today(), all = S.items.concat(S.ext), h = '';
    if (V.day.slice(0, 7) !== V.month) V.day = '';
    for (var k = 0; k < 42; k++) {
      var d = P.add(st, k); if (k === 35 && d.slice(0, 7) !== V.month) break;
      var l = all.filter(function (i) { return on(i, d); }).sort(byDate);
      h += '<button type="button" data-day="' + d + '" aria-pressed="' + (V.day === d) + '" aria-label="' + long(d) + ' 일정 ' + l.length + '개" class="' + (d.slice(0, 7) !== V.month ? 'out ' : '') + (k % 7 ? '' : 's ') + (d === t ? 'today' : '') + '"><b>' + (+d.slice(8)) + '</b>' + l.slice(0, 3).map(function (i) { return '<i' + (i.id ? '' : ' class="x"') + '>' + esc(i.title) + '</i>'; }).join('') + (l.length > 3 ? '<span class="n">+' + (l.length - 3) + '</span>' : '') + '</button>';
    }
    var list = all.filter(function (i) { return V.day ? on(i, V.day) : i.date.slice(0, 7) === V.month; }).sort(byDate);
    return '<div class="wrap"><header class="top"><h1>' + y + '년 ' + m + '월</h1><button type="button" class="chip" data-act="now">오늘</button><button type="button" class="ic" data-mon="-1" aria-label="지난달">' + ico('l') + '</button><button type="button" class="ic" data-mon="1" aria-label="다음 달">' + ico('r') + '</button></header>' +
      '<div class="grid">' + P.WD.split('').map(function (w) { return '<span>' + w + '</span>'; }).join('') + h + '</div><section class="sec"><h2>' + (V.day ? long(V.day) : m + '월 일정') + ' <small>' + list.length + '개</small></h2>' + (list.map(function (i) { return evRow(i); }).join('') || '<p class="empty">일정이 없습니다.</p>') + '</section></div>';
  }
  function years() { var y = {}; S.weeks.forEach(function (w) { y[w.date.slice(0, 4)] = 1; }); return Object.keys(y).sort(); }
  function planList() {
    var q = P.norm(V.q), y = String(V.year), t = today(), out = '', mon = 0;
    if (V.q.trim()) { var r = S.items.filter(function (i) { return P.norm(i.title + i.owner + i.memo).indexOf(q) > -1; }).sort(byDate); return '<section class="sec"><h2>찾은 일정 <small>' + r.length + '개</small></h2>' + (r.map(function (i) { return evRow(i); }).join('') || '<p class="empty">찾는 일정이 없습니다.</p>') + '</section>'; }
    S.weeks.filter(function (w) { return w.date.slice(0, 4) === y; }).sort(byDate).forEach(function (w) {
      var m = +w.date.slice(5, 7), end = P.add(w.date, 6), its = S.items.filter(function (i) { return i.date >= w.date && i.date <= end; }).sort(byDate), cur = t >= w.date && t <= end;
      if (m !== mon) { mon = m; out += '<h2 class="mon" id="m' + m + '">' + m + '월</h2>'; }
      out += '<section class="wk' + (cur ? ' cur' : '') + '"><h3>' + md(w.date) + ' 주일 <small>' + esc(w.church) + '</small></h3>' + its.map(function (i) { return evRow(i, { week: 1 }); }).join('') +
        '<details><summary>계획표 원문 보기</summary><div class="raw">' + [['주요행사(사업)', w.main], ['주일오후예배', w.pm], ['해당기관 및 비고', w.org]].filter(function (x) { return x[1]; }).map(function (x) { return '<b>' + x[0] + '</b>' + esc(x[1]); }).join('') + '</div></details></section>';
    });
    return out;
  }
  function plan() {
    var ys = years(); if (!V.year || ys.indexOf(String(V.year)) < 0) { var c = String(new Date().getFullYear()); V.year = ys.indexOf(c) > -1 ? c : ys[ys.length - 1] || c; }
    return '<div class="wrap"><header class="top"><h1>' + V.year + '년 목회계획</h1></header>' + (ys.length ? '<div class="tools"><input id="q" type="search" placeholder="일정 찾기" aria-label="일정 찾기" value="' + esc(V.q) + '">' + (ys.length > 1 ? '<select id="yr" aria-label="연도">' + ys.map(function (y) { return '<option' + (y === String(V.year) ? ' selected' : '') + '>' + y + '</option>'; }).join('') + '</select>' : '') + '</div><div class="chips">' + [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(function (m) { return '<button type="button" class="chip" data-jump="' + m + '">' + m + '월</button>'; }).join('') + '</div><div id="pl">' + planList() + '</div>' :
      '<p class="empty">불러온 목회계획이 없습니다.</p>' + (canEdit() ? '<button type="button" class="btn" data-act="import">주간목회계획 불러오기</button>' : '')) + '</div>';
  }
  function more() {
    var row = function (a, t, d) { return '<button type="button" data-act="' + a + '"><span><b>' + t + '</b><small>' + d + '</small></span>' + ico('r') + '</button>'; };
    return '<div class="wrap"><header class="top"><h1>더보기</h1></header><div class="menu">' +
      (canEdit() ? row('import', '주간목회계획 불러오기', '한글 파일을 올리면 1년 일정과 체크리스트를 만듭니다') + row('tpls', '체크리스트 서식', '일정 종류마다 며칠 전에 무엇을 할지 정합니다') + row('sync', '구글 캘린더와 맞추기', '캘린더에서 고친 것을 지금 가져옵니다 (1시간마다 저절로 합니다)') : '') +
      (S.me === '담임목사' ? row('mail', '아침 알림 메일', '아침 7시에 그날 할 일을 보내 드립니다') + row('undo', '불러온 계획 지우기', '잘못 불러왔을 때 한꺼번에 되돌립니다') : '') +
      row('reload', '새로 고침', '다른 분이 바꾼 내용을 다시 읽습니다') + (URL_ ? row('logout', '나가기', esc(S.me) + ' 이름으로 들어와 있습니다') : '') + '</div></div>';
  }

  /* ---------- 창 ---------- */
  var dirty = false, back = null;
  function sheet(title, html) { if ($('#sheet').hidden) { back = document.activeElement; history.pushState({ s: 1 }, ''); } $('#shT').textContent = title; $('#shB').innerHTML = html; $('#sheet').hidden = false; document.body.classList.add('locked'); $('.box').scrollTop = 0; dirty = false; $('#shX').focus({ preventScroll: true }); }
  function hide() { $('#sheet').hidden = true; document.body.classList.remove('locked'); $('#shB').innerHTML = ''; dirty = false; if (back && back.isConnected) back.focus({ preventScroll: true }); }
  function closeSheet() { if (dirty && !confirm('저장하지 않은 내용이 있습니다. 닫을까요?')) return; dirty = false; history.back(); }
  window.addEventListener('popstate', function () { if ($('#sheet').hidden) return; if (dirty && !confirm('저장하지 않은 내용이 있습니다. 닫을까요?')) { history.pushState({ s: 1 }, ''); return; } hide(); });

  function showItem(id) {
    var i = itemOf(id); if (!i) return; var st = stepsOf(id), z = openEnd(i), T = tpl(i.type), flow = (i.flow || T.flow || '').split('\n').filter(Boolean);
    var ph = [['준비', st.filter(function (s) { return s.due < i.date; })], ['당일', st.filter(function (s) { return s.due >= i.date && s.due <= z; })], ['마친 뒤', st.filter(function (s) { return s.due > z; })]];
    sheet(i.title, (i.check ? '<div class="note"><b>확인할 점</b><br>' + esc(i.check) + (canEdit() ? '<br><button type="button" class="link" data-act="checked" data-id="' + esc(id) + '">' + (i.cal === 'on' || i.cal === '기존' ? '확인했습니다' : '이 날짜가 맞습니다 — 캘린더에 올리기') + '</button>' : '') + '</div>' : '') +
      '<dl class="meta" style="margin:.75rem 0"><dt>날짜</dt><dd>' + when(i) + ' <span class="tag">' + dd(i.date) + '</span></dd><dt>담당</dt><dd>' + esc(i.owner || '정하지 않음') + '</dd>' + (i.place ? '<dt>장소</dt><dd>' + esc(i.place) + '</dd>' : '') + (i.memo ? '<dt>메모</dt><dd>' + esc(i.memo) + '</dd>' : '') + '<dt>캘린더</dt><dd>' + (i.cal === 'on' ? (i.calId ? '교회 캘린더에 올라가 있음' : '아직 올라가지 않음') : i.cal === '기존' ? '원래 캘린더에 있던 일정 (캘린더에서 고쳐 주세요)' : '올리지 않음') + '</dd></dl>' +
      ph.map(function (p) { return p[1].length ? '<h3 class="ph">' + p[0] + '</h3><ul>' + p[1].map(function (s) { return todoRow(s, { inItem: 1 }); }).join('') + '</ul>' : ''; }).join('') + (st.length ? '' : '<p class="empty">체크리스트가 없습니다.</p>') +
      (flow.length ? '<h3 class="ph">진행 순서' + (i.flow ? '' : ' (예시 — 고쳐 쓰세요)') + '</h3><ol class="flow" style="margin:0;padding:0;list-style:none">' + flow.map(function (f) { return '<li>' + esc(f) + '</li>'; }).join('') + '</ol>' : '') +
      '<div class="row" style="margin-top:1.5rem"><button type="button" class="btn" data-act="share" data-id="' + esc(id) + '">카톡으로 보내기</button>' + (canEdit() ? '<button type="button" class="btn sub" data-act="edit" data-id="' + esc(id) + '">고치기</button>' : '') + '</div>');
    $('#sheet').dataset.id = id;
  }
  function showExt(k) {
    var e = S.ext.find(function (x) { return x.calId + '|' + x.date === k; }); if (!e) return;
    sheet(e.title, '<dl class="meta"><dt>날짜</dt><dd>' + when(e) + '</dd>' + (e.place ? '<dt>장소</dt><dd>' + esc(e.place) + '</dd>' : '') + '</dl><p class="muted" style="margin:.75rem 0 1.25rem">구글 캘린더에 바로 넣은 일정입니다.</p>' + (canEdit() ? '<button type="button" class="btn" data-act="adopt" data-id="' + esc(k) + '">준비 체크리스트 붙이기</button>' : ''));
  }

  /* 일정 넣기 · 고치기 */
  var E = null;
  function editItem(i, isNew) {
    E = { item: Object.assign({}, i), steps: isNew ? null : stepsOf(i.id).map(function (s) { return Object.assign({}, s); }), isNew: isNew, typed: !isNew || !!i.type, from: i.date };
    var o = E.item, lock = o.cal === '기존';
    sheet(isNew ? '일정 넣기' : '일정 고치기', '<form id="ed" autocomplete="off"><label for="eT">일정 이름</label><input id="eT" required maxlength="100" value="' + esc(o.title) + '" placeholder="예) 가을 힐링캠프"' + (lock ? ' readonly' : '') + '>' +
      '<div class="row"><div><label for="eD">날짜</label><input id="eD" type="date" required value="' + esc(o.date) + '"' + (lock ? ' readonly' : '') + '></div><div><label for="eZ">마지막 날 (여러 날이면)</label><input id="eZ" type="date" value="' + esc(o.end) + '"' + (lock ? ' readonly' : '') + '></div></div>' +
      '<div class="row"><div><label for="eA">시작 시각</label><input id="eA" type="time" value="' + esc(o.time) + '"' + (lock ? ' readonly' : '') + '></div><div><label for="eB">끝 시각</label><input id="eB" type="time" value="' + esc(o.endTime) + '"' + (lock ? ' readonly' : '') + '></div></div>' +
      '<div class="row"><div><label for="eK">종류</label><select id="eK">' + Object.keys(JTpl.base).map(function (k) { return '<option value="' + k + '"' + (k === (o.type || 'etc') ? ' selected' : '') + '>' + esc(JTpl.base[k].name) + '</option>'; }).join('') + '</select></div><div><label for="eO">담당</label><input id="eO" list="who" value="' + esc(o.owner) + '" placeholder="역할이나 이름"><datalist id="who">' + ROLES.slice(0, 3).map(function (r) { return '<option value="' + r + '">'; }).join('') + '</datalist></div></div>' +
      '<label for="eP">장소</label><input id="eP" maxlength="60" value="' + esc(o.place) + '"><label for="eM">메모</label><textarea id="eM" rows="2">' + esc(o.memo) + '</textarea>' +
      (lock ? '<p class="note info">원래 캘린더에 있던 일정이라 이름과 날짜는 구글 캘린더에서 고쳐 주세요.</p>' : '<label class="check"><input id="eC" type="checkbox"' + (o.cal === 'on' || o.check ? ' checked' : '') + '>교회 구글 캘린더에 올리기</label>') +
      '<h3 class="ph">준비 체크리스트</h3><div id="eS"></div><button type="button" class="link" data-act="addstep">할 일 더하기</button> <button type="button" class="link" data-act="refill">서식대로 다시 채우기</button>' +
      '<label for="eF">진행 순서 (한 줄에 하나)</label><textarea id="eF" rows="5">' + esc(o.flow || tpl(o.type || 'etc').flow) + '</textarea>' +
      '<div class="foot"><button class="btn" type="submit">저장</button></div>' + (isNew ? '' : '<button type="button" class="btn danger" data-act="del" data-id="' + esc(o.id) + '">이 일정 지우기</button>') + '</form>');
    if (isNew) refill(); else drawSteps();
  }
  function readForm() { var o = E.item, v = function (q) { return $(q).value.trim(); }; o.title = v('#eT'); o.date = v('#eD'); o.end = v('#eZ') > o.date ? v('#eZ') : ''; o.time = v('#eA'); o.endTime = o.time ? v('#eB') : ''; o.type = v('#eK'); o.owner = v('#eO'); o.place = v('#eP'); o.memo = v('#eM'); if ($('#eC')) o.cal = $('#eC').checked ? 'on' : 'off'; var f = v('#eF'); o.flow = f === (tpl(o.type).flow || '') ? '' : f; readSteps(); }
  function readSteps() { $$('#eS .se').forEach(function (r) { var s = E.steps[+r.dataset.n]; s.text = $('.x', r).value.trim(); s.due = $('.y', r).value || E.item.date; }); }
  function drawSteps() { $('#eS').innerHTML = E.steps.map(function (s, n) { return '<div class="se" data-n="' + n + '"><input class="x" aria-label="할 일" maxlength="100" value="' + esc(s.text) + '"><input class="y" type="date" aria-label="마감일" value="' + esc(s.due) + '"><button type="button" class="ic" data-rm="' + n + '" aria-label="지우기">' + ico('x') + '</button></div>'; }).join('') || '<p class="empty">없습니다.</p>'; }
  function refill() { var k = $('#eK').value; E.item.date = $('#eD').value; E.item.end = $('#eZ').value; E.steps = P.stepsFor(E.item, tpl(k), today()); drawSteps(); }
  function blank(d) { return { id: 'i' + P.uid(), date: d || today(), end: '', time: '', endTime: '', title: '', type: '', owner: '', place: '', memo: '', flow: '', src: '직접', batch: '', cal: 'on', calId: '', check: '' }; }
  function saveEdit() {
    readForm(); var o = E.item, steps = E.steps.filter(function (s) { return s.text; }); if (!o.title) return toast('일정 이름을 넣어 주세요.');
    if (!E.isNew && o.date !== E.from) o.check = '';
    S.items = S.items.filter(function (x) { return x.id !== o.id; }).concat(o); S.steps = S.steps.filter(function (s) { return s.itemId !== o.id; }).concat(steps); S.ext = S.ext.filter(function (e) { return e.calId + e.date !== o.calId + o.date; });
    dirty = false; draw(); showItem(o.id); toast(o.cal === 'on' && URL_ ? '저장했습니다. 교회 캘린더에도 올립니다.' : '저장했습니다.'); send('saveItem', { item: Object.assign({}, o), steps: steps.map(function (s) { return Object.assign({}, s); }) });
  }

  /* ---------- 주간목회계획 불러오기 ---------- */
  var I = null;
  function importStart() {
    var y = new Date().getFullYear() + (new Date().getMonth() > 8 ? 1 : 0); I = null;
    sheet('주간목회계획 불러오기', '<p class="muted">월 · 주일 · 교회력 · 주요행사 · 오후예배 칸이 있는 계획표를 읽습니다. 저장하기 전에 하나씩 확인하실 수 있습니다.</p>' +
      '<label class="drop" for="fl"><b>한글 파일 고르기</b><span class="muted">.hwp 또는 .hwpx</span></label><input id="fl" type="file" accept=".hwp,.hwpx" style="position:absolute;opacity:0;width:1px;height:1px;min-height:0;padding:0">' +
      '<label for="yy">연도</label><input id="yy" type="number" min="2020" max="2099" value="' + y + '"><p class="small muted" style="margin-top:.375rem">파일에 연도가 적혀 있으면 그 연도를 먼저 씁니다.</p>' +
      '<label for="pp">또는 표를 복사해서 여기에 붙여넣기</label><textarea id="pp" rows="3" placeholder="한글이나 엑셀에서 표 전체를 복사해 붙여넣으세요"></textarea><p id="iMsg" class="err" role="alert"></p>');
  }
  function gotDoc(doc, name) {
    var y = P.yearOf(doc, name) || +$('#yy').value, w = P.weeksOf(doc, y); if (!w.length) throw new Error('계획표를 찾지 못했습니다. 첫 줄에 「월」과 「주일」 칸이 있는지 확인해 주세요.');
    var list = P.itemsOf(w); list.forEach(function (i) { i.dup = S.items.some(function (x) { return x.date === i.date && P.norm(x.title) === P.norm(i.title); }); });
    I = { year: y, weeks: w, list: list, only: false, open: -1 }; review();
  }
  function review() {
    var bad = I.list.filter(function (i) { return i.warn; }).length, n = I.list.filter(function (i) { return i.use && !i.dup; }).length, mon = 0, off = I.weeks.filter(function (w) { return w.warn; });
    var top = $('.box').scrollTop;
    var html = '<p>주일 <b>' + I.weeks.length + '주</b>에서 일정 <b>' + I.list.length + '개</b>를 찾았습니다.' + (bad ? ' <span class="err">날짜를 확인할 일정이 ' + bad + '개</span> 있습니다. 확인하실 때까지 캘린더에는 올리지 않습니다.' : '') + '</p>' + (off.length ? '<div class="note">' + off.map(function (w) { return md(w.date); }).join(', ') + '은 ' + I.year + '년에 주일이 아닙니다. 연도가 맞는지 확인해 주세요.</div>' : '') +
      '<div class="chips"><button type="button" class="chip" data-only="0" aria-pressed="' + !I.only + '">모두</button><button type="button" class="chip" data-only="1" aria-pressed="' + I.only + '">확인할 것 ' + bad + '</button></div>' +
      I.list.map(function (i, k) {
        if (I.only && !i.warn) return ''; var m = +i.week.slice(5, 7), h = ''; if (m !== mon) { mon = m; h = '<h3 class="ph">' + m + '월</h3>'; }
        return h + '<div class="rv' + (i.use && !i.dup ? '' : ' off') + '"><div class="hd"><label class="check"><input type="checkbox" data-use="' + k + '"' + (i.use && !i.dup ? ' checked' : '') + (i.dup ? ' disabled' : '') + ' aria-label="' + esc(i.title) + ' 넣기"></label><button type="button" data-open="' + k + '" aria-expanded="' + (I.open === k) + '"><b>' + esc(i.title) + '</b><small>' + when(i) + ' · ' + esc(JTpl.base[i.type].name) + (i.dup ? ' · 이미 있음' : '') + '</small>' + (i.warn ? '<small class="warn">' + esc(i.warn) + '</small>' : '') + '</button></div>' +
          (i.fix ? '<button type="button" class="link" data-fix="' + k + '">' + long(i.fix) + '로 바꾸기</button>' : '') +
          (I.open === k ? '<div class="row"><div><label for="rT">이름</label><input id="rT" data-f="title" value="' + esc(i.title) + '"></div><div><label for="rK">종류</label><select id="rK" data-f="type">' + Object.keys(JTpl.base).map(function (t) { return '<option value="' + t + '"' + (t === i.type ? ' selected' : '') + '>' + esc(JTpl.base[t].name) + '</option>'; }).join('') + '</select></div></div><div class="row"><div><label for="rD">날짜</label><input id="rD" type="date" data-f="date" value="' + i.date + '"></div><div><label for="rZ">마지막 날</label><input id="rZ" type="date" data-f="end" value="' + i.end + '"></div></div><label class="check"><input type="checkbox" data-f="cal"' + (i.cal ? ' checked' : '') + '>교회 구글 캘린더에 올리기</label>' : '') + '</div>';
      }).join('') + '<div class="foot"><button type="button" class="btn" data-act="doimport"' + (n ? '' : ' disabled') + '>' + n + '개 일정 넣기</button></div>';
    sheet(I.year + '년 목회계획 확인', html); $('.box').scrollTop = top; dirty = true;
  }
  async function doImport(btn) {
    var batch = I.year + '년 계획 ' + today(), t = today(), its = I.list.filter(function (i) { return i.use && !i.dup; }).map(function (i) { return Object.assign(blank(i.date), { end: i.end, time: i.time, title: i.title, type: i.type, owner: i.owner, memo: i.memo || '', src: '목회계획', batch: batch, cal: i.cal && !i.warn ? 'on' : 'off', check: i.warn || '' }); });
    btn.disabled = true; var done = 0, warn = '';
    try {
      await api('importWeeks', { year: I.year, weeks: I.weeks });
      for (var k = 0; k < its.length; k += 12) {
        var part = its.slice(k, k + 12), st = []; part.forEach(function (i) { st = st.concat(P.stepsFor(i, tpl(i.type), t)); });
        btn.textContent = '넣는 중… ' + k + ' / ' + its.length; var r = await api('importItems', { items: part, steps: st }); done += r.added; warn = r.warn || warn;
      }
      dirty = false; history.back(); V.tab = 'plan'; V.year = I.year; await load(false, true); toast(warn || '일정 ' + done + '개와 준비 체크리스트를 넣었습니다.');
    } catch (e) { btn.disabled = false; btn.textContent = '이어서 넣기'; toast((done ? done + '개까지 넣고 멈췄습니다. 다시 누르면 이어서 넣습니다. ' : '') + e.message); }
  }

  /* ---------- 서식 · 알림 · 되돌리기 ---------- */
  function tplList() { sheet('체크리스트 서식', '<p class="muted">여기서 고친 서식은 앞으로 만드는 일정부터 쓰입니다.</p><div class="menu">' + Object.keys(JTpl.base).filter(function (k) { return k !== 'ref'; }).map(function (k) { return '<button type="button" data-tpl="' + k + '"><span><b>' + esc(JTpl.base[k].name) + '</b><small>할 일 ' + tpl(k).steps.length + '개' + (S.tpl.some(function (t) { return t.type === k; }) ? ' · 고침' : '') + '</small></span>' + ico('r') + '</button>'; }).join('') + '</div>'); }
  var T = null;
  function tplEdit(k) { var t = tpl(k); T = { k: k, steps: t.steps.map(function (s) { return s.slice(); }) }; sheet(t.name + ' 서식', '<p class="muted">0은 당일, -7은 끝나고 7일 뒤입니다.</p><div id="tS"></div><button type="button" class="link" data-act="taddstep">할 일 더하기</button><label for="tO">기본 담당</label><input id="tO" value="' + esc(t.owner) + '"><label for="tF">진행 순서 예시 (한 줄에 하나)</label><textarea id="tF" rows="6">' + esc(t.flow) + '</textarea><div class="foot"><button type="button" class="btn" data-act="tsave">저장</button></div>' + (S.tpl.some(function (x) { return x.type === k; }) ? '<button type="button" class="btn sub" data-act="treset">처음 서식으로 되돌리기</button>' : '')); tDraw(); }
  function tDraw() { $('#tS').innerHTML = T.steps.map(function (s, n) { return '<div class="te" data-n="' + n + '"><input class="y" type="number" min="-60" max="200" aria-label="며칠 전" value="' + s[0] + '"><input class="x" aria-label="할 일" value="' + esc(s[1]) + '"><button type="button" class="ic" data-trm="' + n + '" aria-label="지우기">' + ico('x') + '</button></div>'; }).join(''); }
  function tRead() { $$('#tS .te').forEach(function (r) { T.steps[+r.dataset.n] = [parseInt($('.y', r).value, 10) || 0, $('.x', r).value.trim()]; }); }
  function mailForm() { var c = S.conf || {}; sheet('아침 알림 메일', '<p class="muted">아침 7시쯤, 오늘 할 일과 날짜가 지난 일, 곧 다가올 일정을 메일로 보냅니다. 알릴 일이 없는 날은 보내지 않습니다. 담임목사는 모든 일을, 다른 분은 자기 담당만 받습니다.</p>' + ROLES.map(function (r, n) { var k = '알림 메일 — ' + r; return '<label for="ml' + n + '">' + r + '</label><input id="ml' + n + '" type="email" data-mail="' + k + '" value="' + esc(c[k]) + '" placeholder="비워 두면 보내지 않습니다">'; }).join('') + '<div class="foot"><button type="button" class="btn" data-act="msave">저장</button></div>'); }
  function undoList() { var b = {}; S.items.forEach(function (i) { if (i.batch) b[i.batch] = (b[i.batch] || 0) + 1; }); sheet('불러온 계획 지우기', '<p class="muted">앱이 캘린더에 올린 일정도 함께 지워집니다. 원래 캘린더에 있던 일정은 그대로 둡니다.</p>' + (Object.keys(b).map(function (k) { return '<button type="button" class="btn danger" style="margin-top:.75rem" data-undo="' + esc(k) + '">' + esc(k) + ' — ' + b[k] + '개 지우기</button>'; }).join('') || '<p class="empty">불러온 계획이 없습니다.</p>')); }

  function shareText(i) { var st = stepsOf(i.id), flow = i.flow; return '[장유중앙교회] ' + i.title + '\n' + when(i) + (i.place ? '\n장소: ' + i.place : '') + (i.owner ? '\n담당: ' + i.owner : '') + (i.memo ? '\n' + i.memo : '') + (st.length ? '\n\n준비할 일\n' + st.map(function (s) { return (s.done ? '✓ ' : '□ ') + md(s.due) + '(' + wd(s.due) + ') ' + s.text; }).join('\n') : '') + (flow ? '\n\n진행 순서\n' + flow.split('\n').filter(Boolean).map(function (f, n) { return (n + 1) + '. ' + f; }).join('\n') : ''); }
  async function share(i) { var t = shareText(i); if (navigator.share) { try { await navigator.share({ text: t }); return; } catch (e) { if (e.name === 'AbortError') return; } } try { await navigator.clipboard.writeText(t); toast('복사했습니다. 카톡 대화방에 붙여넣으세요.'); } catch (e) { sheet('보낼 글', '<textarea rows="14">' + esc(t) + '</textarea>'); } }

  /* ---------- 누르기 ---------- */
  var ACTS = {
    import: importStart, late: function () { V.allLate = true; draw(); }, chk: function () { V.allChk = true; draw(); }, soon: function () { V.allSoon = true; draw(); }, now: function () { V.month = today().slice(0, 7); V.day = today(); draw(); },
    tpls: tplList, mail: mailForm, undo: undoList, doimport: doImport,
    reload: function (b) { load(false, true).then(function () { toast('새로 읽었습니다.'); }); }, logout: function () { if (box.length && !confirm('아직 저장하지 못한 것이 ' + box.length + '개 있습니다. 나가면 사라집니다. 나갈까요?')) return; ls.set('box', null); ls.set('token', null); ls.set('cache', null); location.reload(); },
    sync: async function () { toast('캘린더와 맞추는 중입니다…'); try { var r = await api('sync'); await load(false, true); toast(r.changed ? '바뀐 일정 ' + r.changed + '개를 가져왔습니다.' : '이미 맞춰져 있습니다.'); } catch (e) { toast(e.message); } },
    share: function (b) { share(itemOf(b.dataset.id)); }, edit: function (b) { editItem(itemOf(b.dataset.id)); },
    adopt: function (b) { var e = S.ext.find(function (x) { return x.calId + '|' + x.date === b.dataset.id; }), k = JTpl.typeOf(e.title); editItem(Object.assign(blank(e.date), { title: e.title, end: e.end, time: e.time, endTime: e.endTime, place: e.place, cal: '기존', calId: e.calId, src: '캘린더', type: k, owner: tpl(k).owner }), true); },
    checked: function (b) { var i = Object.assign({}, itemOf(b.dataset.id)); if (i.cal !== '기존') i.cal = 'on'; i.check = ''; S.items = S.items.filter(function (x) { return x.id !== i.id; }).concat(i); draw(); showItem(i.id); toast('확인했습니다.'); send('saveItem', { item: Object.assign({}, i) }); },
    addstep: function () { readSteps(); E.steps.push({ id: 's' + P.uid(), itemId: E.item.id, text: '', due: $('#eD').value, owner: '', done: false, doneAt: '', doneBy: '' }); drawSteps(); $$('#eS .x').pop().focus(); },
    refill: function () { readSteps(); if (E.steps.some(function (s) { return s.done; }) && !confirm('체크한 기록이 사라집니다. 다시 채울까요?')) return; refill(); dirty = true; },
    del: function (b) { var i = itemOf(b.dataset.id); if (!confirm('「' + i.title + '」 일정을 지울까요?' + (i.cal === 'on' && i.calId ? '\n교회 캘린더에서도 지워집니다.' : ''))) return; S.items = S.items.filter(function (x) { return x.id !== i.id; }); S.steps = S.steps.filter(function (s) { return s.itemId !== i.id; }); dirty = false; history.back(); draw(); toast('지웠습니다.'); send('delItem', { id: i.id }); },
    taddstep: function () { tRead(); T.steps.push([7, '']); tDraw(); $$('#tS .x').pop().focus(); },
    tsave: function (b) { tRead(); var j = JSON.stringify({ steps: T.steps.filter(function (s) { return s[1]; }).sort(function (a, c) { return c[0] - a[0]; }), owner: $('#tO').value.trim(), flow: $('#tF').value.trim() }); busy(b, async function () { await api('saveTpl', { type: T.k, json: j }); S.tpl = S.tpl.filter(function (t) { return t.type !== T.k; }).concat({ type: T.k, json: j }); tplList(); toast('서식을 저장했습니다.'); }); },
    treset: function (b) { busy(b, async function () { await api('saveTpl', { type: T.k, json: '' }); S.tpl = S.tpl.filter(function (t) { return t.type !== T.k; }); tplList(); }); },
    msave: function (b) { var c = {}; $$('[data-mail]').forEach(function (i) { c[i.dataset.mail] = i.value; }); busy(b, async function () { S.conf = (await api('conf', { conf: c })).conf; dirty = false; history.back(); toast('저장했습니다.'); }); }
  };
  document.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (e.target.id === 'sheet') return closeSheet(); if (!b) return; var d = b.dataset;
    if (b.id === 'shX') closeSheet(); else if (b.id === 'add') editItem(blank(V.tab === 'cal' && V.day ? V.day : ''), true);
    else if (d.tab) { V.tab = d.tab; draw(); scrollTo(0, 0); } else if (d.item) showItem(d.item); else if (d.ext) showExt(d.ext); else if (d.who != null) { V.who = d.who; draw(); }
    else if (d.day) { V.day = V.day === d.day ? '' : d.day; if (V.day && V.day.slice(0, 7) !== V.month) V.month = V.day.slice(0, 7); draw(); }
    else if (d.mon) { var x = new Date(+V.month.slice(0, 4), +V.month.slice(5) - 1 + +d.mon, 1); V.month = P.ymd(x).slice(0, 7); draw(); }
    else if (d.jump) { if (V.q) { V.q = ''; draw(); } var h = $('#m' + d.jump); if (h) h.nextElementSibling.scrollIntoView(), scrollBy(0, -56); }
    else if (d.rm) { readSteps(); E.steps.splice(+d.rm, 1); drawSteps(); dirty = true; } else if (d.trm) { tRead(); T.steps.splice(+d.trm, 1); tDraw(); dirty = true; } else if (d.tpl) tplEdit(d.tpl);
    else if (d.only) { I.only = d.only === '1'; I.open = -1; review(); } else if (d.open) { I.open = I.open === +d.open ? -1 : +d.open; review(); } else if (d.fix) { var i = I.list[+d.fix]; i.date = i.fix; i.fix = ''; i.warn = ''; review(); }
    else if (d.undo) { if (confirm('「' + d.undo + '」로 넣은 일정을 모두 지울까요?')) busy(b, async function () { for (var r = { left: 1 }; r.left;) r = await api('undoImport', { batch: d.undo }); await load(false, true); undoList(); toast('지웠습니다.'); }); }
    else if (d.act) ACTS[d.act](b);
  });
  document.addEventListener('change', async function (e) {
    var t = e.target, d = t.dataset;
    if (d.step) { var s = S.steps.find(function (x) { return x.id === d.step; }), iid = !$('#sheet').hidden && $('#sheet').dataset.id; s.done = t.checked; s.doneBy = t.checked ? S.me : ''; s.doneAt = t.checked ? today() : ''; t.closest('.todo').classList.toggle('done', s.done);
      if (s.done && !iid) toast('마쳤습니다: ' + s.text); setTimeout(draw, 350); send('step', { id: s.id, done: s.done }); }
    else if (t.id === 'fl' && t.files[0]) { $('#iMsg').textContent = ''; try { gotDoc(await P.readFile(t.files[0]), t.files[0].name); } catch (x) { $('#iMsg').textContent = x instanceof RangeError || x instanceof TypeError ? '파일을 읽지 못했습니다. 한글에서 다시 저장한 뒤 올려 주세요.' : x.message; t.value = ''; } }
    else if (d.use) { I.list[+d.use].use = t.checked; review(); }
    else if (d.f) { var i = I.list[I.open]; if (d.f === 'cal') i.cal = t.checked; else if (d.f !== 'date' || t.value) i[d.f] = t.value; if (d.f === 'type') i.owner = tpl(i.type).owner; if (d.f === 'date') { i.warn = ''; i.fix = ''; } if (i.end && i.end <= i.date) i.end = ''; review(); }
    else if (t.id === 'yr') { V.year = t.value; draw(); }
    else if (t.id === 'eK') { E.typed = true; if (!$('#eO').value || E.auto === $('#eO').value) $('#eO').value = E.auto = tpl(t.value).owner; if (E.isNew) { refill(); $('#eF').value = tpl(t.value).flow; } }
    else if (t.id === 'eD' && E) { if (E.isNew) refill(); else if (t.value) { readSteps(); var n = P.diff(t.value, E.item.date); E.steps.forEach(function (s) { if (!s.done) s.due = P.add(s.due, n); }); E.item.date = t.value; drawSteps(); } }
    if (t.closest('#ed') || t.closest('#shB [data-mail]') || t.closest('.te')) dirty = true;
  });
  document.addEventListener('input', function (e) {
    var t = e.target; if (t.id === 'q') { V.q = t.value; $('#pl').innerHTML = planList(); }
    if (t.id === 'eT' && E.isNew && !E.typed) { var k = JTpl.typeOf(t.value); if ($('#eK').value !== k) { $('#eK').value = k; $('#eF').value = tpl(k).flow; if (!$('#eO').value || E.auto === $('#eO').value) $('#eO').value = E.auto = tpl(k).owner; refill(); } }
  });
  document.addEventListener('paste', function (e) { if (e.target.id !== 'pp') return; e.preventDefault(); $('#iMsg').textContent = ''; try { gotDoc(P.readPaste(e.clipboardData.getData('text/html'), e.clipboardData.getData('text/plain')), ''); } catch (x) { $('#iMsg').textContent = x.message; } });
  document.addEventListener('submit', function (e) { e.preventDefault(); if (e.target.id === 'ed') saveEdit(); if (e.target.id === 'lgForm') login(e.target); });
  document.addEventListener('keydown', function (e) { if ($('#sheet').hidden) return; if (e.key === 'Escape') closeSheet(); if (e.key === 'Tab') { var f = $$('#sheet button,#sheet input,#sheet select,#sheet textarea,#sheet summary').filter(function (x) { return x.offsetParent; }), a = f[0], z = f[f.length - 1]; if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } } });

  /* ---------- 들어가기 ---------- */
  function showLogin() { if (!$('#sheet').hidden) hide(); S.me = ''; $('#app').hidden = true; $('#login').hidden = false; $('#lgRoles').innerHTML = '<legend>어느 분이신가요?</legend>' + ROLES.map(function (r) { return '<label class="pick"><input type="radio" name="role" required value="' + r + '"' + (ls.get('role') === r ? ' checked' : '') + '><span>' + r + '</span></label>'; }).join(''); $('#lgPin').value = ''; }
  async function login(f) {
    var role = f.role.value, dev = ls.get('dev') || P.uid() + P.uid(); ls.set('dev', dev); $('#lgMsg').textContent = '';
    var b = $('.btn', f); b.disabled = true; b.textContent = '확인 중…';
    try { var r = await api('login', { role: role, pin: $('#lgPin').value, dev: dev }); if (ls.get('role') !== role && box.length) { box = []; ls.set('box', null); toast('다른 이름으로 들어와, 보내지 못한 것은 지웠습니다.'); } ls.set('token', r.token); ls.set('role', role); if (box.length) { await flush(); await load(); } else { take(r.data); loadExt(); } } catch (e) { $('#lgMsg').textContent = e.message; } finally { b.disabled = false; b.textContent = '들어가기'; }
  }
  if (history.state && history.state.s) history.replaceState(null, '');
  if (!URL_) load(); else if (!ls.get('token')) showLogin(); else { try { var c = JSON.parse(ls.get('cache')); if (c) { Object.assign(S, c); draw(); } } catch (e) {} if (box.length) flush().then(function () { load(); }); else load(); }
  document.addEventListener('visibilitychange', function () { if (document.hidden || !S.me || !URL_) return; if (box.length) flush(); else if ($('#sheet').hidden && Date.now() - loadAt > 6e4) load(true); });
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(function () {});
})();
