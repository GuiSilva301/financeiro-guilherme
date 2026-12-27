// Guarda as telas no aparelho para abrir sem internet. Os dados ficam por conta do Firestore.
// O endereço guisilva301.github.io é dividido com outros sites: só mexer em caches com este prefixo.
const PREFIXO = 'financeiro-guilherme-';
const CACHE = PREFIXO + 'v1';
const SDK = 'https://www.gstatic.com/firebasejs/13.5.1/';
const TELAS = ['./', 'config.js', 'manifest.webmanifest', 'icone-192.png', SDK + 'firebase-app.js', SDK + 'firebase-auth.js', SDK + 'firebase-firestore.js'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(TELAS)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith(PREFIXO) && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  const nosso = u.origin === location.origin, fixo = u.href.startsWith(SDK) || /^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname);
  if (e.request.method !== 'GET' || !(nosso || fixo)) return;
  const guarda = r => { if (r.ok) { const c = r.clone(); e.waitUntil(caches.open(CACHE).then(x => x.put(e.request, c))); } return r; };
  // Arquivos do site: rede primeiro, para pegar a versão nova. Bibliotecas: cópia primeiro.
  e.respondWith(nosso
    ? fetch(e.request).then(guarda).catch(async () => (await (await caches.open(CACHE)).match(e.request)) || (e.request.mode === 'navigate' ? (await caches.open(CACHE)).match('./') : Response.error()))
    : caches.open(CACHE).then(c => c.match(e.request)).then(r => r || fetch(e.request).then(guarda)));
});
