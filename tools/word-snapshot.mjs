/*
 * 말씀 자료실 목록 저장본 만들기
 *   node tools/word-snapshot.mjs
 *
 * 앱스 스크립트에 있는 자료 목록(날짜 · 제목 · 본문 · 파일 번호)을 받아 word-data/weeks.json 에 저장합니다.
 * 말씀 자료실(word/)은 이 파일을 먼저 읽기 때문에, 구글 서버가 깨어나기를 기다리지 않고 바로 열립니다.
 * GitHub Actions(.github/workflows/word-data.yml)가 정해진 시간마다 실행합니다. 자료 본문과 비밀번호는 저장하지 않습니다.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const EXEC = 'https://script.google.com/macros/s/AKfycbyHx4unfE1uzOUzl_W2vztrzWnye8OPxsToIOzKjnTGpW0CSI7XYC0kG2qFwCEbmgsr/exec';
const OUT = new URL('../word-data/weeks.json', import.meta.url);

/* 앱스 스크립트가 예전 버전(4)이면 JSON 대신 화면이 오므로, 화면 속에 든 목록을 꺼냅니다. */
function fromPage(text) {
  const m = text.match(/goog\.script\.init\("((?:[^"\\]|\\.)*)"/);
  if (!m) throw new Error('목록을 찾지 못했습니다');
  const plain = m[1].replace(/\\(x[0-9a-f]{2}|u[0-9a-f]{4}|[\s\S])/gi, (_, c) =>
    /^[xu]./i.test(c) ? String.fromCharCode(parseInt(c.slice(1), 16)) : ({ n: '\n', r: '\r', t: '\t', b: '\b', f: '\f' })[c] ?? c);
  const data = JSON.parse(plain).userHtml.match(/id="data">([\s\S]*?)<\/script>/);
  if (!data) throw new Error('화면 속에 목록이 없습니다');
  return JSON.parse(data[1]);
}

const res = await fetch(EXEC + '?api=weeks', { signal: AbortSignal.timeout(40000) });
if (!res.ok) throw new Error('서버 답: ' + res.status);
const text = await res.text();
let weeks;
if (text[0] === '{') { const j = JSON.parse(text); if (!j.ok) throw new Error('서버 답: ' + j.error); weeks = j.weeks; }
else weeks = fromPage(text);
if (!Array.isArray(weeks) || !weeks.length || !weeks.every(w => /^\d{4}-\d{2}-\d{2}$/.test(w.date))) throw new Error('목록이 이상해서 저장하지 않습니다');

const old = await readFile(OUT, 'utf8').then(JSON.parse).catch(() => null);
if (old && JSON.stringify(old.weeks) === JSON.stringify(weeks)) console.log('바뀐 것이 없습니다');
else {
  await mkdir(new URL('.', OUT), { recursive: true });
  await writeFile(OUT, JSON.stringify({ at: Date.now(), weeks }) + '\n');
  console.log(`저장: ${weeks.length}주`);
}
