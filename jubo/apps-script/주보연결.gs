/**
 * 주보연결 — 새 주보앱과 새 주보 제작앱이 이 서버와 직접 이야기하는 길 (3판)
 * ─────────────────────────────────────────
 * 기존 코드(Code.gs)는 고치지 않습니다. 「주보연결」 파일의 내용만 이것으로 모두 바꾸면 됩니다.
 *
 *   1. 「모바일 주보 데이터」 시트 → 확장 프로그램 → Apps Script
 *   2. 왼쪽 파일 목록에서 「주보연결」을 누르고, 있던 내용을 모두 지운 뒤 이 내용을 붙여 넣고 저장
 *   3. 배포 → 배포 관리 → 연필 → 버전: 새 버전 → 배포   (주소는 그대로)
 *
 * 교인용 주보: 누구나 보는 내용. 예물 명단은 교인용 비밀번호가 맞을 때만 나갑니다.
 * 제작앱    : 아래 EDIT_ 에 적힌 일만 할 수 있고, 매번 역할과 비밀번호를 이 서버가 확인합니다.
 * 목회계획  : 목회일정 앱의 「주간계획」을 읽어 새 주보의 주일 이름과 오후예배 추가 순서를 채웁니다. 읽기만 합니다.
 */

// 「목회일정 앱 (데이터)」 시트의 아이디. 비워 두면 목회일정 앱과의 연동만 쉽니다. (공개 저장소에는 적지 않음)
var PLAN_ID_ = '';

function doPost(e) {
  var out;
  try {
    var q = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    out = q.fn ? JSON.stringify({ ok: true, v: 2, ed: 3, data: juboEdit_(q) }) : juboView_(q);   // v 는 제작앱이 확인하는 번호라 그대로 둠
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
  load: function (q, a) { return juboPlanShow_(juboLocked_(function () { return api_loadWeek(juboDate_(q.d), a); })); },
  week: function (q, a) { return api_getWeek(juboDate_(q.d), a); },
  save: function (q, a) {                         // api_saveWeek 은 스스로 차례를 지킴
    var d = juboDate_(q.d);
    if (!d || !q.patch || typeof q.patch !== 'object') throw new Error('저장할 내용이 올바르지 않습니다.');
    var w = api_saveWeek(d, juboPlanFill_(d, q.patch), a);
    juboHas_(d, true);
    return w;
  },
  rot: function (q, a) { return api_getRot(juboYear_(q.y), a); },
  saveRot: function (q, a) { return juboLocked_(function () { return api_saveRot(juboYear_(q.y), q.data, a); }); },
  vol: function (q, a) { return api_getVol(juboYear_(q.y), a); },
  saveVol: function (q, a) { return juboLocked_(function () { return api_saveVol(juboYear_(q.y), q.data, a); }); },
  saveCfg: function (q, a) { return juboLocked_(function () { return api_saveCfg(q.data || {}, a); }); },
  importSmart: function (q, a) { return api_importSmartAll(a); }
};

function juboEdit_(q) {
  if (q.fn === 'ping') return 1;                  // 비밀번호를 넣는 동안 서버를 미리 깨워 둠
  if (!Object.prototype.hasOwnProperty.call(EDIT_, q.fn)) throw new Error('모르는 요청입니다.');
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

// ── 목회일정 앱의 주간계획 → 주보 ──
// { '2027-01-03': { d: 날짜, s: 교회력, e: 주요행사, a: 주일오후예배, n: 비고 } }  읽지 못해도 주보는 그대로 열림
function juboPlan_() {
  if (!PLAN_ID_) return {};
  try {
    var cache = CacheService.getScriptCache(), hit = cache.get('juboplan');
    if (hit) return JSON.parse(hit);
    var sh = SpreadsheetApp.openById(PLAN_ID_).getSheetByName('주간계획'), n = sh ? sh.getLastRow() - 1 : 0, out = {};
    if (n < 1) return out;
    sh.getRange(2, 1, n, 5).getDisplayValues().forEach(function (r) {
      var m = String(r[0]).match(/(\d{4})\D+(\d{1,2})\D+(\d{1,2})/);
      if (!m) return;
      var d = m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2);
      var line = function (v) { return String(v || '').replace(/\s*,?\s*\n\s*/g, ', ').replace(/\s+/g, ' ').trim(); };
      out[d] = { d: d, s: line(r[1]).replace(/\s*\/\s*/g, ' / '), e: line(r[2]), a: line(r[3]), n: line(r[4]) };
    });
    var body = JSON.stringify(out);
    if (body.length < 30000) cache.put('juboplan', body, 600);   // 10분 동안 기억해 둠
    return out;
  } catch (e) { return {}; }
}
// 여는 주보가 새 주보면 빈 칸을 채워 보여 주고, 「목회계획에서」에는 3주 치를 실음
function juboPlanShow_(r) {
  var p = juboPlan_(), w = r && r.week, d = w && w.date;
  if (!d) return r;
  if (!r.isNew) juboHas_(d, true);
  var me = p[d];
  if (r.isNew && me) {
    if (!w.title) w.title = me.s;
    if (w.pm && !w.pm.extra) w.pm.extra = me.a;
  }
  if (r.hints) {
    var by = {};
    (r.hints.plan || []).forEach(function (x) { by[x.d] = x; });
    [d, addDays_(d, 7), addDays_(d, 14)].forEach(function (k) { if (p[k]) by[k] = p[k]; });
    r.hints.plan = Object.keys(by).sort().map(function (k) { return by[k]; });
  }
  return r;
}
// 새 주보를 처음 저장할 때, 화면에 채워 보여 준 것을 함께 저장. 직접 고치거나 지운 칸은 그 뜻대로 둠
function juboPlanFill_(d, patch) {
  var me = juboPlan_()[d];
  if (!me || juboHas_(d)) return patch;
  if (patch.title === undefined && me.s) patch.title = me.s;
  if (me.a && (patch.pm === undefined || (patch.pm && patch.pm.extra === undefined))) { patch.pm = patch.pm || {}; patch.pm.extra = me.a; }
  return patch;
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
