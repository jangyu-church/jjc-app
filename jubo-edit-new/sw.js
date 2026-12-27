/* 시험 주소에서 쓰던 저장본을 치우고 스스로 물러납니다. 그 뒤로는 index.html 이 정식 주소(jubo-edit/)로 보냅니다. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  const c = await caches.open('juboedit3-app');
  for (const r of await c.keys()) if (r.url.includes('/jubo-edit-new/')) await c.delete(r);
  await self.registration.unregister();
  for (const w of await self.clients.matchAll({ type: 'window' })) w.navigate(w.url).catch(() => {});
})()));
