/**
 * 주보연결 — 새 주보앱과 새 주보 제작앱이 이 서버와 직접 이야기하는 길 (2판)
 * ─────────────────────────────────────────
 * 기존 코드(Code.gs)는 고치지 않습니다. 「주보연결」 파일의 내용만 이것으로 모두 바꾸면 됩니다.
 *
 *   1. 「모바일 주보 데이터」 시트 → 확장 프로그램 → Apps Script
 *   2. 왼쪽 파일 목록에서 「주보연결」을 누르고, 있던 내용을 모두 지운 뒤 이 내용을 붙여 넣고 저장
 *   3. 배포 → 배포 관리 → 연필 → 버전: 새 버전 → 배포   (주소는 그대로)
 *
 * 교인용 주보: 누구나 보는 내용. 예물 명단은 교인용 비밀번호가 맞을 때만 나갑니다.
 * 제작앱    : 아래 EDIT_ 에 적힌 일만 할 수 있고, 매번 역할과 비밀번호를 이 서버가 확인합니다.
 */
function doPost(e) {
  var out;
  try {
    var q = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    out = q.fn ? JSON.stringify({ ok: true, v: 2, data: juboEdit_(q) }) : juboView_(q);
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
  load: function (q, a) { return juboLocked_(function () { return api_loadWeek(juboDate_(q.d), a); }); },
  week: function (q, a) { return api_getWeek(juboDate_(q.d), a); },
  save: function (q, a) {                         // api_saveWeek 은 스스로 차례를 지킴
    var d = juboDate_(q.d);
    if (!d || !q.patch || typeof q.patch !== 'object') throw new Error('저장할 내용이 올바르지 않습니다.');
    return api_saveWeek(d, q.patch, a);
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

// 두 사람이 동시에 저장해도 한 번에 한 사람씩
function juboLocked_(work) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { var r = work(); SpreadsheetApp.flush(); return r; } finally { lock.releaseLock(); }
}
function juboDate_(s) { return /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) ? String(s) : ''; }
function juboYear_(y) { if (!/^20\d{2}$/.test(String(y))) throw new Error('연도가 올바르지 않습니다.'); return Number(y); }
