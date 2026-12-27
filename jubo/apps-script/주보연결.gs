/**
 * 주보연결 — 새 주보앱이 이 서버와 직접 이야기하는 길
 * ─────────────────────────────────────────
 * 기존 코드(Code.gs)는 고치지 않습니다. 이 파일만 새로 추가하면 됩니다.
 *
 *   1. 「모바일 주보 데이터」 시트 → 확장 프로그램 → Apps Script
 *   2. 왼쪽 「파일」 옆 ＋ → 스크립트 → 이름: 주보연결
 *   3. 이 내용을 모두 붙여 넣고 저장
 *   4. 배포 → 배포 관리 → 연필 → 버전: 새 버전 → 배포   (주소는 그대로)
 *
 * 되는 일: 주보를 고치면 새 앱에 바로 보이고, 예물 명단도 새 앱 안에서 열립니다.
 * 비밀번호는 지금처럼 이 서버만 확인합니다.
 */
function doPost(e) {
  var body;
  try {
    var q = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var date = /^\d{4}-\d{2}-\d{2}$/.test(String(q.d || '')) ? String(q.d) : '';
    var pw = String(q.pw || '').slice(0, 40), pv = String(q.pv || '').slice(0, 40);
    var open = !pw && !pv;                         // 누구나 보는 주보만 1분 동안 기억해 둠(주일 아침에 몰려도 가볍게)
    var cache = CacheService.getScriptCache(), key = 'jubolink:' + date;
    if (open) body = cache.get(key);
    if (!body) {
      var d = api_view(date, pw, pv);
      if (pw && !d.pwOk) Utilities.sleep(800);     // 비밀번호를 마구 넣어 보지 못하게
      var at = 0;
      if (d.week) at = Number((kvGet_('wk:' + d.week.date, {}) || {})._at) || 0;
      body = JSON.stringify({ ok: true, at: at, data: d });
      if (open && body.length < 30000) cache.put(key, body, 60);
    }
  } catch (err) {
    body = JSON.stringify({ ok: false, error: String((err && err.message) || err) });
  }
  return ContentService.createTextOutput(body).setMimeType(ContentService.MimeType.JSON);
}
