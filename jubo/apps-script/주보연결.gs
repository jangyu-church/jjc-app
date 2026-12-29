/**
 * 주보연결 — 새 주보앱과 새 주보 제작앱이 이 서버와 직접 이야기하는 길 (7판)
 * ─────────────────────────────────────────
 * 기존 코드(Code.gs)는 고치지 않습니다. 「주보연결」 파일의 내용만 이것으로 모두 바꾸면 됩니다.
 *
 *   1. 「모바일 주보 데이터」 시트 → 확장 프로그램 → Apps Script
 *   2. 왼쪽 파일 목록에서 「주보연결」을 누르고, 있던 내용을 모두 지운 뒤 이 내용을 붙여 넣고 저장
 *   3. 배포 → 배포 관리 → 연필 → 버전: 새 버전 → 배포   (주소는 그대로)
 *
 * 교인용 주보: 누구나 보는 내용. 예물 명단은 교인용 비밀번호가 맞을 때만 나갑니다.
 * 제작앱    : 아래 EDIT_ 에 적힌 일만 할 수 있고, 매번 역할과 비밀번호를 이 서버가 확인합니다.
 * 목회일정  : 목회일정 앱을 읽어(읽기만 합니다) 주일 이름, 오후예배 추가 순서, 연합예배, 다음 주 위원의 특별 순서, 광고를 채웁니다.
 * 온세대예배: 매달 첫 주일(제작앱 설정 「매월 첫째 주일은 1부 없이 연합예배」), 더드림예배, 이름에 「온세대예배·세대통합예배」가 든 일정, 부활주일·성령강림주일·추수감사주일은 1·2부 연합예배로 채웁니다.
 *             설과 추석은 해마다 주일이 달라, 목회일정에 「설날 온세대예배」처럼 적어 둔 날을 따릅니다.
 * 광고 이어받기: 문구에 적힌 날짜가 아직 안 지난 광고는 어느 분류든 다음 주보에도 계속 싣습니다.
 *             공개하기 전까지는 목회일정에서 바뀐 것을 따라가고, 주보에서 직접 고친 칸은 그대로 둡니다.
 */

// 「목회일정 앱 (데이터)」 시트의 아이디. 비워 두면 목회일정 앱과의 연동만 쉽니다. (공개 저장소에는 적지 않음)
var PLAN_ID_ = '';

function doPost(e) {
  var out;
  try {
    var q = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    out = q.fn ? JSON.stringify({ ok: true, v: 2, ed: 7, data: juboEdit_(q) }) : juboView_(q);   // v 는 제작앱이 확인하는 번호라 그대로 둠
  } catch (err) {
    out = JSON.stringify({ ok: false, v: 2, error: String((err && err.message) || err).replace(/^Exception:\s*/, '') });
  }
  return ContentService.createTextOutput(out).setMimeType(ContentService.MimeType.JSON);
}

// ── 교인용 주보 ──
function juboView_(q) {
  var date = juboDate_(q.d), pw = String(q.pw || '').slice(0, 40), pv = String(q.pv || '').slice(0, 40);
  var open = !pw && !pv;                         // 누구나 보는 주보만 1분 동안 기억해 둠(주일 아침에 몰려도 가볍게)
  var cache = CacheService.getScriptCache(), key = 'jubolink:' + date;
  var body = open ? cache.get(key) : null;
  if (body) return body;
  var d = api_view(date, pw, pv);
  if (pw && !d.pwOk) Utilities.sleep(800);       // 비밀번호를 마구 넣어 보지 못하게
  var at = 0;
  if (d.week) at = Number((kvGet_('wk:' + d.week.date, {}) || {})._at) || 0;
  body = JSON.stringify({ ok: true, at: at, data: d });
  if (open && body.length < 30000) cache.put(key, body, 60);
  return body;
}

// ── 주보 제작앱: 여기 적힌 일만 됩니다 ──
var EDIT_ = {
  load: function (q, a) { return juboPlanShow_(juboLocked_(function () { return api_loadWeek(juboDate_(q.d), a); }), a); },
  week: function (q, a) { return api_getWeek(juboDate_(q.d), a); },
  save: function (q, a) {                         // api_saveWeek 은 스스로 차례를 지킴
    var d = juboDate_(q.d);
    if (!d || !q.patch || typeof q.patch !== 'object') throw new Error('저장할 내용이 올바르지 않습니다.');
    return juboSave_(d, q.patch, a);
  },
  rot: function (q, a) { return api_getRot(juboYear_(q.y), a); },
  saveRot: function (q, a) { return juboLocked_(function () { return api_saveRot(juboYear_(q.y), q.data, a); }); },
  vol: function (q, a) { return api_getVol(juboYear_(q.y), a); },
  saveVol: function (q, a) { return juboLocked_(function () { return api_saveVol(juboYear_(q.y), q.data, a); }); },
  saveCfg: function (q, a) { return juboLocked_(function () { return api_saveCfg(q.data || {}, a); }); },
  importSmart: function (q, a) { return api_importSmartAll(a); }
};

