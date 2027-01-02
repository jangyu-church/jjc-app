/* 2027년 목회계획서: 화면. 내용은 data.js, 봉투 장면은 scene.js */
'use strict';
(() => {
  const P = window.PLAN, $ = s => document.querySelector(s), root = document.documentElement;
  const home = $('#home'), read = $('#read'), sheet = $('#sheet'), stack = $('#stack'), gl = $('#gl'), cover = $('#cover'), find = $('#find'), setD = $('#set');
  /* 닫는 따옴표·괄호 바로 뒤 조사와 「오전 9시 ~ 저녁 9시」가 줄 끝에서 갈라지지 않게 함 */
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])).replace(/([’”)])(?=[가-힣])/g, '$1\u2060').replace(/(오전|오후|저녁) (?=\d)/g, '$1\u00a0').replace(/ ~ /g, '\u00a0~\u00a0');
  /* 쉼표로 나열한 것은 낱낱이 한 덩어리로 (중간에서 줄이 바뀌지 않게) */
  const list = s => String(s).split(/, (?![^(]*\))/).map((x, i, a) => `<span class="k">${esc(x)}${i < a.length - 1 ? ',' : ''}</span>`).join(' ');
  const ico = n => `<svg aria-hidden="true"><use href="#i-${n}"/></svg>`;
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const st = { get(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }, set(k, v) { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch (e) { } } };

  /* ---- 날짜 ---- */
  const WD = '일월화수목금토', day = k => new Date(Date.UTC(2027, k.slice(0, 2) - 1, +k.slice(3))), wd = k => day(k).getUTCDay();
  const add = (k, n) => { const d = day(k); d.setUTCDate(d.getUTCDate() + n); return d.getUTCFullYear() === 2027 ? d.toISOString().slice(5, 10) : ''; };
  const md = k => `${+k.slice(0, 2)}월 ${+k.slice(3)}일`, mdw = k => `${md(k)}(${WD[wd(k)]})`;
  const today = (() => { const n = new Date(), y = n.getFullYear(); return y < 2027 ? '00-00' : y > 2027 ? '99-99' : String(n.getMonth() + 1).padStart(2, '0') + '-' + String(n.getDate()).padStart(2, '0'); })();
  const nowM = today === '00-00' ? 0 : today === '99-99' ? 0 : +today.slice(0, 2);
  const CAL = P.CAL.slice().sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);

  /* ---- 봉투 ---- */
  /* 테마마다 봉투 열두 장의 색. '' = 교회색(기본) */
  const HUE = { '': ['#4E0848', '#6B1C62', '#86307C', '#A85C9F', '#C58ABD', '#DDBBD8', '#EDE3F0', '#D5E8F2', '#B3D6E8', '#84BFDD', '#4A97C2', '#1B6C9E'],
    lamp: ['#143763', '#1D4F8B', '#2A69AE', '#3772B4', '#8FB9E3', '#C2D9F0', '#EFF3F5', '#FCEFCB', '#FADD93', '#F3C55B', '#E0A63B', '#8A5A0C'],
    sky: ['#083756', '#0B5280', '#176C9F', '#2977A5', '#8CC1DF', '#BEDDED', '#EDF5F8', '#D6EFEC', '#ADDEDA', '#7BC6C3', '#55B2B0', '#126866'],
    forest: ['#113B29', '#1A553B', '#2B6F4F', '#437F60', '#9CC5AE', '#C9E0D2', '#F1F4EC', '#EFE8CF', '#E0D0A2', '#CBB274', '#B19352', '#6B5222'],
    sunset: ['#641B11', '#8A2B1B', '#AE432D', '#BB533B', '#EDB19B', '#F6D4C6', '#FBF2ED', '#ECE1F0', '#D0BEDE', '#B196C8', '#A083BA', '#523871'] };
  const hue = () => { const c = root.getAttribute('data-color') || ''; return HUE[c] ? c : ''; }, COL = i => HUE[hue()][i];
  const LINING = { '': ['#F3E9F1', '#EFF6FA'], lamp: ['#FBF1D8', '#FFF8E6'], sky: ['#E6F3F9', '#ECF8F7'], forest: ['#EDF4E6', '#F8F3E2'], sunset: ['#FBE7DC', '#F5EEF9'] };
  const look = i => i < 4 ? { lining: LINING[hue()][0], thread: '#B98F4B', wax: '#A67C3E' } : i < 9 ? { lining: COL(1), thread: COL(5), wax: COL(1) } : { lining: LINING[hue()][1], thread: COL(10), wax: COL(1) };
  const cls = i => i < 4 || i > 10 ? '' : i < 7 ? ' lt' : ' bl', front = i => `img/${hue() ? hue() + '/' : ''}f${i + 1}.webp`;
  stack.innerHTML = P.chapters.map((c, i) => `<a class="env${cls(i)}" href="#${c.id}" data-i="${i}" style="background-image:url(${front(i)});background-color:${COL(i)}"><i></i><span>${esc(c.t)}<small>${esc(c.d)}</small></span></a>`).join('');

  /* 다음 일정과 이번 주일 기도 */
  (() => {
    if (today === '99-99') return;
    const n = CAL.find(c => (c[1] || c[0]) >= today), p = P.pray.find(x => x[0] >= today), row = (h, a, b) => `<a href="#${h}"><span>${a}</span><b>${esc(b)}</b>${ico('next')}</a>`;
    let h = '';
    if (n) { const same = CAL.filter(c => c[0] === n[0]).length - 1; h += row('calendar/' + +n[0].slice(0, 2), md(n[0]) + ` (${WD[wd(n[0])]})`, n[2] + (same ? ` 외 ${same}건` : '')); }
    if (p) h += row('roster/' + +p[0].slice(0, 2), p[0] === today ? '오늘 예배' : '주일 기도', p[1][0] === '=' ? (/예배/.test(p[1]) ? '더드림예배' : '1·2부 ' + p[1].slice(1)) + ' · 수요 ' + p[4] : `1부 ${p[1]} · 2부 ${p[2]}`);
    $('#slip').innerHTML = h;
  })();

  /* ================= 장마다의 글 ================= */
  const items = a => a.map(([h, x]) => `<div class="item">${h ? `<h4>${esc(h)}</h4>` : ''}<p>${esc(x)}</p></div>`).join('');
  const tabs = (c, names, cur, aria, now) => `<div class="tabs ${c}" role="tablist" aria-label="${aria}">${names.map((n, i) => `<button role="tab" data-sub="${i + 1}" aria-selected="${i + 1 === cur}"${i + 1 === now ? ' class="now"' : ''}>${esc(n)}</button>`).join('')}</div>`;
  const MON = [...Array(12)].map((_, i) => i + 1 + '월'), pick = (s, n, d) => s >= 1 && s <= n ? +s : d;
  const ppl = v => v.split(' ').map(n => `<span>${esc(n)}</span>`).join('');
  const isNames = v => !/[,()]|교인|당회서기|당회장$/.test(v);
  const val = v => v.includes('|') ? v.split('|').map(x => `<b class="pr">${ppl(x)}</b>`).join('') : v.includes(' / ') ? v.split(' / ').map(x => `<em>${ppl(x.replace(/^(정|부|위원장) /, '$1\u00a0').replace(/ (?=[^()]*\))/g, '\u00a0'))}</em>`).join('') : isNames(v) ? ppl(v.replace(/ (목사|장로)$/, '\u00a0$1').replace(/^정 /, '정\u00a0')) : `<i>${esc(v)}</i>`;
  const dl = a => `<dl>${a.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${val(v)}</dd>`).join('')}</dl>`;
  const org = (a, c = '') => `<div class="org ${c}">${a.map(([t, r]) => `<section><h4>${esc(t)}</h4>${dl(r)}</section>`).join('')}</div>`;
  const year = m => `<ol class="yr">${m.map((x, i) => `<li${i + 1 === nowM ? ' class="on"' : ''}><b>${i + 1}월</b><div>${list(x)}</div></li>`).join('')}</ol>`;
  const monNav = m => `<div class="mn">${m > 1 ? `<button data-sub="${m - 1}">${ico('back')}${m - 1}월</button>` : '<i></i>'}${m < 12 ? `<button data-sub="${m + 1}">${m + 1}월${ico('next')}</button>` : ''}</div>`;
  let kind = '';

  const V = {
    vision() {
      const v = P.vision, cr = ([k, x]) => { const i = x.lastIndexOf(k); return `<li>${esc(x.slice(0, i))}<b>${esc(k)}</b>${esc(x.slice(i + k.length))}</li>`; };
      return `<h2 class="goal"><span>주의 영으로</span> <span>새롭게 하소서</span></h2><p class="en" lang="en">${v.en}</p>
        <p class="big">${esc(v.verse)}</p><p class="ref">${v.ref}</p>
        <div class="two"><div><span>교회 사명</span><p>${esc(v.mission)}</p></div><div><span>교단 주제</span><p>${esc(v.synod)}</p></div></div>
        <h3>다섯 가지 핵심 가치</h3><ul class="heart">${v.values.map(([e, k]) => `<li><i aria-hidden="true">${e[0]}</i><div><b lang="en">${e}</b><span>${esc(k)}</span></div></li>`).join('')}</ul>
        <h3>공동체 고백</h3><div class="creed">${v.open.map(x => `<p>${esc(x)}</p>`).join('')}<ul>${v.creed.map(cr).join('')}</ul><p>${esc(v.close)}</p></div>`;
    },
    greeting() { return `<div class="letter"><h2>${esc(P.greeting[0])}</h2>${P.greeting.slice(1).map(x => `<p>${esc(x)}</p>`).join('')}<p class="sign">담임목사 <b>이경로</b></p></div>`; },
    tasks(s) {
      const n = pick(s, 4, 1), t = P.tasks[n - 1];
      return `<h2>네 가지 중점 과제</h2><p class="lead">${esc(P.tasksIntro)}</p>
        ${tabs('t4', P.tasks.map(x => x.n), n, '중점 과제')}
        <div class="pane"><h3>${esc(t.t)}</h3><p>${esc(t.p)}</p>
        <dl class="fact"><dt>비전 말씀</dt><dd>${esc(t.v)}</dd><dt>한 줄 전략</dt><dd>${esc(t.s)}</dd><dt>목표</dt><dd>${t.g.map(esc).join('<br>')}</dd></dl>
        ${items(t.i)}
        <h3>${esc(t.n)}, 분기마다 이렇게</h3><ol class="q">${t.q.map((x, i) => `<li><b>${i * 3 + 1}~${i * 3 + 3}월</b>${esc(x)}</li>`).join('')}</ol></div>
        <h3>세 가지 영적 사명</h3><ol class="call">${P.callings.map(([h, x]) => `<li><h4>${esc(h)}</h4><p>${esc(x)}</p></li>`).join('')}</ol>`;
    },
    team() {
      const row = (h, a) => `<li><h4>${esc(h)}</h4>${a.map(([k, x]) => `<p><span>${k}</span><i>${list(x)}</i></p>`).join('')}</li>`;
      return `<h2>함께 나누는 일</h2><p class="lead">행정은 간사와 목회 앱이 맡고, 담임목사는 말씀과 목양에 집중합니다.</p>
        <h3>누가 무엇을 맡나요</h3><ul class="duty">${P.roles.map(r => row(r[0], [['맡는 일', r[1]], ['맡지 않는 일', r[2]]])).join('')}</ul>
        <h3>목회 앱</h3><ul class="duty">${P.apps.map(r => row(r[0], [['앱', r[1]], ['하는 일', r[2]]])).join('')}</ul>
        <h3>다섯 가지 운영 원칙</h3>${items(P.rules)}`;
    },
    ministry(s) {
      const n = pick(s, 10, 1);
      return `<h2>열 가지 사역</h2><button class="all" data-act="all">모두 펼치기</button>
        ${P.ministry.map((m, i) => `<details${i + 1 === n ? ' open' : ''} data-n="${i + 1}"><summary><span><b>${esc(m.t)}</b><small>${esc(m.s)}</small></span>${ico('next')}</summary><div>${m.p ? `<p>${esc(m.p)}</p>` : ''}${items(m.i)}</div></details>`).join('')}`;
    },
    week() {
      const T = a => `<ul class="time">${a.map(([n, t, x]) => `<li><b>${esc(n)}</b><i>${esc(t)}</i>${x ? `<small>${esc(x)}</small>` : ''}</li>`).join('')}</ul>`, w = nowM ? WD[wd(today)] : '';
      return `<h2>예배와 한 주</h2><h3>주일</h3>${T(P.sunday)}<p class="note">${esc(P.sundayNote)}</p><h3>주중 예배와 기도회</h3>${T(P.weekday)}<p class="note">${esc(P.daily)}</p>
        <h3>요일별 사역</h3><ol class="day">${P.days.map(([d, a, b]) => `<li${d === w ? ' class="on"' : ''}><b>${d}</b><div>${b ? `<p><span>오전</span><i>${list(a)}</i></p><p><span>오후</span><i>${list(b)}</i></p>` : `<i>${esc(a)}</i>`}</div></li>`).join('')}</ol><p class="note">${esc(P.visit)}</p>`;
    },
    calendar(s) {
      const m = pick(s, 12, nowM || 1), mm = String(m).padStart(2, '0'), L = CAL.filter(c => c[0].slice(0, 2) === mm && (!kind || c[4] === kind)), n = new Date(Date.UTC(2027, m, 0)).getUTCDate(), K = d => mm + '-' + String(d).padStart(2, '0');
      const on = {}; L.forEach(c => { let k = c[0]; do { (on[k] = on[k] || new Set()).add(c[4]); k = add(k, 1); } while (c[1] && k && k <= c[1]); });
      let g = [...WD].map((x, i) => `<span${i ? '' : ' class="su"'}>${x}</span>`).join('') + '<i></i>'.repeat(wd(K(1)));
      for (let d = 1; d <= n; d++) { const k = K(d), c = `${wd(k) ? '' : 'su'}${k === today ? ' td' : ''}`; g += on[k] ? `<button data-day="${k}" class="${c}" aria-label="${mdw(k)} 일정 보기">${d}<p>${[...on[k]].slice(0, 4).map(x => `<s style="--k:var(--${x})"></s>`).join('')}</p></button>` : `<u class="${c}">${d}</u>`; }
      const days = [...new Set(L.map(c => c[0]).concat(kind ? [] : Object.keys(P.sundays).filter(k => k.slice(0, 2) === mm)))].sort();
      const list = days.map(k => {
        const e = L.filter(c => c[0] === k), last = e.reduce((a, c) => c[1] > a ? c[1] : a, k);
        return `<li id="d${k}" class="${wd(k) ? '' : 'su'}"><div class="d${last < today ? ' past' : ''}">${+k.slice(3)}<small>${WD[wd(k)]}</small></div><div class="${last < today ? 'past' : ''}">${P.sundays[k] ? `<p class="ln">${esc(P.sundays[k])}</p>` : ''}<dl class="${''}">${e.map(c => `<dt><i style="--k:var(--${c[4]})" title="${P.kinds[c[4]]}"></i></dt><dd>${esc(c[2])}${c[1] ? `<small>${+c[0].slice(3)}일(${WD[wd(c[0])]}) ~ ${c[1].slice(0, 2) === mm ? '' : +c[1].slice(0, 2) + '월 '}${+c[1].slice(3)}일(${WD[wd(c[1])]})</small>` : ''}${c[3] ? `<small>${esc(c[3])}</small>` : ''}</dd>`).join('')}</dl>${!kind && P.notes[k] ? `<p class="note" style="margin-top:7px">${esc(P.notes[k])}</p>` : ''}</div></li>`;
      }).join('');
      return `<h2>열두 달 일정</h2>${tabs('t12', MON, m, '달 고르기', nowM)}
        <div class="cal"><div class="mcb"><div class="mc">${g}</div></div><div><div class="kd" role="group" aria-label="일정 종류"><button data-kind="" aria-pressed="${!kind}">모두</button>${Object.entries(P.kinds).map(([k, x]) => `<button data-kind="${k}" aria-pressed="${kind === k}"><i style="--k:var(--${k})"></i>${esc(x)}</button>`).join('')}</div>
        <ol class="ev">${list || '<li><p class="note" style="grid-column:1/-1;margin:0">이 달에는 이 종류의 일정이 없습니다.</p></li>'}</ol>${m === 1 && !kind ? `<p class="note">${esc(P.calNote)}</p>` : ''}${monNav(m)}</div></div>`;
    },
    people(s) {
      const n = pick(s, 4, 1), nm = a => `<div class="names">${a.map(x => `<span>${esc(x)}</span>`).join('')}</div>`, rw = (k, a) => a.length ? `<dl class="sf"><dt>${esc(k)}</dt><dd>${nm(a)}</dd></dl>` : '';
      const sp = (k, v) => { const a = v.split(' '); return rw(k, a.filter(x => !x.endsWith('+'))) + rw('신임', a.filter(x => x.endsWith('+')).map(x => x.slice(0, -1))); };
      const B = [() => P.staff.map(([t, r]) => `<h3>${t}</h3>${r.map(([k, v]) => sp(k, v)).join('')}`).join(''),
        () => `<h3>공동의회 · 당회 · 제직회</h3>${org(P.boards, 'x3')}<h3>제직회 위원회</h3>${org(P.committees)}`, () => `<h3>찬양으로 섬기는 분들</h3>${org(P.music)}`, () => `<h3>자치기관 임원</h3>${org(P.bodies)}`];
      return `<h2>섬기는 사람들</h2>${tabs('t4', ['제직', '위원회', '찬양', '기관'], n, '나누어 보기')}<div class="pane">${B[n - 1]()}</div>`;
    },
    roster(s) {
      const m = pick(s, 12, nowM || 1), mm = String(m).padStart(2, '0'), R = P.pray.filter(p => p[0].slice(0, 2) === mm), next = P.pray.find(p => p[0] >= today), sv = P.serve[m - 1];
      const row = p => {
        const j = p[1][0] === '=', w = add(p[0], 3);
        return `<li id="p${p[0]}"${next && nowM && p === next ? ' class="on"' : ''}><div class="d">${+p[0].slice(3)}<small>${p[0] === today ? '오늘' : '주일'}</small></div><dl>${j ? `<div class="w2"><dt>1·2부 함께</dt><dd>${esc(p[1].slice(1))}</dd></div>` : `<div><dt>1부</dt><dd>${esc(p[1])}</dd></div><div><dt>2부</dt><dd>${esc(p[2])}</dd></div>`}<div><dt>수요 (${w.slice(0, 2) === mm ? '' : +w.slice(0, 2) + '/'}${+w.slice(3)}${w.slice(0, 2) === mm ? '일' : ''})</dt><dd>${esc(p[4])}</dd></div><div class="w3"><dt>오후</dt><dd>${esc(p[3])}</dd></div></dl></li>`;
      };
      return `<h2>기도와 봉사 순서</h2>${tabs('t12', MON, m, '달 고르기', nowM)}
        <div class="pane"><h3>${m}월 예배 기도</h3><ol class="pr">${R.map(row).join('')}</ol>${P.friday[m] ? `<p class="note">금요기도회: ${esc(P.friday[m])}</p>` : ''}
        <h3>${m}월 봉사</h3><dl class="sv">${[['안내', sv[0]], ['헌금', sv[1]], ['교회 청소', sv[2], 1], [`주방 ${sv[3]}`, sv[4]]].map(([k, v, f]) => `<div><dt>${k}</dt><dd>${f ? `<span>${esc(v)}</span>` : ppl(v)}</dd></div>`).join('')}</dl>${monNav(m)}</div>`;
    },
    school(s) {
      const n = pick(s, 3, 1), d = P.depts[n - 1], c = P.school;
      return `<h2>${esc(c.theme)}</h2><p class="lead">${esc(c.sub)}</p><p class="big" style="margin-top:26px">${esc(c.verse)}</p><p class="ref">${c.ref}</p>
        ${tabs('t3', P.depts.map(x => x.n), n, '부서 고르기')}<div class="pane"><h3>${esc(d.t)}</h3><p>${esc(d.g)}</p><div class="org" style="margin:20px 0 6px;grid-template-columns:minmax(0,1fr)"><section>${dl(c.head.concat(d.w))}</section></div>
        <h3>${esc(d.n)}의 열두 달</h3>${year(d.m)}</div><h3>우리가 함께 가는 방향</h3><ul class="creed">${c.ways.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;
    },
    union(s) {
      const n = pick(s, 7, 1), d = P.unions[n - 1];
      return `<h2>신도회</h2>${tabs('t7', ['남신도회', '연합회', '1여신도회', '2여신도회', '3여신도회', '4여신도회', '5여신도회'], n, '신도회 고르기')}<div class="pane"><h3>${esc(d.n)}</h3><div class="org" style="grid-template-columns:minmax(0,1fr);margin-bottom:26px"><section>${dl(d.w)}</section></div>${year(d.m)}</div>`;
    },
    groups(s) {
      const n = pick(s, 2, 1);
      const A = () => P.mokjang.map(([g, k, m]) => `<h3>${esc(g)}${k ? ` · ${esc(k)}` : ''}</h3><div class="cells">${m.map(([t, l, h]) => `<section><h4>${esc(t)}${l ? `<small>목자 ${esc(l)}</small>` : ''}</h4><ul>${h.map(x => `<li>${esc(x)}</li>`).join('')}</ul></section>`).join('')}</div>`).join('');
      const B = () => P.groups.map(([t, x]) => `<h3>${esc(t)}</h3>${items(x.map(y => ['', y]))}`).join('');
      return `<h2>소그룹과 목장</h2><div class="tabs" role="tablist" aria-label="나누어 보기" style="grid-template-columns:1fr 1fr"><button role="tab" data-sub="1" aria-selected="${n === 1}">목장 현황</button><button role="tab" data-sub="2" aria-selected="${n === 2}">소그룹 운영</button></div><div class="pane">${n === 1 ? A() : B()}</div>`;
    }
  };

  /* ================= 화면 오가기 ================= */
  let cur = '', sub = '', busy = false, ctl = null, view = 'home';
  const at = () => { const [a, b] = decodeURIComponent(location.hash.slice(1)).split('/'); return V[a] ? [a, b || ''] : ['', '']; };
  function draw(id, s) {
    cur = id; sub = s; const i = P.chapters.findIndex(c => c.id === id), a = P.chapters[i - 1], b = P.chapters[i + 1], ln = (c, t) => c ? `<a href="#${c.id}" data-go><small>${t}</small>${esc(c.t)}</a>` : `<a href="#" data-act="home"><small>${t[0] === '이' ? '처음 봉투입니다' : '마지막 봉투입니다'}</small>봉투 목록으로</a>`;
    sheet.innerHTML = V[id](s); $('#bt').textContent = P.chapters[i].t; $('#pn').innerHTML = ln(a, '이전 봉투') + ln(b, '다음 봉투');
  }
  function show(v) {
    view = v; document.body.dataset.v = v; home.inert = v !== 'home'; read.inert = v !== 'read';
    document.title = (v === 'read' ? P.chapters.find(c => c.id === cur).t + ' | ' : '') + '2027년 목회계획서'; bar();
  }
  function bar() { const c = !cover.hidden && !root.classList.contains('nocover') ? getComputedStyle(cover).getPropertyValue('--cp').trim() : getComputedStyle(root).getPropertyValue(view === 'read' ? '--paper' : '--desk').trim(); $('meta[name=theme-color]').content = c; }
  function route() {
    const [id, s] = at(); if (busy) return;
    if (!id) { show('home'); return; }
    if (id !== cur || s !== sub) { draw(id, s); read.scrollTop = 0; }
    show('read');
  }
  const canScene = () => st.get('plan_scene') !== 'off' && window.Scene && !Scene.reduce.matches;
  const seen = () => { try { return JSON.parse(sessionStorage.getItem('plan_seen') || '[]'); } catch (e) { return []; } };
  let ok = null;
  async function openEnv(card) {
    if (busy) return; const i = +card.dataset.i, id = P.chapters[i].id; if (ex) { cancelAnimationFrame(an); an = 0; ex = wh = 0; lean(); }
    if (canScene() && ok === null) ok = Scene.can();
    draw(id, ''); read.scrollTop = 0; history.pushState(null, '', '#' + id);
    if (!canScene() || !ok) { show('read'); sheet.focus({ preventScroll: true }); return; }
    busy = true; let wave;
    try {
      const nx = card.nextElementSibling, hid = nx ? Math.max(0, card.offsetTop + card.offsetHeight - nx.offsetTop) : 0, pull = nx && nx.offsetLeft === card.offsetLeft && hid > 4; /* 올라와 있던 만큼은 빼고 제자리를 기준으로 잼 */
      card.classList.add('sel'); home.classList.add('pull');
      const f = [Scene.warm(front(i)), Promise.race([document.fonts ? document.fonts.ready : 0, wait(700)])];
      if (pull) card.style.transform = `translateY(${-hid}px)`; await Promise.all([Promise.race([Promise.all(f), wait(2500)]), wait(pull ? 270 : 0)]);
      const old = seen(), again = old.includes(id);
      const p = Scene.open(gl, card, sheet, { front: front(i), color: COL(i), ...look(i), paper: getComputedStyle(root).getPropertyValue('--paper').trim(), fast: again, set ctl(v) { ctl = v; }, get ctl() { return ctl; }, tick() { if (!wave) { wave = 1; gl.className = 'on'; card.classList.add('gone'); home.classList.add('away'); } } });
      await p; try { sessionStorage.setItem('plan_seen', JSON.stringify([...new Set(old.concat(id))])); } catch (e) { }
    } catch (e) { /* 장면을 못 그리는 기기는 바로 펼침 */ ok = false; }
    busy = false; ctl = null; const h = at();
    if (h[0]) { if (h[0] !== cur || h[1] !== sub) draw(h[0], h[1]); show('read'); sheet.focus({ preventScroll: true }); } else show('home');
    gl.className = 'on off'; setTimeout(() => { if (!busy) { gl.className = ''; Scene.clear(); } }, 300);
    home.classList.remove('pull', 'away'); card.classList.remove('sel', 'gone'); card.style.transform = ''; rack();
  }
  /* ---- 세로 화면: 봉투가 위쪽에 부딪혀 일어서고, 뒤따르는 봉투가 거기에 기대어 섬 ----
   * S 부딪히는 순간의 스크롤 값, D 다 일어설 때까지 미는 거리, hit 부딪히는 자리, to 다 섰을 때 윗변의 자리 */
  let rk = null, lt = 0, ex = 0; /* ex: 맨 아래에서 더 당긴 만큼 */
  const floor = $('#floor'), foot = $('.foot'), low = () => home.scrollHeight - home.clientHeight;
  function rack() {
    const E = [...stack.children], g = getComputedStyle(E[0]), H = parseFloat(g.height), s = H + parseFloat(g.marginBottom), VH = home.clientHeight, wr = stack.parentNode, n = E.length;
    const T0 = parseFloat(getComputedStyle(wr).paddingTop) - 2, t = 5.5, F = Math.min(46, s * .44), Y = wr.offsetTop + stack.offsetTop, rest = VH - (wr.offsetHeight - stack.offsetTop - stack.offsetHeight) - H;
    const on = innerWidth < 900 && !(window.Scene && Scene.reduce.matches) && rest > T0 + n * t + F && s < H;
    stack.classList.toggle('rack', on); home.classList.toggle('rk', on); E.forEach(e => { if (!e.classList.contains('sel')) e.style.transform = ''; e.style.top = ''; e.classList.remove('st', 'mv'); e.style.removeProperty('--a'); e.style.removeProperty('--b'); });
    if (!on) { rk = null; ex = 0; floor.className = ''; foot.style.translate = ''; return; }
    const k = Math.min(1.07, 1 + 26 / E[0].offsetWidth), hit = E.map((e, i) => i ? T0 + (i - 1) * t + F : T0), S = hit.map((h, i) => Y + i * s - h), D = hit.map((h, i) => s - (i ? t : F));
    /* all: 남은 봉투가 다 서는 데 필요한 거리, arm: 그때까지 손가락이 가는 거리 */
    const max = low(), all = Math.max(0, S[n - 1] + D[n - 1] - max), arm = Math.max(200, Math.min(VH * .54, 460));
    rk = { E, H, F, Y, s, hit, S, D, max, all, arm, to: E.map((e, i) => T0 + i * t), q: 1 - 1 / k, P: H / (1 - 1 / k), c: Math.min(VH * .5, 460), u: [], x: [] };
    floor.style.top = stack.offsetTop + (n - 1) * s + 'px'; floor.style.height = H + 'px';
    E.forEach((e, i) => { e.style.top = hit[i] + 'px'; }); lean();
  }
  function lean() {
    lt = 0; if (!rk || busy) return; const { E, H, F, Y, s, hit, to, S, D, q, P, c, max } = rk, y0 = home.scrollTop, y = y0 + ex, U = E.map((e, i) => Math.round(Math.max(0, Math.min(1, (y - S[i]) / D[i])) * 1000) / 1000),
      f0 = U.findIndex(u => u < 1), sq = ex > 0 && f0 >= 0 ? 15 * Math.min(1, ex / 50) * Math.sin(Math.PI * U[f0]) ** 2 : 0; /* 눌려 좁아진 정도 */
    E.forEach((e, i) => {
      const u = U[i], b = i ? U[i - 1] * (1 - u) : 0, x = ex ? Math.max(hit[i], Y + i * s - y - (i > f0 && f0 >= 0 ? sq * (i - f0) / (E.length - f0) : 0)) - Math.max(hit[i], Y + i * s - y0) : 0; if (rk.u[i] === u && rk.x[i] === x && (!i || rk.u[i - 1] === U[i - 1])) return;
      e.style.setProperty('--b', b.toFixed(3)); if (rk.u[i] === u && rk.x[i] === x) return; rk.x[i] = x;
      e.style.setProperty('--a', u); e.classList.toggle('st', u > .5); e.classList.toggle('mv', u > 0 && u < 1 || !!x);
      if (!u) { e.style.transform = x ? `translateY(${x.toFixed(2)}px)` : ''; return; }
      /* 아랫변이 고르게 밀려 올라오는 사다리처럼 섬. 윗변은 보는 사람 쪽으로 올라와 조금 넓어짐 */
      const end = Math.max(.03, (F + 3 - (c - to[i]) * q) / H), cos = 1 - u * (1 - end), sin = Math.sqrt(1 - cos * cos), a = hit[i] + (to[i] - hit[i]) * u, base = c + (a - c) * (1 - H * sin / P) + H * cos, d = c - base;
      e.style.transform = `translateY(${(base - hit[i] - H + d + x).toFixed(2)}px) perspective(${P.toFixed(1)}px) translateY(${(-d).toFixed(2)}px) rotateX(${(-Math.acos(cos) * 57.29578).toFixed(3)}deg)`;
    });
    rk.u = U; floor.className = ex > .5 ? 'on' : ''; if (ex > .5) floor.style.setProperty('--g', Math.min(1, ex / 200).toFixed(3)); const f = ex ? y0 - Math.min(y, max) : 0; floor.style.translate = foot.style.translate = f ? `0 ${f.toFixed(2)}px` : '';
  }

  /* ---- 맨 아래에서 더 당기기: 당기고 있는 동안 남은 봉투가 서고, 놓으면 제자리로 도로 누움 ---- */
  let ps = 0, gl2 = 0, py = null, touch = false, pulled = 0, wh = 0, wt = 0, an = 0, hist = [];
  const end = () => rk && home.scrollTop >= rk.max - 1.5, GRIP = .72, step = x => { const w = 6.28319, g = rk.D[1], p = (rk.max - rk.S[1]) / g; return x - GRIP * g / w * (Math.sin(w * (x / g + p)) - Math.sin(w * p)); },
    /* 손가락 d만큼 당기면 봉투가 실제로 올라가는 거리: 처음엔 반쯤만 따라오고, 봉투마다 한 번 버티다가 넘어감 */
    far = d => { const t = Math.max(0, Math.min(1, d / rk.arm)); return step(rk.all * (.5 * t + .5 * t * t)) * rk.all / step(rk.all); };
  function run(f) { cancelAnimationFrame(an); let t0 = 0; const go = t => { if (!rk || busy) { ex = 0; an = 0; return; } t0 = t0 || t - 16; const v = f((t - t0) / 1000); ex = v === null ? 0 : v; an = v === null ? 0 : requestAnimationFrame(go); lean(); }; an = requestAnimationFrame(go); }
  function tow() { let t0 = 0; const go = t => { if (!rk || busy || !touch) { an = 0; return; } const dt = Math.min(.05, t0 ? (t - t0) / 1000 : .016); t0 = t; ps += (gl2 - ps) * (1 - Math.exp(-15 * dt)); ex = rk.max + ps - home.scrollTop || .01; lean(); an = requestAnimationFrame(go); }; an = requestAnimationFrame(go); }
  /* 놓기: 스크롤 자리를 맨 아래로 맞춰 놓고(보이는 것은 그대로) 부드럽게 0으로 */
  function drop2() {
    cancelAnimationFrame(an); an = 0; wh = 0; py = null; if (!rk || !ex) return; const y = home.scrollTop + ex; home.scrollTop = Math.min(rk.max, y); ex = y - home.scrollTop; const a = ex; if (Math.abs(a) < 1) { ex = 0; lean(); return; }
    /* 많이 당겼을수록 천천히 내려앉아, 손을 뗀 뒤에도 바닥의 글을 읽을 틈이 있음 */
    const T = .34 + 1.16 * Math.min(1, Math.abs(a) / 420) ** 1.25; run(t => { const x = t / T; return x >= 1 ? null : a * (1 - x * x * x * (x * (6 * x - 15) + 10)); });
  }
  home.addEventListener('touchstart', e => { if (e.touches.length > 1) { if (touch) drop2(); touch = false; return; } touch = true; pulled = 0; py = null; hist = []; if (an && rk) { cancelAnimationFrame(an); an = 0; /* 되돌아가는 중에 다시 잡음 */ let d = 0; while (d < rk.arm && far(d) < ex) d += 2; py = e.touches[0].clientY + d; ps = gl2 = ex; tow(); } }, { passive: true });
  home.addEventListener('touchmove', e => {
    if (!touch || !rk || busy) return; const y = e.touches[0].clientY; if (py === null) { if (end()) py = y; return; }
    const d = py - y; if (d > 0) { gl2 = far(d); if (!ex) { ps = 0; ex = .01; } if (d > 6) { pulled = 1; drop(0); } if (!an) { ps = Math.max(0, home.scrollTop + ex - rk.max); tow(); } } else if (!ex) py = end() ? y : null;
    else if (home.scrollTop >= rk.max - 1.5) { cancelAnimationFrame(an); an = 0; ex = ps = 0; py = y; lean(); }
    else { cancelAnimationFrame(an); an = 0; }
  }, { passive: true });
  const hold = e => { if (ex > 0 && e.cancelable) e.preventDefault(); };
  const off = () => { if (!touch) return; touch = false; if (pulled) setTimeout(() => { pulled = 0; }, 350); drop2(); };
  home.addEventListener('touchend', off, { passive: true }); home.addEventListener('touchcancel', off, { passive: true });
  home.addEventListener('wheel', e => {
    if (!rk || busy || e.ctrlKey) return; if (e.deltaY <= 0) { if (wh) { clearTimeout(wt); drop2(); } return; } if (!end()) return;
    if (!wh) run(() => { const g = far(wh); return ex + (g - ex) * .2; }); wh = Math.min(rk.arm, wh + e.deltaY * (e.deltaMode ? 20 : 1) * .6); clearTimeout(wt); wt = setTimeout(drop2, 420);
  }, { passive: true });
  /* 튕겨 내려와 바닥에 닿으면 그 힘만큼만 살짝 들썩임 */
  function thump() {
    const t = performance.now(), y = home.scrollTop, h = hist; h.push([t, y]); if (h.length > 4) h.shift(); if (touch || ex || wh || h.length < 3 || !end() || h[h.length - 2][1] >= rk.max - 1.5) return;
    const a = h[h.length - 3], b = h[h.length - 2], v = (b[1] - a[1]) / Math.max(1, b[0] - a[0]); if (t - a[0] > 90 || v < .5) return; const p = Math.min(2.2, v) * 1000;
    run(t => { const x = p * t * Math.exp(-9.5 * t); return t > .15 && x < .4 ? null : x; });
  }
  let armed = false; const arm = () => { const v = !!end(); if (v !== armed) { armed = v; home[v ? 'addEventListener' : 'removeEventListener']('touchmove', hold, { passive: false }); } };
  const lay = i => home.scrollTo({ top: Math.max(0, rk.S[i] - 12), behavior: 'smooth' });
  home.addEventListener('scroll', () => { if (!rk) return; if (!lt) lt = requestAnimationFrame(lean); arm(); thump(); }, { passive: true });
  stack.addEventListener('focusin', e => { const i = rk ? rk.E.indexOf(e.target) : -1; if (i >= 0 && rk.u[i] > 0 && e.target.matches(':focus-visible')) lay(i); });
  /* 휴대폰: 손가락을 대고 있는 동안 봉투가 올라옴. 화면을 밀어 넘길 때는 도로 내려감 */
  let upE = null, upT = 0;
  const drop = d => { clearTimeout(upT); const e = upE; upE = null; if (e) setTimeout(() => e.classList.remove('up'), d); };
  document.addEventListener('pointerdown', e => {
    const c = e.pointerType !== 'mouse' && !busy && e.target.closest ? e.target.closest('.env') : null; if (!c) return;
    drop(0); upE = c; upT = setTimeout(() => c.classList.add('up'), 60);
  }, { passive: true });
  document.addEventListener('pointerup', () => drop(200), { passive: true });
  document.addEventListener('pointercancel', () => drop(0), { passive: true });
  gl.addEventListener('click', () => ctl && ctl.skip());

  /* 갈피(달·부서)를 바꿀 때는 뒤로 가기가 늘 봉투 목록이 되도록 주소만 바꿈 */
  function turn(s, keep) {
    const y = sheet.querySelector('.tabs'), off = keep ? 0 : y.getBoundingClientRect().top; history.replaceState(null, '', '#' + cur + '/' + s); draw(cur, String(s));
    const t = sheet.querySelector('.tabs'); if (!keep) read.scrollTop += t.getBoundingClientRect().top - Math.max(off, 64);
  }
  const jump = el => { const d = el.closest('details'); if (d) d.open = true; el.scrollIntoView({ block: 'center' }); el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); };

  document.addEventListener('click', e => {
    const t = e.target.closest('a,button'); if (!t) return;
    if (t.classList.contains('env')) { if (e.metaKey || e.ctrlKey || e.button) return; e.preventDefault(); if (pulled && e.detail) return; if (e.detail && t.classList.contains('st')) { lay(+t.dataset.i); return; } /* 서 있는 봉투는 먼저 도로 눕힘 */ openEnv(t); return; }
    if (t.closest('#slip')) { e.preventDefault(); const h = t.getAttribute('href').slice(1); history.pushState(null, '', '#' + h); route(); return; }
    if ('go' in t.dataset) { e.preventDefault(); history.replaceState(null, '', t.getAttribute('href')); route(); sheet.focus({ preventScroll: true }); return; }
    if (t.dataset.sub) { const role = t.getAttribute('role') === 'tab'; turn(+t.dataset.sub); const b = sheet.querySelector(`[role=tab][data-sub="${t.dataset.sub}"]`); if (b) b.focus({ preventScroll: true }); if (!role) read.scrollTop += b.getBoundingClientRect().top - 80; return; }
    if ('kind' in t.dataset) { kind = kind === t.dataset.kind ? '' : t.dataset.kind; const y = read.scrollTop; draw(cur, sub); read.scrollTop = y; return; }
    if (t.dataset.day) { const m = CAL.filter(c => c[0] <= t.dataset.day && (c[1] || c[0]) >= t.dataset.day && (!kind || c[4] === kind)), el = document.getElementById('d' + t.dataset.day) || (m[0] && document.getElementById('d' + m[0][0])); if (el) jump(el); return; }
    const act = t.dataset.act;
    if (act === 'home') { e.preventDefault(); back(); } else if (act === 'find') { pop(find); $('#q').focus(); $('#q').select(); } else if (act === 'set') { mark(); pop(setD); }
    else if (act === 'cover') { root.classList.remove('nocover'); cover.classList.remove('open'); cover.hidden = false; startCover(); bar(); }
    else if (act === 'all') { const o = t.textContent === '모두 펼치기'; sheet.querySelectorAll('details').forEach(d => { d.open = o; }); t.textContent = o ? '모두 접기' : '모두 펼치기'; }
    const g = t.closest('[data-set]'); if (g) choose(g.dataset.set, t.dataset.x);
  });
  function back() { history.pushState(null, '', location.pathname + location.search); show('home'); const c = stack.querySelector(`[href="#${cur}"]`); if (c) c.focus({ preventScroll: true }); }
  addEventListener('popstate', () => { if (busy && ctl) ctl.skip(); route(); }); addEventListener('hashchange', route);
  addEventListener('keydown', e => {
    if (find.open || setD.open) return; if (busy && (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); if (ctl) ctl.skip(); return; }
    if (view !== 'read') return; if (e.key === 'Escape') back();
    const tb = document.activeElement; if (tb && tb.getAttribute('role') === 'tab' && /^Arrow(Left|Right)$/.test(e.key)) { const x = e.key === 'ArrowRight' ? tb.nextElementSibling : tb.previousElementSibling; if (x) { e.preventDefault(); x.click(); } }
  });

  /* ---- 창(찾기·설정) ---- */
  function pop(d) { if (d.showModal) d.showModal(); else d.setAttribute('open', ''); }
  const shut = d => d.close ? d.close() : d.removeAttribute('open');
  for (const d of [find, setD]) d.addEventListener('click', e => { if (e.target === d) shut(d); });
  const cfg = { size: ['jjc_size', 'data-size'], theme: ['jjc_theme', 'data-theme'], scene: ['plan_scene', ''], color: ['plan_color', 'data-color'] };
  function mark() { document.querySelectorAll('[data-set]').forEach(g => { const v = st.get(cfg[g.dataset.set][0]); g.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.x === (v === 'auto' ? '' : v))); }); }
  function dye() { stack.querySelectorAll('.env').forEach((e, i) => { e.style.backgroundColor = COL(i); e.style.backgroundImage = `url(${front(i)})`; }); }
  function choose(k, v) { const [key, at] = cfg[k]; st.set(key, v); if (at) v ? root.setAttribute(at, v) : root.removeAttribute(at); if (k === 'color') dye(); mark(); bar(); if (cv) cv.redo(); }

  /* 찾기: 책자 전체를 [장, 갈피, 자리, 글]로 */
  let IDX;
  function index() {
    const I = [], put = (c, s, h, x) => I.push({ c, s, h, x }), v = P.vision;
    put('vision', '', '2027년 목표', v.goal + ' ' + v.en); put('vision', '', v.ref, v.verse); put('vision', '', '교회 사명', v.mission); put('vision', '', '교단 주제', v.synod); v.values.forEach(x => put('vision', '', '핵심 가치', x[0] + ' ' + x[1])); v.open.concat(v.creed.map(x => x[1]), v.close).forEach(x => put('vision', '', '공동체 고백', x));
    P.greeting.slice(1).forEach(x => put('greeting', '', '', x));
    put('tasks', '', '', P.tasksIntro); P.callings.forEach(x => put('tasks', '', x[0], x[1]));
    P.tasks.forEach((t, i) => { const s = i + 1; put('tasks', s, t.n, t.t); put('tasks', s, t.n, t.p); put('tasks', s, t.n + ' · 한 줄 전략', t.s); t.g.forEach(x => put('tasks', s, t.n + ' · 목표', x)); t.i.forEach(x => put('tasks', s, x[0], x[1])); t.q.forEach((x, q) => put('tasks', s, `${t.n} · ${q * 3 + 1}~${q * 3 + 3}월`, x)); });
    P.roles.forEach(x => put('team', '', x[0], x[1])); P.apps.forEach(x => put('team', '', x[1], x[2])); P.rules.forEach(x => put('team', '', x[0], x[1]));
    P.ministry.forEach((m, i) => { if (m.p) put('ministry', i + 1, m.t, m.p); m.i.forEach(x => put('ministry', i + 1, x[0] || m.t, x[1])); });
    P.sunday.concat(P.weekday).forEach(x => put('week', '', x[0], x[1] + (x[2] ? ' · ' + x[2] : ''))); P.days.forEach(x => put('week', '', x[0] + '요일', [x[1], x[2]].filter(Boolean).join(', ')));
    CAL.forEach(c => put('calendar', +c[0].slice(0, 2), mdw(c[0]) + (c[1] ? ` ~ ${mdw(c[1])}` : ''), c[2] + (c[3] ? ' · ' + c[3] : ''))); for (const k in P.sundays) put('calendar', +k.slice(0, 2), mdw(k), P.sundays[k]); for (const k in P.notes) put('calendar', +k.slice(0, 2), mdw(k), P.notes[k]);
    P.staff.forEach(([t, r]) => r.forEach(([k, x]) => put('people', 1, t + (k ? ' · ' + k : ''), x.replace(/\+/g, '')))); P.boards.concat(P.committees).forEach(([t, r]) => r.forEach(([k, x]) => put('people', 2, t + ' · ' + k, x.replace(/\|/g, ' ')))); P.music.forEach(([t, r]) => r.forEach(([k, x]) => put('people', 3, t + ' · ' + k, x))); P.bodies.forEach(([t, r]) => r.forEach(([k, x]) => put('people', 4, t + ' · ' + k, x)));
    P.pray.forEach(p => { const m = +p[0].slice(0, 2), d = mdw(p[0]), j = p[1][0] === '='; put('roster', m, d + (j ? ' 1·2부' : ' 1부 기도'), p[1].replace('=', '')); if (!j) put('roster', m, d + ' 2부 기도', p[2]); put('roster', m, d + ' 주일 오후', p[3]); put('roster', m, mdw(add(p[0], 3)) + ' 수요 기도', p[4]); });
    for (const m in P.friday) put('roster', +m, m + '월 금요기도회', P.friday[m]);
    P.serve.forEach((s, i) => { put('roster', i + 1, i + 1 + '월 안내', s[0]); put('roster', i + 1, i + 1 + '월 헌금', s[1]); put('roster', i + 1, i + 1 + '월 교회 청소', s[2]); put('roster', i + 1, `${i + 1}월 주방 ${s[3]}`, s[4]); });
    put('school', '', '교육 주제', P.school.theme + '. ' + P.school.sub); put('school', '', P.school.ref, P.school.verse);
    P.depts.forEach((d, i) => { put('school', i + 1, d.n, d.t + '. ' + d.g); d.w.forEach(x => put('school', i + 1, d.n + ' · ' + x[0], x[1])); d.m.forEach((x, m) => put('school', i + 1, `${d.n} · ${m + 1}월`, x)); });
    P.unions.forEach((d, i) => { d.w.forEach(x => put('union', i + 1, d.n + ' · ' + x[0], x[1])); d.m.forEach((x, m) => put('union', i + 1, `${d.n} · ${m + 1}월`, x)); });
    P.mokjang.forEach(([g, k, m]) => { if (k) put('groups', 1, g + ' 교구장', k); m.forEach(([t, l, h]) => { if (l) put('groups', 1, t + ' 목자', l); h.forEach(x => put('groups', 1, t, x)); }); }); P.groups.forEach(([t, x]) => x.forEach(y => put('groups', 2, t, y)));
    I.forEach(x => { x.f = (x.h + ' ' + x.x).replace(/\s/g, '').toLowerCase(); }); return I;
  }
  const flat = s => s.replace(/[\s\u2060]/g, '').toLowerCase();
  function hl(x, q) { /* 띄어쓰기가 달라도 찾은 자리를 칠함 */
    const map = []; let f = ''; for (let i = 0; i < x.length; i++) if (!/\s/.test(x[i])) { f += x[i].toLowerCase(); map.push(i); }
    const p = f.indexOf(q); if (p < 0) return esc(x.length > 90 ? x.slice(0, 88) + '…' : x); const a = map[p], b = map[p + q.length - 1] + 1, s = a > 46 ? a - 34 : 0, e = Math.min(x.length, b + 56);
    return (s ? '…' : '') + esc(x.slice(s, a)) + '<mark>' + esc(x.slice(a, b)) + '</mark>' + esc(x.slice(b, e)) + (e < x.length ? '…' : '');
  }
  let hits = [];
  function look4() {
    IDX = IDX || index(); const q = flat($('#q').value), out = $('#res');
    if (!q) { out.innerHTML = '<p class="hint">성함을 넣으면 기도 순서와 봉사, 맡은 일이 한 번에 나옵니다. 행사 이름이나 낱말로도 찾을 수 있습니다.</p>'; return; }
    hits = IDX.filter(x => x.f.includes(q)); if (!hits.length) { out.innerHTML = '<p class="hint">찾는 말이 없습니다. 더 짧게 넣어 보세요.</p>'; return; }
    const first = ['roster', 'people', 'groups', 'calendar'], nm = /^[가-힣]{2,4}$/.test(q) && hits.some(x => x.c === 'people' && x.x.split(' ').includes(q)), ord = nm ? first.concat(P.chapters.map(c => c.id).filter(i => !first.includes(i))) : P.chapters.map(c => c.id);
    out.innerHTML = ord.map(id => { const g = hits.filter(x => x.c === id); return g.length ? `<h4>${esc(P.chapters.find(c => c.id === id).t)}</h4>` + g.slice(0, 40).map(x => `<button data-h="${hits.indexOf(x)}">${x.h ? `<small>${hl(x.h, q)}</small>` : ''}${hl(x.x, q)}</button>`).join('') : ''; }).join(''); out.scrollTop = 0;
  }
  $('#q').addEventListener('input', look4); $('#q').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); } });
  $('#res').addEventListener('click', e => {
    const b = e.target.closest('[data-h]'); if (!b) return; const x = hits[+b.dataset.h]; shut(find); kind = '';
    const h = '#' + x.c + (x.s ? '/' + x.s : ''); if (view === 'read') history.replaceState(null, '', h); else history.pushState(null, '', h); cur = ''; route();
    const dm = x.h.match(/^(\d+)월 (\d+)일/), key = dm && String(dm[1]).padStart(2, '0') + '-' + String(dm[2]).padStart(2, '0'); let el;
    if (x.c === 'calendar') el = document.getElementById('d' + key); else if (x.c === 'roster' && key) el = document.getElementById('p' + (wd(key) ? add(key, -3) : key));
    if (!el) {
      const has = (n, w) => flat(n.textContent).includes(w), last = (s, f) => [...sheet.querySelectorAll(s)].filter(f).pop(), want = flat(x.x).slice(0, 40), q = flat($('#q').value), hd = flat(x.h.split(' · ').pop());
      el = last('li,.item,dd,p', n => has(n, want)) || last('section,li,.item', n => has(n, q) && has(n, hd)) || last('li,.item,dd,p,h2', n => has(n, q));
      const n = x.h && x.c !== 'groups' && el && el.closest('.item,section>dl,.sf,li'); if (n && n.matches('.item,li')) el = n;
    }
    if (el) jump(el);
  });
  look4();

  /* ---- 표지 ---- */
  let cv = null, opening = false;
  async function startCover() {
    opening = false; if (!window.Scene || !Scene.can()) return; ok = true;
    if (document.fonts) await Promise.race([Promise.all([document.fonts.load('600 40px Hahmlet', '목회계획서'), document.fonts.load('500 40px Hahmlet', '주의 영으로 새롭게 하소서'), document.fonts.load('italic 500 40px "Cormorant Garamond"', 'Less Noise, Deeper Grace')]).catch(() => 0), wait(2200)]);
    if (opening) return;
    try { cv = await Scene.cover($('#cgl'), cover); if (opening) { cv.end(); cv = null; return; } cover.classList.add('gl'); } catch (e) { cv = null; }
  }
  /* 누르면 0 자리의 로고가 뒤로 물러나 구멍이 되고, 그 안으로 들어가면 봉투가 놓여 있음 */
  function openCover() {
    if (opening) return; opening = true; try { sessionStorage.setItem('plan_cover', '1'); } catch (e) { }
    const deep = cv && !cv.slow && !Scene.reduce.matches; if (deep) { cv.open(); home.classList.add('come'); }
    cover.classList.add('open', deep ? 'deep' : 'lift'); home.inert = false;
    setTimeout(() => { if (cv) cv.end(); cv = null; cover.hidden = true; root.classList.add('nocover'); cover.classList.remove('open', 'deep', 'lift', 'gl'); home.classList.remove('come'); const o = $('#cgl'), n = o.cloneNode(); o.replaceWith(n); bar(); const f = stack.querySelector('.env'); if (document.activeElement === cover) f.focus({ preventScroll: true }); if (window.Scene && canScene()) Scene.warm(front(0)).catch(() => 0); }, Scene.reduce.matches ? 60 : deep ? 1200 : 620);
  }
  cover.addEventListener('click', openCover); cover.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openCover(); } });

  matchMedia('(prefers-color-scheme:dark)').addEventListener && matchMedia('(prefers-color-scheme:dark)').addEventListener('change', bar);
  if ('serviceWorker' in navigator && location.protocol === 'https:') addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => 0));
  rack(); if (window.ResizeObserver) { const o = new ResizeObserver(() => { if (!busy) rack(); }); o.observe(home); o.observe(stack.parentNode); } else addEventListener('resize', rack);
  route(); if (!root.classList.contains('nocover')) startCover(); else if (canScene()) setTimeout(() => Scene.warm(front(0)).catch(() => 0), 600);
})();
