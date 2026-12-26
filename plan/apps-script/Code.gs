/**
 * 장유중앙교회 목회일정 앱 — 서버 (구글 앱스 스크립트)
 * 구글 시트 「목회일정 앱 (데이터)」의 확장 프로그램 → Apps Script 에 붙여 넣습니다. 설치 방법은 GUIDE.md.
 * 일정·준비단계는 이 시트에, 일정은 교회 구글 캘린더에도 함께 저장합니다.
 * 비밀번호는 여기에 적지 않습니다. 시트 메뉴 「목회일정 관리」에서 정합니다.
 */
var TZ = 'Asia/Seoul';
var COLS = {
  '일정': ['id', 'date', 'end', 'time', 'endTime', 'title', 'type', 'owner', 'place', 'memo', 'flow', 'src', 'batch', 'cal', 'calId', 'check', 'updated', 'by'],
  '준비단계': ['id', 'itemId', 'text', 'due', 'owner', 'done', 'doneAt', 'doneBy'],
  '주간계획': ['date', 'church', 'main', 'pm', 'org'],
  '서식': ['type', 'json'],
  '설정': ['key', 'value', 'desc']
};
var HEAD = {
  id: '아이디', date: '날짜', end: '마지막 날', time: '시작', endTime: '끝', title: '일정', type: '종류', owner: '담당', place: '장소', memo: '메모', flow: '진행 순서', src: '출처', batch: '불러온 묶음', cal: '캘린더', calId: '캘린더 아이디', check: '확인할 점', updated: '고친 때', by: '고친 사람',
  itemId: '일정 아이디', text: '할 일', due: '마감일', done: '완료', doneAt: '완료한 때', doneBy: '완료한 사람', church: '교회력', main: '주요행사(사업)', pm: '주일오후예배', org: '해당기관 및 비고', json: '내용', key: '항목', value: '값', desc: '설명'
};
var ROLES = ['담임목사', '부목사', '간사', '사역자'];   // 사역자: 보기와 체크만
var K_CAL = '캘린더 주소';