function juboEdit_(q) {
  if (q.fn === 'ping') { juboPlan_(); return 1; }  // 비밀번호를 넣는 동안 서버를 깨우고 목회일정을 미리 읽어 둠(내용은 내보내지 않음)
  if (!Object.prototype.hasOwnProperty.call(EDIT_, q.fn)) throw new Error('모르는 요청입니다.');
  try { juboRules_(); } catch (e) { }
  var a = { role: String(q.role || '').slice(0, 20), pw: String(q.pw || '').slice(0, 40) };
  var cache = CacheService.getScriptCache(), key = 'jubofail:' + a.role, miss = Number(cache.get(key)) || 0;
  if (miss >= 20) throw new Error('비밀번호가 여러 번 틀려 잠시 막았습니다. 10분 뒤에 다시 해 주세요.');
  var r;
  try {
    r = EDIT_[q.fn](q, a);
  } catch (err) {
    if (/비밀번호가 맞지 않습니다/.test(String(err && err.message))) { cache.put(key, String(miss + 1), 600); Utilities.sleep(1000); }
    throw err;
  }
  if (/^save/.test(q.fn)) cache.removeAll(['jubolink:', 'jubolink:' + juboDate_(q.d)]);   // 고친 내용이 교인 화면에 바로 보이게
  return r;
}

