// 목회일정 — 화면 파일만 저장해 두고(늘 새것 먼저), 일정 자료는 저장하지 않습니다.
const CACHE = 'jjc-plan-v2';
const SHELL = ['./', 'app.css?v=2', 'config.js?v=1', 'templates.js?v=1', 'planfile.js?v=1', 'local.js?v=2', 'app.js?v=2', 'manifest.webmanifest', 'icons/icon-192.png', '../shared/install.js'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => Promise.all(SHELL.map(u => c.add(u).catch(() => {})))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('jjc-plan') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== self.location.origin) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); } return r; }).catch(() => caches.match(e.request).then(r => r || caches.match('./'))));
});
