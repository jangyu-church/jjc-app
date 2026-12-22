/**
 * 교인앱 「우리 목장 출석 체크」 연결 — 목장 관리 Apps Script 에 새 파일로 더합니다. (기존 Code.gs · Index.html 은 고치지 않습니다)
 *  - 목장 열쇠(k)로만 들어오고, 그 목장의 이름과 출석만 다룹니다. 연락처·돌봄 기록은 보내지 않습니다.
 *  - 저장은 지금 쓰는 '출석'·'모임보고' 탭에 그대로 합니다. 목자 앱에서 적은 안부·사유·나눔·기도제목은 건드리지 않습니다.
 *  - 목장별 현황(quickStatus)만 관리 비밀번호로 열립니다. 10번 틀리면 10분 동안 막힙니다.
 *  - Code.gs 의 함수(config_, roster_, read_, writeRow_ …)를 함께 씁니다.
 */
function doPost(e) {
  var out;
  try { out = quick_(JSON.parse(e.postData.contents)); }
  catch (err) { out = { ok: false, msg: '처리 중 문제가 생겼습니다: ' + (err && err.message ? err.message : err) }; }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function quick_(req) {
  if (req.action === 'quickStatus') return quickStatus_(req);
  var mk = mkByKey_(req.k);
  if (!mk) return { ok: false, auth: false, msg: '목장 링크가 바뀌었거나 맞지 않습니다. 교역자께 새 링크를 받아 주세요.' };
  if (req.action === 'quickLoad') return quickLoad_(mk, req);
  if (req.action !== 'quickAtt' && req.action !== 'quickMeet') return { ok: false, msg: '알 수 없는 요청입니다.' };
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return req.action === 'quickAtt' ? quickAtt_(mk, req) : quickMeet_(mk, req); }
  finally { lock.releaseLock(); }
}

function quickLoad_(mk, req) {
  var ro = roster_(config_());
  if (ro.err) return { ok: false, msg: ro.err };
  var mem = membersOf_(ro, mk), ids = {}, w = sunday_(req.att), mw = sunday_(req.meet);
  mem.forEach(function (m) { ids[m.id] = 1; });
  var here = {};
  read_(SH.ATT).forEach(function (r) { if (r['주일'] === w && ids[r['목원ID']]) here[r['목원ID']] = tf_(r['출석']); });
  var rep = read_(SH.REP).filter(function (r) { return r['주일'] === mw && r['목장'] === mk; })[0];
  return { ok: true, mk: mk, today: today_(), att: w, meet: mw, here: here,
    members: mem.map(function (m) { return { id: m.id, name: m.name, kind: m.kind }; }),
    report: rep ? { mode: rep['모임'], ids: String(rep['참석자'] || '').split(',').filter(String) } : null };
}

/** set: { 목원ID: true(출석) | false(결석) } — 넘어온 분만 고칩니다. */
function quickAtt_(mk, req) {
  var w = sunday_(req.week), set = req.set || {};
  if (!w || w > today_()) return { ok: false, msg: '아직 오지 않은 주일은 체크할 수 없습니다.' };
  var ro = roster_(config_());
  if (ro.err) return { ok: false, msg: ro.err };
  var sh = sheet_(SH.ATT), idx = {}, add = [], now = now_(), n = 0;
  read_(SH.ATT).forEach(function (r) { if (r['주일'] === w) idx[r['목원ID']] = r; });
  membersOf_(ro, mk).forEach(function (m) {
    if (!Object.prototype.hasOwnProperty.call(set, m.id)) return;
    var on = set[m.id] === true, r = idx[m.id];
    n++;
    if (r && tf_(r['출석']) === on) return;
    if (!r) { r = { '주일': w, '목원ID': m.id }; add.push(r); }
    r['목장'] = mk; r['이름'] = m.name; r['출석'] = on ? 'TRUE' : ''; r['최근수정'] = now;
    if (on) { r['결석사유'] = ''; r['후속'] = ''; }
    if (r._row) writeRow_(sh, r._row, HEAD[SH.ATT], r);
  });
  appendMany_(SH.ATT, add);
  return { ok: true, n: n };
}

/** mode: '모임' | '쉼'. 모임 여부와 참석자만 고치고 나머지 보고 내용은 그대로 둡니다. */
function quickMeet_(mk, req) {
  var w = sunday_(req.week);
  if (!w || w > sunday_(today_())) return { ok: false, msg: '아직 오지 않은 주는 체크할 수 없습니다.' };
  var ro = roster_(config_());
  if (ro.err) return { ok: false, msg: ro.err };
  var want = {}, rest = req.mode === '쉼';
  (req.ids || []).forEach(function (id) { want[id] = 1; });
  var ids = rest ? [] : membersOf_(ro, mk).filter(function (m) { return want[m.id]; }).map(function (m) { return m.id; });
  if (!rest && !ids.length) return { ok: false, msg: '참석한 분을 한 분 이상 켜 주세요. 모이지 않으셨으면 [이번 주는 쉼]을 눌러 주세요.' };
  var r = read_(SH.REP).filter(function (x) { return x['주일'] === w && x['목장'] === mk; })[0], isNew = !r;
  if (isNew) r = { '주일': w, '목장': mk, '제출': now_() };
  if (rest) r['손님'] = '';
  r['모임'] = rest ? '쉼' : '모임';
  r['참석자'] = ids.join(',');
  r['참석수'] = String(ids.length + splitList_(r['손님']).length);
  r['최근수정'] = now_();
  if (isNew) appendMany_(SH.REP, [r]); else writeRow_(sheet_(SH.REP), r._row, HEAD[SH.REP], r);
  return { ok: true, n: ids.length };
}

/** 교역자용: 그 주의 목장별 출석·모임 현황 (읽기만) */
function quickStatus_(req) {
  var cfg = config_(), cache = CacheService.getScriptCache(), n = parseInt(cache.get('quick_fail'), 10) || 0;
  if (n >= 10) return { ok: false, msg: '비밀번호를 여러 번 틀려 잠시 막혔습니다. 10분 뒤에 다시 해 주세요.' };
  if (!pinOk_(req.pin, cfg.pinRaw)) {
    if (clean_(req.pin)) cache.put('quick_fail', String(n + 1), 600);
    return { ok: false, auth: false, msg: '목장관리앱 비밀번호가 맞지 않습니다.' };
  }
  var ro = roster_(cfg), w = sunday_(req.week);
  if (ro.err) return { ok: false, msg: ro.err };
  var here = {}, rep = {};
  read_(SH.ATT).forEach(function (r) { if (r['주일'] === w && tf_(r['출석'])) here[r['목원ID']] = 1; });
  read_(SH.REP).forEach(function (r) { if (r['주일'] === w) rep[r['목장']] = r; });
  return { ok: true, week: w, groups: ro.mks.map(function (m) {
    var mem = membersOf_(ro, m.name), on = mem.filter(function (x) { return here[x.id]; }).length, p = rep[m.name];
    return { name: m.name, leader: m.leader, total: mem.length, here: on,
      absent: on ? mem.filter(function (x) { return !here[x.id]; }).map(function (x) { return x.name; }) : [],
      meet: p ? { rest: p['모임'] === '쉼', n: parseInt(p['참석수'], 10) || 0 } : null };
  }) };
}
