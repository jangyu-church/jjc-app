/*
 * 모바일 주보 저장본 만들기
 *   node tools/jubo-snapshot.mjs [--all]
 *
 * 구글 서버(Apps Script)에 있는 '공개된' 주보를 받아 jubo-data/ 에 JSON 파일로 저장합니다.
 * 새 주보앱은 이 파일을 먼저 읽기 때문에, 구글 서버가 깨어나기를 기다리지 않고 바로 열립니다.
 *   jubo-data/latest.json        이번 주(가장 최근 공개) 주보
 *   jubo-data/w/2026-12-27.json  주일별 주보
 * GitHub Actions(.github/workflows/jubo-data.yml)가 정해진 시간마다 실행합니다.
 *
 * - 서버에 「주보연결.gs」(doPost)가 있으면 그것으로 받고, 아직 없으면 크롬으로 예전 주보 화면을 열어 받습니다.
 * - 예물 명단 · 감사 제목 · 비밀번호는 절대 저장하지 않습니다(아래 pick 에 적힌 항목만 저장).
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const EXEC = 'https://script.google.com/macros/s/AKfycbzqjjmJ00nQb9GB6emuSM27sxfW-lOm7ha5alIiXjnawtlR9prv9PWx5FwcDv-kAUQ/exec';
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'jubo-data');
const ALL = process.argv.includes('--all');
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const only = (o, keys) => Object.fromEntries(keys.filter(k => o && o[k] !== undefined).map(k => [k, o[k]]));
const CFG = ['church', 'denom', 'est', 'mottoTop', 'motto', 'address', 'tel', 'fax', 'web', 'mapUrl', 'account', 'welcome', 'giftVerse', 'staff', 'missions', 'broadcast', 'times', 'adCats', 'labels', 'off', 'svcTime'];
const WEEK = ['date', 'no', 'title', 'lead', 'am', 'pm', 'wed', 'gh', 'dawn', 'next', 'word', 'live'];

/** 교인에게 공개해도 되는 항목만 골라 담습니다. */
function pick(d, at) {
  return {
    at: at || 0,
    week: { ...only(d.week, WEEK), ads: (d.week.ads || []).filter(a => a && a.t).map(a => ({ c: a.c, t: a.t })) },
    giftsLocked: !!d.giftsLocked,
    vol: only(d.vol, ['ym', 'data', 'car']),
    cfg: only(d.cfg, CFG),
    weeks: (d.weeks || []).filter(w => DATE.test(w.date)).map(w => ({ date: w.date, title: w.title || '' }))
  };
}

/* ── 받는 길 1: 주보연결.gs ── */
async function viaPost(date) {
  const r = await fetch(EXEC, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ d: date }), signal: AbortSignal.timeout(30000) });
  const t = await r.text();
  if (t[0] !== '{') return null;                       // 아직 주보연결.gs 가 없음
  const j = JSON.parse(t);
  if (!j.ok) throw new Error('서버 답: ' + j.error);
  return { d: j.data, at: j.at };
}

/* ── 받는 길 2: 예전 주보 화면을 열어 받기 ── */
let browser;
async function openOld() {
  const need = createRequire(import.meta.url);
  let pw; try { pw = need('playwright-core'); } catch { pw = need('playwright'); }
  browser = await pw.chromium.launch(process.env.CHROME_CHANNEL ? { channel: process.env.CHROME_CHANNEL } : {});
  const page = await browser.newPage();
  await page.route(/\.(woff2?|png|jpe?g)(\?|$)/, r => r.abort());
  await page.goto(EXEC + '?app=1', { timeout: 45000 });
  for (let i = 0; i < 120; i++) {
    for (const f of page.frames()) {
      if (await f.evaluate(() => typeof D === 'object' && !!D && !!D.cfg).catch(() => false)) {
        return date => f.evaluate(x => new Promise((ok, no) => google.script.run.withSuccessHandler(ok).withFailureHandler(e => no(new Error(String(e)))).api_view(x, '', '')), date).then(d => ({ d, at: 0 }));
      }
    }
    await page.waitForTimeout(250);
  }
  throw new Error('예전 주보 화면에서 자료를 찾지 못했습니다');
}

/* 구글 서버가 항목 순서를 매번 다르게 주므로, 이름순으로 맞춰야 '바뀐 것 없음'을 알아봅니다. */
const tidy = v => Array.isArray(v) ? v.map(tidy) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, tidy(v[k])])) : v;

async function save(name, data) {
  const file = join(OUT, name), text = JSON.stringify(tidy(data)) + '\n';
  const old = await readFile(file, 'utf8').catch(() => '');
  if (old === text) return 0;
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, text);
  console.log('저장:', name, Buffer.byteLength(text), 'B');
  return 1;
}

try {
  let get = viaPost, first = await viaPost('');
  if (!first) { console.log('주보연결.gs 가 아직 없어 예전 화면으로 받습니다'); get = await openOld(); first = await get(''); }
  if (!first.d || first.d.empty || !first.d.week) throw new Error('공개된 주보가 없습니다');

  const latest = pick(first.d, first.at);
  if (!DATE.test(latest.week.date)) throw new Error('주보 날짜가 이상합니다: ' + latest.week.date);
  let n = await save('latest.json', latest);
  n += await save(`w/${latest.week.date}.json`, latest);

  // 최근 3주는 늘 다시 받고, 더 지난 주보는 아직 없는 것만 받습니다.
  const rest = [];
  for (const [i, w] of latest.weeks.entries()) {
    if (w.date === latest.week.date) continue;
    if (ALL || i < 3 || !(await readFile(join(OUT, `w/${w.date}.json`)).catch(() => null))) rest.push(w.date);
  }
  for (let i = 0; i < rest.length; i += 4) {
    const got = await Promise.all(rest.slice(i, i + 4).map(d => get(d)));
    // 지난 주보의 '지난 주보 목록'은 자꾸 바뀌므로 비워 둡니다(앱은 latest.json 의 목록을 씁니다).
    for (const g of got) if (g?.d?.week) n += await save(`w/${g.d.week.date}.json`, { ...pick(g.d, g.at), weeks: [] });
  }
  console.log(n ? `바뀐 파일 ${n}개` : '바뀐 것이 없습니다');
} finally {
  await browser?.close();
}