// ── 광고를 언제까지 실을지 ──
// 본체(Code.gs)는 「동정」·「새가족」 광고를 날짜와 상관없이 그 주에만 싣습니다. 본체를 고치지 않고 여기서 규칙을 바꿈:
// 문구에 적힌 날짜가 아직 안 지났으면 어느 분류든 그날까지 싣고, 날짜가 없는 동정은 전처럼 그 주에만
var juboMap_ = null;                              // 이번 요청에서 이미 읽은 주보 시트(다시 읽지 않으려고)
function juboRules_() {
  if (guessUntil_.jubo) return;
  var guess = guessUntil_, fresh = newWeek_, all = kvAll_;
  guessUntil_ = function (t, date, cat) {
    var u = guess(t, date, cat);
    if (!u) return u;
    var rel = /오늘|다음\s*주|이번\s*주|금주/.test(t), v = juboLastDay_(rel ? String(t).split('\n')[0] : t, date);   // 「오늘 …」 광고는 첫 줄에 뒷날짜가 있을 때만 이어 감
    return u === date ? (v > date ? v : date) : v || u;
  };
  guessUntil_.jubo = 1;
  newWeek_ = function (date, cfg, map) {          // 지난 주보 광고의 짐작한 마감일을 새 규칙으로 다시 셈한 뒤 이어받음(지난 주보 자체는 그대로)
    var m = {}, k, i;
    for (k in map) m[k] = map[k];
    for (i = 1; i <= 8; i++) if (m[k = 'wk:' + addDays_(date, -7 * i)]) {
      var p = parse_(m[k].raw, null);
      if (p) { (p.ads || []).forEach(function (a) { a.u = juboUntil_(a, p.date); }); m[k] = { row: m[k].row, raw: JSON.stringify(p) }; }
      break;
    }
    return fresh(date, cfg, m);
  };
  kvAll_ = function (sh) { var m = all(sh); if (m.cfg) juboMap_ = m; return m; };
}
function juboUntil_(a, date) { return a.uSet ? a.u || '' : guessUntil_(a.t, date, a.c); }
// 문구에 적힌 날짜 가운데 가장 늦은 날. 해가 바뀌는 때는 그 주보에서 가까운 쪽으로 봄
function juboLastDay_(t, date) {
  var re = /(\d{1,2})\s*[\/.]\s*(\d{1,2})\s*\([월화수목금토일주]|(?:(\d{1,2})\s*월\s*)?(\d{1,2})\s*일/g, y = +date.slice(0, 4), wm = +date.slice(5, 7), mo = 0, best = '', m;
  while ((m = re.exec(String(t || '')))) {
    var c = +(m[1] || m[3] || 0), d = +(m[2] || m[4]);
    if (c) mo = c;
    if (!mo || mo > 12 || d < 1 || d > 31) continue;
    var s = ymd_(mo < wm - 6 ? y + 1 : mo > wm + 6 ? y - 1 : y, mo, d);
    if (s > best) best = s;
  }
  return best;
}
function juboPrev_(d) {                           // 바로 앞 주보
  var m = juboMap_ || kvAll_(sheet_());
  for (var i = 1; i <= 8; i++) { var k = 'wk:' + addDays_(d, -7 * i); if (m[k]) return parse_(m[k].raw, null); }
  return null;
}
function juboSum_(t) { var h = 7; t = String(t); for (var i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }
// 다음 주보를 미리 만들어 둔 뒤에 이번 주보에 더 적은 광고도 이어 줌
// s: { 앞 주보 광고의 번호: 문구 표시 } — 이미 이어 준 것이라, 지우셨으면 다시 넣지 않음. 없으면(처음) 예전 규칙 때문에 빠진 것만 되살림
function juboCarry_(ads, d, s, skip) {
  var prev = juboPrev_(d), out = ads.slice(), set = [], now = {};
  var head = function (t) { var l = String(t).split('\n')[0]; return (l.indexOf(':') > 0 ? l.split(':')[0] : l).replace(/[\s·ㆍ.,()\-]/g, ''); };
  if (!prev) return { ads: out, set: set, s: s || {} };
  (prev.ads || []).forEach(function (a) {
    var u = juboUntil_(a, prev.date), h = juboSum_(a.t), old = s && s[a.id], k, x;
    if (!a.id || !String(a.t || '').trim() || skip[a.t] || (u && u < d)) return;      // 날짜가 지났거나, 목회일정이 맡은 광고
    now[a.id] = h;
    if (old === h) return;
    if (old) {                                    // 앞 주보에서 문구를 고쳤으면, 여기서 손대지 않은 같은 광고도 고침
      for (k = 0; k < out.length; k++) if (juboSum_(out[k].t) === old) { x = { id: out[k].id, c: out[k].c, t: a.t, u: u, uSet: !!a.uSet }; out[k] = x; set.push(x); return; }
      return;
    }
    if (!s && (a.uSet || !a.u || a.u >= d)) return;
    var hd = head(a.t), day = juboLastDay_(a.t, prev.date);
    if (out.some(function (b) { var q = head(b.t); return b.t === a.t || (hd.length > 3 && q.length > 3 && (q.indexOf(hd) >= 0 || hd.indexOf(q) >= 0) && (juboLastDay_(b.t, d) || day) === day); })) return;
    x = { id: 'pw-' + a.id, c: a.c, t: a.t, u: u, uSet: !!a.uSet }; k = -1;
    out.forEach(function (b, n) { if (b.c === a.c) k = n; });
    out.splice(k < 0 ? out.length : k + 1, 0, x); set.push(x);
  });
  return { ads: out, set: set, s: now };
}

// ── 목회일정 앱 → 주보 ──
// w: { '2027-01-03': { d: 날짜, s: 교회력, e: 주요행사, a: 주일오후예배, n: 비고 } }   (「주간계획」 탭)
// i: [{ id, d: 날짜, e: 마지막 날, t: 시각, n: 이름, k: 종류, p: 장소, o: 교인에게 공개, r: 쉼, u: 쉬는 마지막 날, m: 교인 안내 글, q: 확인할 점 }]   (「일정」 탭)
// 10분 동안 기억해 두고, 읽지 못해도 주보는 그대로 열림
function juboPlan_() {
  if (!PLAN_ID_) return { w: {}, i: [] };
  try {
    var cache = CacheService.getScriptCache(), hit = cache.get('juboplan4');
    if (hit) return JSON.parse(hit);
    var ss = SpreadsheetApp.openById(PLAN_ID_), out = { w: {}, i: [] };
    var line = function (v) { return String(v || '').replace(/\s*,?\s*\n\s*/g, ', ').replace(/\s+/g, ' ').trim(); };
    juboRows_(ss, '주간계획').forEach(function (r) {
      var d = juboDay_(r[0]);
      if (d) out.w[d] = { d: d, s: line(r[1]).replace(/\s*\/\s*/g, ' / '), e: line(r[2]), a: line(r[3]), n: line(r[4]) };
    });
    var all = juboRows_(ss, '일정', true), at = {};
    (all.shift() || []).forEach(function (h, c) { at[h] = c; });
    all.forEach(function (r) {
      var g = function (h) { return at[h] === undefined ? '' : line(r[at[h]]); }, d = juboDay_(g('날짜')), k = g('종류');
      if (!d || !g('아이디') || !g('일정') || k === 'ref' || k === 'season') return;
      var x = { id: g('아이디'), d: d, n: g('일정'), k: k }, more = { e: juboDay_(g('마지막 날')), t: g('시작'), p: g('장소'), o: g('교인앱 일정') === '공개' ? 1 : '', r: g('쉼·변경') === '쉼' && g('교인앱 예배 안내') === '공개' ? 1 : '', u: juboDay_(g('쉬는 마지막 날')), m: g('교인 안내 글'), q: g('확인할 점') ? 1 : '' };
      for (var m in more) if (more[m]) x[m] = more[m];
      out.i.push(x);
    });
    out.i.sort(function (x, y) { return x.d + (x.t || '99') < y.d + (y.t || '99') ? -1 : 1; });
    var body = JSON.stringify(out);
    try { if (body.length < 33000) cache.put('juboplan4', body, 600); } catch (e) { }
    return out;
  } catch (e) { return { w: {}, i: [] }; }
}
function juboRows_(ss, name, head) {
  var sh = ss.getSheetByName(name), n = sh ? sh.getLastRow() - (head ? 0 : 1) : 0;
  return n < 1 ? [] : sh.getRange(head ? 1 : 2, 1, n, head ? sh.getLastColumn() : 5).getDisplayValues();
}
function juboDow_(d) { return new Date(d + 'T00:00:00Z').getUTCDay(); }
function juboDay_(v) {
  var m = String(v || '').match(/(\d{4})\D+(\d{1,2})\D+(\d{1,2})/);
  return m ? m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2) : '';
}

var JOINT_ = '연합예배 (1부 없음, 2부 시간)';
// 1·2부가 함께 드리는 예배인지: '더드림예배' · '온세대예배' · ''   (「온세대예배 광고」·「온세대예배 준비」 같은 일은 아님)
function juboOne_(x) {
  if (/^더드림/.test(x.n)) return '더드림예배';
  return x.k !== 'notice' && /(온세대|세대\s*통합)\s*(연합\s*)?예배/.test(x.n) && !/광고|준비|안내|연습/.test(x.n) ? '온세대예배' : '';
}
function juboDream_(p, d, first) {                 // first: 매달 첫 주일은 1부가 없다는 설정
  var got = '';
  p.i.forEach(function (x) { if (x.d === d && !x.q && got !== '더드림예배') got = juboOne_(x) || got; });
  return got || (first && +d.slice(8) <= 7 ? '더드림예배' : /(^|\/)\s*(부활주일|성령강림주일|추수감사주일)\s*(\/|$)/.test((p.w[d] || {}).s || '') ? '온세대예배' : '');
}

// 광고로 저절로 실을 일정인지: 교인에게 공개한 것 + 당회·제직회·세례교육·광고 부탁·방학. 날짜를 확인해야 하는 것은 싣지 않음
function juboAuto_(x) { return !x.q && !!((x.o && x.k !== 'launch') || x.r || /^(session|deacons|baptclass|notice)$/.test(x.k) || /방학$/.test(x.n)); }

function juboLast_(x) { return (x.r && x.u) || x.e || x.d; }                     // 그 일정이 끝나는 날

// 그 주 주보에 실을 문구. 실을 때가 아니면 null
function juboAd_(x, w, p) {
  if (!juboAuto_(x)) return null;
  var last = juboLast_(x), name = x.n, t, worship = /^(updream|dudream|devotion|feast|baptism|supper|advent|revival|ceremony)$/.test(x.k);
  if (x.k === 'notice') {                         // 「○○ 광고」: 적어 둔 주일부터 두 주
    if (x.d > addDays_(w, 6) || addDays_(x.d, 7) < w) return null;
    t = name.replace(/\s*광고$/, '');
    return { c: '모임과 행사', t: /(모집|조사|안내|준비|제공|취합|공유)$/.test(t) ? t : t + ' 안내', u: addDays_(x.d, 7) };
  }
  if (last < w || x.d > addDays_(w, 13)) return null;   // 이번 주일부터 두 주 안
  var md = function (d) { return +d.slice(5, 7) + '월 ' + +d.slice(8) + '일(' + ['주일', '월', '화', '수', '목', '금', '토'][juboDow_(d)] + ')'; };
  var day = x.d === w ? '오늘(주일)' : md(x.d);
  var one = juboOne_(x), when = x.d === w ? '오늘은' : x.d === addDays_(w, 7) ? '다음 주일은' : md(x.d) + '은';
  if (one === '온세대예배') {                      // 「부활절 온세대예배 · 성만찬」 → 예배 이름과 나머지 순서를 나눔
    var inn = [], bits = name.replace(/\s*\(([^)]*)\)/g, function (m0, s) { inn.push(s); return ''; }).split(/\s*·\s*/).concat(inn), big = 0;
    bits.forEach(function (s, n) { if (/온세대|세대\s*통합/.test(s)) big = n; });
    return { c: '예배', t: when + ' 1·2부가 함께 ' + bits[big].trim() + '로 드립니다.' + bits.filter(function (s, n) { return n !== big && s; }).map(function (s) { return '\n- ' + s; }).join(''), u: x.d };
  }
  if (x.r) {
    t = name.replace(/\s*(쉼|쉽니다)$/, '');
    t = x.m || (x.u && x.u !== x.d ? t + ': ' + day + '부터 ' + md(x.u) + '까지 쉽니다.' : t + ': ' + day + '은 쉽니다.');
    return { c: '예배', t: t, u: last };
  }
  if (/방학$/.test(name)) return { c: '모임과 행사', t: name + ': ' + (x.d === w ? '이번 주간부터' : md(x.d) + ' 주간부터'), u: x.d };
  var sun = ((p.w[x.d] || {}).s || '').split(/\s*\/\s*/).filter(String);     // 주일 이름은 이미 크게 나오므로 광고에서 뺌
  name = name.replace(/\s*\(([^)]*)\)/g, function (m0, s) { return sun.indexOf(s) >= 0 ? '' : m0; });
  if (sun.indexOf(name.replace(/\s*\([^)]*\)/g, '').trim()) >= 0) return null;
  if (one) {
    var sub = (name.match(/\(([^)]*)\)/) || [])[1];
    return { c: '예배', t: when + ' 온세대 연합 더드림 예배로 드립니다.' + (sub ? '\n- ' + sub : ''), u: x.d };
  }
  var h = (x.t || '').match(/^(\d{1,2}):(\d{2})/), time = '';
  if (h && juboDow_(x.d) === 0 && +h[1] === 14) time = ' 오후 찬양예배 시';
  else if (h) time = ' ' + (+h[1] < 12 ? '오전 ' : +h[1] < 18 ? '오후 ' : '저녁 ') + (+h[1] > 12 ? h[1] - 12 : +h[1]) + '시' + (+h[2] ? ' ' + +h[2] + '분' : '');
  return { c: worship ? '예배' : '모임과 행사', t: name + ': ' + day + (x.e && x.e !== x.d ? '~' + (x.e.slice(0, 7) === x.d.slice(0, 7) && x.d !== w ? md(x.e).replace(/^\d+월 /, '') : md(x.e)) : '') + time + (x.p ? ' / ' + x.p : ''), u: last };
}
// 이미 손으로 적은 같은 광고가 있는지: 이름끼리 견줌
function juboSaid_(ads, x) {
  var bare = function (s) { return String(s).replace(/[\s·ㆍ・.,'"‘’“”「」<>()\-①-⑳]/g, ''); };
  if (/^더드림/.test(x.n)) return ads.some(function (a) { return /더드림\s*예배[^\n:]*드립니다/.test(a.t); });
  if (juboOne_(x) && ads.some(function (a) { return /(온세대|세대\s*통합)[^\n:]*예배[^\n:]*드립니다/.test(a.t) && !/더드림/.test(a.t); })) return true;
  var key = bare(x.n.replace(/\([^)]*\)/g, '').replace(/\s*(광고|쉼)$/, ''));
  if (!key) return true;
  return ads.some(function (a) {
    var l = String(a.t || '').split('\n')[0], b = bare(l.indexOf(':') > 0 ? l.split(':')[0] : l);
    return b.indexOf(key) >= 0 || b === key.replace(/^정기/, '');
  });
}

// 저절로 넣은 것을 주보마다 기억해 둠. 넣은 그대로인 칸만 나중에 따라 바꾸고, 손댄 칸은 두기 위함
// { t: 주일 이름, a: 오후 추가 순서, j: 연합예배, n: 다음 주 오후, i: { 일정 아이디: [문구, 날짜] }, s: 앞 주보에서 이어 준 광고 }   문구가 비면 「지웠거나 고친 것」
function juboMemo_(d, v) {
  var ps = PropertiesService.getScriptProperties();
  if (v === undefined) { try { return JSON.parse(ps.getProperty('juboauto:' + d)); } catch (e) { return null; } }
  ps.setProperty('juboauto:' + d, JSON.stringify(v));
}
function juboMemoClean_(d) {                      // 넉 달 지난 기억은 지움
  var ps = PropertiesService.getScriptProperties(), old = addDays_(d, -120);
  ps.getKeys().forEach(function (k) { if (/^juboauto:\d/.test(k) && k.slice(9) < old) ps.deleteProperty(k); });
}

// 광고 맞추기. was: 앞서 저절로 넣은 것(문구·날짜) → 고친 목록과 새 기억
function juboAds_(ads, was, w, p, cats) {
  var by = {}, now = {}, out = ads.slice(), set = [], del = [];
  var cat = function (c) { return cats.indexOf(c) >= 0 ? c : cats[0] || '기타'; };
  var find = function (t) { for (var k = 0; k < out.length; k++) if (out[k].t === t) return k; return -1; };
  p.i.forEach(function (x) { by[x.id] = x; });
  for (var id in was) {
    var o = was[id], x = by[id], ad = x && juboAd_(x, w, p), k = o[0] ? find(o[0]) : -1;
    if (k >= 0) {                                 // 넣은 그대로 있음 → 날짜·이름이 바뀌었으면 따라 바꾸고, 일정이 없어졌으면 뺌
      var a = out[k];
      if (!ad) { del.push(a.id); out.splice(k, 1); continue; }
      if (a.t !== ad.t || a.u !== ad.u) { a = { id: a.id, c: a.c, t: ad.t, u: ad.u, uSet: true }; out[k] = a; set.push(a); }
      now[id] = [ad.t, x.d];
    } else if (x && x.d === o[1] && (x.k === 'notice' ? addDays_(x.d, 7) : juboLast_(x)) >= w) now[id] = ['', x.d];   // 지웠거나 고친 것은 다시 넣지 않음 (일정의 날짜가 바뀌면 새로 봄)
  }
  var mine = {};                                  // 저절로 넣은 것끼리는 견주지 않음 (세례교육 ① · ②)
  for (var k2 in now) mine[now[k2][0]] = 1;
  p.i.forEach(function (x) {
    var ad = !now[x.id] && juboAd_(x, w, p);
    if (!ad) return;
    if (juboSaid_(out.filter(function (b) { return !mine[b.t]; }), x)) return;
    var a = { id: 'pl-' + x.id, c: cat(ad.c), t: ad.t, u: ad.u, uSet: true }, at = -1;
    out.forEach(function (b, n) { if (b.c === a.c) at = n; });
    out.splice(at < 0 ? out.length : at + 1, 0, a); set.push(a); now[x.id] = [ad.t, x.d]; mine[ad.t] = 1;
  });
  return { ads: out, set: set, del: del, memo: now };
}
function juboMine_(memo) { var o = {}; for (var id in memo) if (memo[id][0]) o[memo[id][0]] = 1; return o; }   // 저절로 실린 문구
// 새 주보: 지난 주보에서 넘어온 광고의 번호를 다시 붙여, 저절로 실린 것임을 화면에서 알아보게
function juboNewAds_(ads, d, p, cats) {
  var was = {}, i, m;
  for (i = 1; i <= 8; i++) if ((m = juboMemo_(addDays_(d, -7 * i)))) { was = m.i || {}; break; }
  ads = ads.map(function (a) { for (var id in was) if (was[id][0] && was[id][0] === a.t) return { id: 'pl-' + id, c: a.c, t: a.t, u: a.u, uSet: a.uSet }; return a; });
  return p.i.length ? juboAds_(ads, was, d, p, cats) : { ads: ads, set: [], del: [], memo: was };
}

// 주보를 열 때
function juboPlanShow_(r, a) {
  try { return juboShow_(r, a); } catch (e) { return r; }
}
function juboShow_(r, a) {
  var p = juboPlan_(), w = r && r.week, d = w && w.date, cache = CacheService.getScriptCache();
  if (!d) return r;
  if (!r.isNew) juboHas_(d, true);
  var me = p.w[d] || {}, nx = p.w[addDays_(d, 7)] || {}, off = (r.cfg || {}).off || {}, cats = (r.cfg || {}).adCats || [], got = null;
  var dream = !off.am2 && juboDream_(p, d, off.jointFirst), dreamNx = !off.am2 && juboDream_(p, addDays_(d, 7), off.jointFirst);
  if (r.isNew && p.i.length + Object.keys(p.w).length) {   // 새 주보: 화면에 채워 보여 줌. 저장은 무엇이든 하나 고칠 때 함께
    if (!w.title) w.title = me.s || '';
    if (w.pm && !w.pm.extra) w.pm.extra = me.a || '';
    if (w.am && !w.am.joint && dream) w.am.joint = JOINT_;
    if (w.next && !w.next.pm && !off.pm) w.next.pm = nx.a || '';
    if (w.next && !w.next.am1 && dreamNx) {        // 1부가 없는 주일: 예배 이름과, 순번표에 있으면 기도하실 분
      if (!w.next.am2) w.next.am2 = dreamNx;
      else if (dreamNx === '온세대예배') w.next.am2 = dreamNx + ' · ' + w.next.am2;
    }
    got = juboNewAds_(w.ads || [], d, p, cats);
    w.ads = got.ads;
    var x0 = (w.pm || {}).extra || '', n0 = (w.next || {}).pm || '';
    var memo = { t: w.title === (me.s || '') ? w.title : null, a: x0 === (me.a || '') ? x0 : null, j: dream ? 1 : 0, n: n0 === (nx.a || '') ? n0 : null, i: got.memo, s: juboCarry_(w.ads, d, null, juboMine_(got.memo)).s };
    var body = JSON.stringify({ f: { title: w.title, extra: x0, joint: (w.am || {}).joint || '', npm: n0, nam: (w.next || {}).am2 || '' }, ads: w.ads, memo: memo });
    try { if (body.length < 33000) cache.put('jubonew:' + d, body, 21600); } catch (e) { }
  } else if (!r.isNew && !w.pub && d >= Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd')) {   // 아직 공개하지 않은 주보: 넣은 그대로인 칸만 목회일정을 따라감
    var keep = function (mine, plan) { return mine === (plan || '') ? mine : null; };   // 앞서 만들어 둔 주보도 목회일정과 똑같이 적힌 칸은 이제부터 따라감
    var st = juboMemo_(d), was = st || { t: keep(w.title || '', me.s), a: keep((w.pm || {}).extra || '', me.a), n: keep((w.next || {}).pm || '', nx.a), i: {} };
    var patch = {}, now = { t: was.t, a: was.a, j: was.j, n: was.n, i: was.i || {} }, set = [], del = [], ads = w.ads || [];
    if (p.i.length) {                             // 목회일정을 읽지 못한 때에는 건드리지 않음
      now.j = dream ? 1 : 0;
      if (st && (w.title || '') === st.t && me.s && me.s !== st.t) patch.title = now.t = me.s;
      if (st && ((w.pm || {}).extra || '') === st.a && me.d && (me.a || '') !== st.a) patch.pm = { extra: now.a = me.a || '' };
      if (st && ((w.next || {}).pm || '') === st.n && nx.d && (nx.a || '') !== st.n && !off.pm) patch.next = { pm: now.n = nx.a || '' };
      var jt = (w.am || {}).joint || '';
      if (dream && !jt && !(st && st.j)) patch.am = { joint: JOINT_ };
      if (!dream && jt === JOINT_ && st && st.j) patch.am = { joint: '' };
      got = juboAds_(ads, now.i, d, p, cats);
      now.i = got.memo; ads = got.ads; set = got.set; del = got.del;
    } else got = { memo: now.i };
    var skip = juboMine_(now.i), back = juboMemo_(addDays_(d, -7));
    if (back) for (var t0 in juboMine_(back.i || {})) skip[t0] = 1;
    var more = juboCarry_(ads, d, st && st.s, skip);
    now.s = more.s; set = set.concat(more.set);
    if (set.length || del.length) patch._adOps = { set: set, del: del, order: null, full: null };
    if (Object.keys(patch).length) {
      var s = api_saveWeek(d, patch, a);
      r.week = w = s.week; r.weeks = s.weeks || r.weeks; r.pv = s.pv || r.pv;
      r.sync = (r.sync || []).concat(more.set.length ? '지난 주보에서 아직 날짜가 안 지난 광고 ' + more.set.length + '건을 이어 실었습니다' : '목회일정의 내용을 주보에 반영했습니다');
      cache.removeAll(['jubolink:', 'jubolink:' + d]);
    }
    if (JSON.stringify(now) !== JSON.stringify(st)) juboMemo_(d, now);
  }
  if (r.hints) juboHints_(r.hints, d, p, w.ads || [], (got && got.memo) || {});
  return r;
}
// 광고 화면 아래의 「목회계획에서」와 「교회 일정에서」: 저절로 싣지 않은 일정만 모아 둠
function juboHints_(h, d, p, ads, memo) {
  h.auto = {};                                    // 저절로 실린 그대로인 광고
  ads.forEach(function (a) { for (var id in memo) if (memo[id][0] && memo[id][0] === a.t) h.auto[a.id] = a.t; });
  var by = {}, bare = function (s) { return String(s || '').replace(/[\s·]/g, ''); };
  (h.plan || []).forEach(function (x) { by[x.d] = x; });
  [d, addDays_(d, 7), addDays_(d, 14)].forEach(function (k) { if (p.w[k]) by[k] = p.w[k]; });
  h.plan = Object.keys(by).sort().map(function (k) { return by[k]; });
  var cal = h.cal || [], add = p.i.filter(function (x) { return (x.k !== 'rest' || juboAuto_(x)) && juboLast_(x) >= d && x.d <= addDays_(d, 20) && !juboSaid_(ads, x); }).map(function (x) { return { date: x.d, time: x.t || '', title: x.n + (x.q ? ' (날짜 확인)' : ''), place: x.p || '' }; });
  cal = cal.filter(function (c) { return !p.i.some(function (x) { var m = bare(x.n), n = bare(c.title); return x.d === c.date && n && (m.indexOf(n) >= 0 || n.indexOf(m) >= 0); }); });
  h.cal = cal.concat(add).sort(function (x, y) { return x.date + (x.time || '99') < y.date + (y.time || '99') ? -1 : 1; });
}

// 새 주보를 처음 저장할 때: 화면에 채워 보여 준 것을 함께 저장. 직접 고치거나 지운 칸은 그 뜻대로 둠
function juboSave_(d, patch, a) {
  var fill = null;
  try { if (!juboHas_(d)) fill = juboPlanFill_(d, patch, a); } catch (e) { fill = null; }
  var r = api_saveWeek(d, fill ? fill.patch : patch, a);
  juboHas_(d, true);
  if (fill) try { juboMemo_(d, fill.memo); juboMemoClean_(d); } catch (e) { }
  return r;
}
function juboPlanFill_(d, patch, a) {
  var p = juboPlan_();
  if (!p.i.length && !Object.keys(p.w).length) return null;
  var q = JSON.parse(JSON.stringify(patch)), cache = CacheService.getScriptCache(), hit = cache.get('jubonew:' + d), show = hit && JSON.parse(hit);
  if (!show) {                                    // 열어 둔 지 오래되어 잊었으면 다시 계산
    juboShow_(juboLocked_(function () { return api_loadWeek(d, a); }), a);
    show = JSON.parse(cache.get('jubonew:' + d) || 'null');
    if (!show) return null;
  }
  var f = show.f, put = function (s, k, v) { if (!v || (q[s] && q[s][k] !== undefined)) return; q[s] = q[s] || {}; q[s][k] = v; };
  if (q.title === undefined && f.title) q.title = f.title;
  put('pm', 'extra', f.extra); put('am', 'joint', f.joint); put('next', 'pm', f.npm); put('next', 'am2', f.nam);
  if (!q.ads && !(q._adOps && q._adOps.full)) {
    var tmp = { ads: show.ads };
    if (q._adOps) applyAdOps_(tmp, q._adOps, d);
    q._adOps = { set: [], del: [], order: null, full: tmp.ads };
  }
  return { patch: q, memo: show.memo };
}
// 이미 저장된 주보인지 (한 번 확인한 것은 기억해 두어 저장이 느려지지 않게)
function juboHas_(d, yes) {
  var cache = CacheService.getScriptCache(), key = 'jubohas:' + d;
  if (!yes && cache.get(key)) return true;
  var has = yes || !!kvGet_('wk:' + d, null);
  if (has) cache.put(key, '1', 21600);
  return has;
}

// 두 사람이 동시에 저장해도 한 번에 한 사람씩
function juboLocked_(work) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { var r = work(); SpreadsheetApp.flush(); return r; } finally { lock.releaseLock(); }
}
function juboDate_(s) { return /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) ? String(s) : ''; }
function juboYear_(y) { if (!/^20\d{2}$/.test(String(y))) throw new Error('연도가 올바르지 않습니다.'); return Number(y); }
