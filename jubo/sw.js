/* 장유중앙교회 주보 — 인터넷이 느리거나 끊겨도 바로 열리게 합니다.
 * 화면(index.html)은 저장본으로 바로 열고, 뒤에서 새 판을 받아 다음에 열 때 씁니다. 버전 숫자는 고칠 필요가 없습니다. */
const APP = 'jubo3-app', FONT = 'jubo3-font';
const PAGE = './';
const SHELL = [PAGE, 'manifest.webmanifest', 'icons/icon-192.png', 'icons/gyoin.png', '../shared/install.js', '../jubo-data/latest.json'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(APP).then(c => Promise.all(SHELL.map(u => c.add(new Request(u, { cache: 'no-cache' })).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {      // 예전 주보앱(jjc-jubo-…)의 저장본만 지움. 교회의 다른 앱 저장본은 건드리지 않음
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => /^jjc-jubo-v/.test(k) && /\/jubo\/$/.test(self.registration.scope)).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('message', e => {        // 화면이 알려 준 그림 · 글꼴 중 아직 없는 것만 저장
  const urls = (e.data && e.data.keep || []).filter(u => u.startsWith(self.location.origin + '/') || u.startsWith('https://cdn.jsdelivr.net/'));
  e.waitUntil(Promise.all(urls.map(async u => {
    const c = await caches.open(u.startsWith(self.location.origin) ? APP : FONT);
    if (!(await c.match(u))) await c.add(new Request(u, { mode: 'cors' })).catch(() => {});
  })));
});

const put = (name, key, res) => { if (res.ok) { const copy = res.clone(); caches.open(name).then(c => c.put(key, copy)); } return res; };

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET') return;                                            // 구글 서버 요청(예물 비밀번호 등)은 건드리지 않음

  if (url.host === 'cdn.jsdelivr.net' && url.pathname.includes('pretendard')) { // 글꼴: 한 번 받으면 다시 받지 않음
    e.respondWith(caches.open(FONT).then(c => c.match(req.url)).then(hit => hit || fetch(req).then(r => put(FONT, req.url, r))));
    return;
  }
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {                                               // 화면: 저장본 먼저
    const net = fetch(PAGE, { cache: 'no-cache' }).then(r => put(APP, PAGE, r));
    e.waitUntil(net.catch(() => {}));
    e.respondWith(caches.open(APP).then(c => c.match(PAGE)).then(hit => hit || net));
    return;
  }
  if (url.pathname.includes('/jubo-data/')) {                                  // 주보 내용: 새것 먼저, 끊기면 저장본
    e.respondWith(fetch(req).then(r => put(APP, req.url, r)).catch(() => caches.open(APP).then(c => c.match(req.url)).then(r => r || Response.error())));
    return;
  }
  if (/\/(icons|church)\/|install\.js$|manifest/.test(url.pathname)) {          // 그림 등: 저장본 먼저, 뒤에서 새로 받음
    const net = fetch(req).then(r => put(APP, req.url, r));
    e.waitUntil(net.catch(() => {}));
    e.respondWith(caches.open(APP).then(c => c.match(req.url)).then(hit => hit || net));
  }
});