/* ───────── 시트 메뉴 ───────── */
function onOpen() {
  var m = SpreadsheetApp.getUi().createMenu('목회일정 관리').addItem('① 처음 설정하기', 'firstSetup').addSeparator();
  ROLES.forEach(function (r, i) { m.addItem('비밀번호 정하기 — ' + r, 'setPin' + i); });
  m.addSeparator().addItem('지금 캘린더와 맞추기', 'menuSync').addItem('아침 알림 메일 시험하기', 'testMail').addToUi();
}
function setPin0() { setPin_(0); } function setPin1() { setPin_(1); } function setPin2() { setPin_(2); } function setPin3() { setPin_(3); }
function setPin_(i) {
  var ui = SpreadsheetApp.getUi(), r = ui.prompt(ROLES[i] + ' 비밀번호', '숫자 4~8자리 (6자리 이상 권장). 비워 두면 이 이름으로는 들어올 수 없습니다.', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  var v = r.getResponseText().trim(), p = PropertiesService.getScriptProperties();
  if (!v) { p.deleteProperty('PIN' + i); ui.alert(ROLES[i] + ' 비밀번호를 지웠습니다.'); return; }
  if (!/^\d{4,8}$/.test(v)) { ui.alert('숫자 4~8자리로 넣어 주세요.'); return; }
  var clash = ROLES.some(function (_, j) { return j !== i && p.getProperty('PIN' + j) === hash_(j, v); });
  p.setProperty('PIN' + i, hash_(i, v));
  ui.alert(ROLES[i] + ' 비밀번호를 정했습니다.' + (clash ? '\n(다른 이름과 같은 번호입니다. 다르게 정하시길 권합니다.)' : ''));
}
function firstSetup() {
  if (Session.getScriptTimeZone() !== TZ) { SpreadsheetApp.getUi().alert('이 스크립트의 시간대가 한국이 아닙니다.\nApps Script 왼쪽 톱니바퀴(프로젝트 설정) → 시간대를 「(GMT+09:00) 서울」로 바꾼 뒤 다시 눌러 주세요.'); return; }
  secret_(); tab_('일정'); tab_('준비단계'); tab_('주간계획'); tab_('서식'); tab_('설정');
  ScriptApp.getProjectTriggers().forEach(function (t) { if (['dailyMail', 'autoSync'].indexOf(t.getHandlerFunction()) > -1) ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('dailyMail').timeBased().everyDays(1).atHour(7).inTimezone(TZ).create();
  ScriptApp.newTrigger('autoSync').timeBased().everyHours(1).create();
  var c = cal_();
  SpreadsheetApp.getUi().alert(c ? '준비됐습니다.\n\n캘린더: ' + c.getName() + '\n매일 아침 7시 알림 메일과 1시간마다 캘린더 맞추기를 켰습니다.\n\n다음은 「비밀번호 정하기」입니다.' : '캘린더를 찾지 못했습니다. 「설정」 탭의 ' + K_CAL + ' 를 확인해 주세요.');
}
function menuSync() { var r = locked_(function () { return sync_(); }); SpreadsheetApp.getUi().alert('캘린더와 맞췄습니다. 바뀐 일정 ' + r.changed + '개'); }
function testMail() { var n = mail_(true); SpreadsheetApp.getUi().alert(n ? n + '명에게 보냈습니다.' : '「설정」 탭에 메일 주소가 없습니다.'); }

/* ───────── 시트 읽고 쓰기 ───────── */
function tab_(name) {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), sh = ss.getSheetByName(name);
  if (!sh) { sh = ss.insertSheet(name); sh.getRange(1, 1, 1, COLS[name].length).setValues([COLS[name].map(function (k) { return HEAD[k]; })]); sh.setFrozenRows(1); }
  sh.getRange(1, 1, sh.getMaxRows(), COLS[name].length).setNumberFormat('@');
  return sh;
}
function sheet_(name) { return SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name) || tab_(name); }
function str_(v, k) {
  if (v instanceof Date) return Utilities.formatDate(v, TZ, /time/i.test(k) ? 'HH:mm' : 'yyyy-MM-dd');
  return v == null ? '' : String(v).replace(/^'(?=[=+\-@])/, '');
}
function rows_(name) {
  var sh = sheet_(name), n = sh.getLastRow() - 1, ks = COLS[name]; if (n < 1) return [];
  return sh.getRange(2, 1, n, ks.length).getValues().map(function (r, i) { var o = { _r: i + 2 }; ks.forEach(function (k, j) { o[k] = str_(r[j], k); }); return o; }).filter(function (o) { return o[ks[0]]; });
}
function line_(name, o) { return COLS[name].map(function (k) { var v = o[k] === true ? '완료' : o[k] === false || o[k] == null ? '' : String(o[k]); return /^[=+\-@]/.test(v) ? "'" + v : v; }); }
function put_(name, o) {
  var sh = sheet_(name), w = COLS[name].length;
  if (o._r) { sh.getRange(o._r, 1, 1, w).setNumberFormat('@').setValues([line_(name, o)]); return; }
  addAll_(name, [o]);
}
function addAll_(name, list) {
  if (!list.length) return;
  var sh = sheet_(name), w = COLS[name].length, at = sh.getLastRow() + 1;
  if (at + list.length - 1 > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), at + list.length - 1 - sh.getMaxRows());
  sh.getRange(at, 1, list.length, w).setNumberFormat('@').setValues(list.map(function (o) { return line_(name, o); }));
}
function dropWhere_(name, test) {
  var sh = sheet_(name), rs = rows_(name).filter(test); rs.sort(function (a, b) { return b._r - a._r; });
  for (var i = 0; i < rs.length;) { var j = i; while (j + 1 < rs.length && rs[j + 1]._r === rs[j]._r - 1) j++; sh.deleteRows(rs[j]._r, j - i + 1); i = j + 1; }
  return rs.length;
}
function conf_() { var o = {}; rows_('설정').forEach(function (r) { o[r.key] = r.value; }); return o; }
function confSet_(k, v, d) { var r = rows_('설정').filter(function (x) { return x.key === k; })[0] || { key: k, desc: d || '' }; r.value = v; put_('설정', r); }

/* ───────── 들어오기 (비밀번호 → 확인표) ───────── */
function secret_() { var p = PropertiesService.getScriptProperties(), s = p.getProperty('SECRET'); if (!s) { s = Utilities.getUuid() + Utilities.getUuid(); p.setProperty('SECRET', s); } return s; }
function b64_(bytes) { return Utilities.base64EncodeWebSafe(bytes).replace(/=+$/, ''); }
function mac_(t) { return b64_(Utilities.computeHmacSha256Signature(t, secret_(), Utilities.Charset.UTF_8)); }
function hash_(i, pin) { return mac_('pin|' + i + '|' + pin); }
function login_(b) {
  var i = ROLES.indexOf(b.role), c = CacheService.getScriptCache(), dev = 'f_' + String(b.dev || '').slice(0, 40), mine = +(c.get(dev) || 0), all = +(c.get('f_all') || 0);
  if (mine >= 5 || all >= 40) return { ok: false, error: '여러 번 틀려서 잠시 잠갔습니다. 10분 뒤에 다시 해 주세요.' };
  var saved = i < 0 ? '' : PropertiesService.getScriptProperties().getProperty('PIN' + i);
  if (i > -1 && !saved) return { ok: false, error: ROLES[i] + ' 비밀번호가 아직 없습니다. 구글 시트 메뉴 「목회일정 관리」에서 정해 주세요.' };
  if (!saved || saved !== hash_(i, String(b.pin || ''))) { c.put(dev, String(mine + 1), 600); c.put('f_all', String(all + 1), 600); return { ok: false, error: '비밀번호가 맞지 않습니다.' }; }
  var body = i + '.' + (Date.now() + 180 * 864e5);
  return { ok: true, role: ROLES[i], token: body + '.' + mac_(body + '|' + saved) };
}
function who_(t) {   // 비밀번호를 바꾸면 예전 확인표는 저절로 못 쓰게 됩니다
  var p = String(t || '').split('.'), saved = PropertiesService.getScriptProperties().getProperty('PIN' + (+p[0]));
  if (p.length !== 3 || !saved || +p[1] < Date.now() || p[2] !== mac_(p[0] + '.' + p[1] + '|' + saved)) return '';
  return ROLES[+p[0]] || '';
}

/* ───────── 요청 받기 ───────── */
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function locked_(f) { var l = LockService.getScriptLock(); l.waitLock(25000); try { var r = f(); SpreadsheetApp.flush(); return r; } finally { l.releaseLock(); } }
function doGet() { return json_({ ok: true, app: '장유중앙교회 목회일정' }); }
function doPost(e) {
  try {
    var b = JSON.parse(e.postData.contents);
    if (b.action === 'login') { var g = login_(b); if (g.ok) g.data = ACT.load(b, g.role); return json_(g); }
    var me = who_(b.token); if (!me) return json_({ ok: false, auth: true, error: '다시 들어와 주세요.' });
    var f = ACT[b.action]; if (!f) return json_({ ok: false, error: '알 수 없는 요청입니다.' });
    if (f.min && f.min.indexOf(me) < 0) return json_({ ok: false, error: me + ' 이름으로는 할 수 없는 일입니다.' });
    var r = f.read ? f(b, me) : locked_(function () { return f(b, me); });
    r = r || {}; r.ok = true; return json_(r);
  } catch (err) { return json_({ ok: false, error: String(err && err.message || err) }); }
}
var EDIT = ['담임목사', '부목사', '간사'], ACT = {};
function act_(name, min, f, read) { f.min = min; f.read = read; ACT[name] = f; }

act_('load', null, function (b, me) {
  var c = conf_(), out = { me: me, items: rows_('일정').map(item_), steps: rows_('준비단계').map(step_), weeks: rows_('주간계획').map(bare_), tpl: rows_('서식').map(bare_) };
  if (me === '담임목사') out.conf = c;
  return out;
}, true);
/* 캘린더 읽기는 느려서 따로 받습니다 */
act_('ext', EDIT, function () { try { return { ext: ext_(rows_('일정')) }; } catch (e) { return { ext: [], calError: '캘린더를 읽지 못했습니다: ' + e.message }; } }, true);
/* 여러 개를 한 번에 저장 (앱이 뒤에서 모아 보냅니다). 하나가 안 되어도 나머지는 저장합니다. */
act_('batch', null, function (b, me) {
  if (!b.ops || b.ops.length > 20) throw new Error('한 번에 너무 많습니다.');
  return { results: b.ops.map(function (o) {
    try {
      if (['step', 'saveItem', 'delItem'].indexOf(o.action) < 0) throw new Error('알 수 없는 요청입니다.');
      var f = ACT[o.action]; if (f.min && f.min.indexOf(me) < 0) throw new Error(me + ' 이름으로는 할 수 없는 일입니다.');
      var r = f(o, me) || {}; r.ok = true; return r;
    } catch (e) { return { ok: false, error: String(e && e.message || e) }; }
  }) };
});
function bare_(o) { delete o._r; return o; }
function item_(o) { return bare_(o); }
function step_(o) { o.done = !!o.done; return bare_(o); }

act_('saveItem', EDIT, function (b, me) {
  var it = b.item, old = rows_('일정').filter(function (x) { return x.id === it.id; })[0];
  checkItem_(it); if (old) { it._r = old._r; it.calId = old.calId; it.batch = old.batch; it.src = old.src; if (old.cal === '기존') it.cal = '기존'; }
  it.updated = now_(); it.by = me; var warn = calPut_(it); put_('일정', it);
  if (b.steps) { dropWhere_('준비단계', function (s) { return s.itemId === it.id; }); addAll_('준비단계', b.steps.map(function (s) { s.itemId = it.id; return s; })); }
  return { item: item_(it), warn: warn };
});
act_('delItem', EDIT, function (b) {
  var it = rows_('일정').filter(function (x) { return x.id === b.id; })[0]; if (!it) return {};
  var warn = it.cal === 'on' ? calDrop_(it) : '';
  dropWhere_('일정', function (x) { return x.id === b.id; }); dropWhere_('준비단계', function (s) { return s.itemId === b.id; });
  return { warn: warn };
});
act_('step', null, function (b, me) {
  var s = rows_('준비단계').filter(function (x) { return x.id === b.id; })[0]; if (!s) throw new Error('이미 지워진 할 일입니다. 새로 고침해 주세요.');
  s.done = !!b.done; s.doneAt = b.done ? now_() : ''; s.doneBy = b.done ? me : ''; put_('준비단계', s); return { step: step_(s) };
});
/* 계획 불러오기: 앱이 여러 번에 나누어 보냅니다 */
act_('importWeeks', EDIT, function (b) {
  var y = String(b.year); if (!/^20\d\d$/.test(y)) throw new Error('연도를 확인해 주세요.');
  dropWhere_('주간계획', function (w) { return w.date.slice(0, 4) === y; }); addAll_('주간계획', b.weeks); return {};
});
act_('importItems', EDIT, function (b, me) {
  if (b.items.length > 25) throw new Error('한 번에 너무 많습니다.');
  var have = {}; rows_('일정').forEach(function (x) { have[x.id] = 1; have[x.date + norm_(x.title)] = 1; });
  var fresh = b.items.filter(function (it) { return !have[it.id] && !have[it.date + norm_(it.title)]; }), ids = {}, warn = '';
  fresh.forEach(function (it) {
    checkItem_(it); it.updated = now_(); it.by = me; ids[it.id] = 1;
    if (it.cal === 'on') { var same = calSame_(it); if (same) { it.cal = '기존'; it.calId = same; } else { warn = calPut_(it) || warn; Utilities.sleep(120); } }
  });
  addAll_('일정', fresh); addAll_('준비단계', b.steps.filter(function (s) { return ids[s.itemId]; }));
  return { added: fresh.length, skipped: b.items.length - fresh.length, items: fresh.map(item_), warn: warn };
});
act_('undoImport', ['담임목사'], function (b) {
  if (!b.batch) throw new Error('묶음이 없습니다.');
  var its = rows_('일정').filter(function (x) { return x.batch === b.batch; }).slice(0, 25), ids = {};
  its.forEach(function (it) { if (it.cal === 'on') { calDrop_(it); Utilities.sleep(120); } ids[it.id] = 1; });
  dropWhere_('일정', function (x) { return ids[x.id]; }); dropWhere_('준비단계', function (s) { return ids[s.itemId]; });
  return { removed: its.length, left: rows_('일정').filter(function (x) { return x.batch === b.batch; }).length };
});
act_('saveTpl', EDIT, function (b) {
  dropWhere_('서식', function (x) { return x.type === b.type; }); if (b.json) addAll_('서식', [{ type: b.type, json: b.json }]); return {};
});
act_('conf', ['담임목사'], function (b) {
  Object.keys(b.conf).forEach(function (k) { if (/^알림 메일 — /.test(k)) { var v = String(b.conf[k]).trim(); if (v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) throw new Error('메일 주소를 확인해 주세요: ' + v); confSet_(k, v, '아침 7시 알림을 받을 메일'); } });
  return { conf: conf_() };
});
act_('sync', EDIT, function () { return sync_(); });

function now_() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm'); }
function norm_(t) { return String(t).replace(/[^가-힣A-Za-z0-9]/g, '').toLowerCase(); }
function checkItem_(it) {
  if (!it.id || !String(it.title || '').trim()) throw new Error('일정 이름을 넣어 주세요.');
  if (!/^\d{4}-\d\d-\d\d$/.test(it.date)) throw new Error('날짜를 확인해 주세요.');
  if (it.end && !(it.end > it.date)) it.end = '';
  if (it.time && !/^\d\d:\d\d$/.test(it.time)) it.time = '';
  if (!it.time || !/^\d\d:\d\d$/.test(it.endTime || '')) it.endTime = '';
}

/* ───────── 교회 구글 캘린더 ───────── */
function cal_() { var id = conf_()[K_CAL]; return id ? CalendarApp.getCalendarById(id) : null; }
function at_(d, t) { return Utilities.parseDate(d + ' ' + (t || '00:00'), TZ, 'yyyy-MM-dd HH:mm'); }
function plus_(d, n) { var p = d.split('-'); return new Date(Date.UTC(+p[0], p[1] - 1, +p[2] + n)).toISOString().slice(0, 10); }
function day_(x) { return Utilities.formatDate(x, TZ, 'yyyy-MM-dd'); }
function eid_(ev) { return ev.getId().replace(/@google\.com$/, ''); }
function find_(c, id) { try { return id ? c.getEventById(id + '@google.com') : null; } catch (e) { return null; } }
function span_(it) {
  if (!it.time) return { all: true, s: at_(it.date), e: at_(plus_(it.end || it.date, 1)) };
  var s = at_(it.date, it.time), e = at_(it.end || it.date, it.endTime || it.time); if (e <= s) e = new Date(s.getTime() + 36e5); return { s: s, e: e };
}
function calPut_(it) {
  if (it.cal === '기존') return '';                     // 캘린더에 이미 있던 일정은 앱이 고치지 않습니다
  try {
    var c = cal_(); if (!c) throw new Error('캘린더를 찾지 못했습니다');
    var ev = find_(c, it.calId);
    if (it.cal !== 'on') { if (ev) ev.deleteEvent(); it.calId = ''; return ''; }
    var p = span_(it), desc = (it.memo ? it.memo + '\n\n' : '') + '목회일정 앱에서 올린 일정입니다.';
    if (!ev) ev = p.all ? c.createAllDayEvent(it.title, p.s, p.e) : c.createEvent(it.title, p.s, p.e);
    else { if (ev.getTitle() !== it.title) ev.setTitle(it.title); if (p.all) ev.setAllDayDates(p.s, p.e); else ev.setTime(p.s, p.e); }
    ev.setDescription(desc); ev.setLocation(it.place || ''); it.calId = eid_(ev); return '';
  } catch (e) { return '앱에는 저장했지만 캘린더에는 올리지 못했습니다. (' + e.message + ')'; }
}
function calDrop_(it) { try { var ev = find_(cal_(), it.calId); if (ev) ev.deleteEvent(); return ''; } catch (e) { return '앱에서는 지웠지만 캘린더에서는 지우지 못했습니다. (' + e.message + ')'; } }
function like_(a, b) { a = norm_(a); b = norm_(b); return a.length > 2 && b.length > 2 && (a === b || (Math.min(a.length, b.length) >= 4 && (a.indexOf(b) > -1 || b.indexOf(a) > -1))); }
function calSame_(it) { var c = cal_(); if (!c) return ''; var ev = c.getEventsForDay(at_(it.date)).filter(function (e) { return like_(e.getTitle(), it.title); })[0]; return ev ? eid_(ev) : ''; }
function view_(ev) {
  var all = ev.isAllDayEvent(), s = all ? ev.getAllDayStartDate() : ev.getStartTime(), e = all ? new Date(ev.getAllDayEndDate().getTime() - 432e5) : ev.getEndTime(), d = day_(s), z = day_(e);
  return { calId: eid_(ev), date: d, end: z > d ? z : '', time: all ? '' : Utilities.formatDate(s, TZ, 'HH:mm'), endTime: all ? '' : Utilities.formatDate(e, TZ, 'HH:mm'), title: ev.getTitle(), place: ev.getLocation() || '' };
}
/* 캘린더에만 있는 일정 (다른 분이 구글 캘린더에 바로 넣은 것) */
function ext_(items) {
  var c = cal_(); if (!c) return []; var mine = {}, byDay = {};
  items.forEach(function (i) { if (i.calId) mine[i.cal === '기존' ? i.calId + i.date : i.calId] = 1; (byDay[i.date] = byDay[i.date] || []).push(i.title); });
  var t = day_(new Date());
  return c.getEvents(at_(plus_(t, -31)), at_(plus_(t, 400))).map(view_).filter(function (v) { return !mine[v.calId] && !mine[v.calId + v.date] && !(byDay[v.date] || []).some(function (x) { return like_(x, v.title); }); });
}
/* 구글 캘린더에서 고친 것을 앱으로 가져오기 */
function autoSync() { locked_(sync_); }
function sync_() {
  var c = cal_(); if (!c) throw new Error('캘린더를 찾지 못했습니다.');
  var items = rows_('일정').filter(function (i) { return i.cal === 'on' && i.calId; }), t = day_(new Date()), from = plus_(t, -31), to = plus_(t, 400), map = {};
  c.getEvents(at_(from), at_(to)).forEach(function (ev) { map[eid_(ev)] = ev; });
  var inRange = items.filter(function (i) { return i.date >= from && i.date < to; }), lost = inRange.filter(function (i) { return !map[i.calId]; }), changed = 0, steps = null;
  if (inRange.length > 5 && lost.length > inRange.length / 2) throw new Error('캘린더에서 일정이 한꺼번에 사라져 맞추기를 멈췄습니다. 캘린더를 확인해 주세요.');
  inRange.forEach(function (i) {
    var ev = map[i.calId]; if (!ev) { ev = find_(c, i.calId); }
    if (!ev) { i.cal = 'off'; i.calId = ''; i.check = '구글 캘린더에서 지워진 일정입니다. 앱에서도 지울지 확인해 주세요.'; put_('일정', i); changed++; return; }
    var v = view_(ev); if (v.date === i.date && v.end === i.end && v.title === i.title && v.time === i.time && (!i.endTime || v.endTime === i.endTime)) return;
    var move = Math.round((at_(v.date) - at_(i.date)) / 864e5);
    ['date', 'end', 'time', 'endTime', 'title'].forEach(function (k) { i[k] = v[k]; }); i.updated = now_(); i.by = '구글 캘린더'; put_('일정', i); changed++;
    if (move) { steps = steps || rows_('준비단계'); steps.forEach(function (s) { if (s.itemId === i.id && !s.done && s.due) { s.due = plus_(s.due, move); put_('준비단계', s); } }); }
  });
  /* 올리기로 했는데 아직 캘린더에 없는 일정 올리기 */
  rows_('일정').filter(function (i) { return i.cal === 'on' && !i.calId && i.date >= t; }).slice(0, 40).forEach(function (i) {
    var same = calSame_(i); if (same) { i.cal = '기존'; i.calId = same; } else if (calPut_(i)) return; put_('일정', i); changed++; Utilities.sleep(120);
  });
  return { changed: changed };
}

/* ───────── 아침 알림 메일 ───────── */
function dailyMail() { mail_(false); }
function mail_(test) {
  var c = conf_(), t = day_(new Date()), mon = Utilities.formatDate(new Date(), TZ, 'u') === '1', items = {}, sent = 0;
  rows_('일정').forEach(function (i) { items[i.id] = i; });
  var steps = rows_('준비단계').filter(function (s) { return !s.done && items[s.itemId]; }), fmt = function (d) { var x = at_(d); return (x.getMonth() + 1) + '/' + x.getDate() + '(' + '일월화수목금토'[x.getDay()] + ')'; };
  ROLES.forEach(function (r) {
    var to = c['알림 메일 — ' + r]; if (!to) return;
    var mine = steps.filter(function (s) { return r === '담임목사' || (s.owner || items[s.itemId].owner) === r; }).sort(function (a, b) { return a.due < b.due ? -1 : 1; });
    var late = mine.filter(function (s) { return s.due < t; }), now = mine.filter(function (s) { return s.due === t; }), soon = mine.filter(function (s) { return s.due > t && s.due <= plus_(t, mon ? 7 : 3); });
    var evs = Object.keys(items).map(function (k) { return items[k]; }).filter(function (i) { return i.type !== 'ref' && i.date >= t && i.date <= plus_(t, mon ? 14 : 7); }).sort(function (a, b) { return a.date < b.date ? -1 : 1; });
    if (!test && !late.length && !now.length && !soon.length && !(mon && evs.length)) return;
    var li = function (s) { var i = items[s.itemId]; return '· ' + fmt(s.due) + ' ' + s.text + ' — ' + i.title + (s.owner || i.owner ? ' [' + (s.owner || i.owner) + ']' : ''); }, L = [];
    if (now.length) L.push('■ 오늘 할 일', now.map(li).join('\n'), ''); if (late.length) L.push('■ 날짜가 지난 할 일', late.slice(0, 15).map(li).join('\n') + (late.length > 15 ? '\n… 그 밖에 ' + (late.length - 15) + '개' : ''), '');
    if (soon.length) L.push('■ 곧 할 일', soon.map(li).join('\n'), ''); if (evs.length) L.push(mon ? '■ 앞으로 2주 일정' : '■ 7일 안의 일정', evs.map(function (i) { return '· ' + fmt(i.date) + (i.time ? ' ' + i.time : '') + ' ' + i.title; }).join('\n'), '');
    if (!L.length) L.push('오늘 알려 드릴 일이 없습니다.', ''); if (c['앱 주소']) L.push('앱 열기: ' + c['앱 주소']);
    MailApp.sendEmail(to, '[목회일정] ' + fmt(t) + (now.length ? ' 오늘 할 일 ' + now.length + '개' : ' 준비 안내') + (late.length ? ' · 지난 일 ' + late.length + '개' : ''), L.join('\n'), { name: '장유중앙교회 목회일정' }); sent++;
  });
  return sent;
}
