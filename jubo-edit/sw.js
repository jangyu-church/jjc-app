/* 장유중앙교회 주보 제작 — 화면을 기기에 저장해 두고 바로 엽니다.
 * 화면(index.html)은 저장본으로 바로 열고, 뒤에서 새 판을 받아 다음에 열 때 씁니다. 버전 숫자는 고칠 필요가 없습니다. */
const APP = 'juboedit3-app', FONT = 'jubo3-font';
const PAGE = './';
const SHELL = [PAGE, 'manifest.webmanifest', 'icons/icon-192.png', '../shared/install.js', '../shared/church/church-720.avif'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(APP).then(c => Promise.all(SHELL.map(u => c.add(new Request(u, { cache: 'no-cache' })).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {      // 예전 제작앱(jjc-jubo-edit-…)의 저장본만 지움. 교회의 다른 앱 저장본은 건드리지 않음
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => /^jjc-jubo-edit/.test(k) && /\/jubo-edit\/$/.test(self.registration.scope)).map(k => caches.delete(k)))).then(() => self.clients.claim()).then(() => { setTimeout(old_, 300); }));   // 준비가 끝난 뒤에 따로. 여기서 기다리면 새로 여는 화면과 서로 기다리다 멈춤
});

/* 새 판을 스스로 확인하는 화면은 대답을 하고, 대답이 없는 옛 화면만 새로 엽니다(적던 것이 있으면 브라우저가 먼저 묻습니다) */
const old_ = () => self.clients.matchAll({ type: 'window' }).then(cs => cs.filter(c => c.url.startsWith(self.registration.scope)).forEach(c => {
  let n = 0;                                   // 막 열리는 중인 화면은 물음을 놓칠 수 있으므로 여러 번 물음
  const t = setInterval(async () => {
    if (++n > 6) { clearInterval(t); return void (await self.clients.get(c.id) && c.navigate(c.url).catch(() => {})); }
    const m = new MessageChannel(); m.port1.onmessage = () => clearInterval(t); c.postMessage({ hello: 1 }, [m.port2]);
  }, 500);
}));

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
  if (req.method !== 'GET') return;                                            // 구글 서버 요청(불러오기 · 저장)은 건드리지 않음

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
  if (/\/(icons|church)\/|install\.js$|manifest/.test(url.pathname)) {          // 그림 등: 저장본 먼저, 뒤에서 새로 받음
    const net = fetch(req).then(r => put(APP, req.url, r));
    e.waitUntil(net.catch(() => {}));
    e.respondWith(caches.open(APP).then(c => c.match(req.url)).then(hit => hit || net));
  }
});
