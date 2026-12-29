/* 2027년 목회계획서: 한 번 열어 본 뒤에는 인터넷이 끊겨도 열리게 합니다.
 * 화면은 늘 새 것을 먼저 받고(안 되면 저장본), 그림·글꼴은 저장본을 먼저 씁니다. */
const NAME = 'plan2027-2', FONT = /^https:\/\/(fonts\.(googleapis|gstatic)\.com|cdn\.jsdelivr\.net\/gh\/orioncactus)/;
self.addEventListener('install', e => { e.waitUntil(caches.open(NAME).then(c => c.addAll(['./', 'app.css?v=2', 'data.js?v=2', 'scene.js?v=2', 'app.js?v=2', 'img/church-720.webp', 'img/paper.webp', 'img/light.webp', 'img/paper-n.webp', 'img/wax.webp'].concat([...Array(12)].map((_, i) => `img/f${i + 1}.webp`)))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('plan2027-') && x !== NAME).map(x => caches.delete(x)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url); if (r.method !== 'GET' || !(u.href.startsWith(self.registration.scope) || FONT.test(u.href))) return;
  const put = x => { if (x && (x.ok || x.type === 'opaque')) { const y = x.clone(); caches.open(NAME).then(c => c.put(r.mode === 'navigate' ? './' : r, y)); } return x; };
  if (r.mode === 'navigate') e.respondWith(fetch(r).then(put).catch(() => caches.match('./', { cacheName: NAME })));
  else e.respondWith(caches.match(r, { cacheName: NAME }).then(x => x || fetch(r).then(put).catch(e => { if (/img\/church/.test(u.href)) return caches.match('img/church-720.webp', { cacheName: NAME }); throw e; })));
});
