// Versão web instalável (PWA): guarda o jogo no aparelho para abrir sem internet depois da primeira vez.
// Registrado só no navegador (src/main.tsx), nunca no app Android. Os saves ficam no IndexedDB, não aqui.
//  - página (navegação): rede primeiro (pega a versão nova), sem rede usa a cópia guardada;
//  - arquivos do jogo e fotos (mesmo site): cópia guardada primeiro; o que falta vem da rede e é guardado;
//  - outros sites (download do Pacote Ligas Reais no GitHub): não passa por aqui.
const VERSION = new URL(self.location.href).searchParams.get('v') || 'dev';
const CACHE = `fd-web-${VERSION}`;

// na instalação: a página e TODOS os arquivos do jogo (lista precache.json, gerada no build) — abre sem internet desde a
// primeira visita. Se a lista falhar, guarda só a página; o resto é guardado conforme o uso.
self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await c.addAll(['./', './index.html', './manifest.webmanifest', './icons/apple-touch-icon.png', './icons/icon-192.png', './icons/icon-512.png', './favicon.svg']);
    try {
      const files = await (await fetch('./precache.json', { cache: 'no-store' })).json();
      for (let i = 0; i < files.length; i += 20) await c.addAll(files.slice(i, i + 20).map((f) => './' + f));
    } catch { /* sem a lista: guarda conforme o uso */ }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('fd-web-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // v0.9.16: o versao.json (aviso de versão nova, src/ui/atualizacao) vai sempre direto à rede e nunca é guardado
  if (url.pathname.endsWith('/versao.json')) return;
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put('./index.html', copy)); }
          return res;
        })
        .catch(() => caches.match('./index.html').then((r) => r || caches.match('./'))),
    );
    return;
  }
  event.respondWith(
    caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok && res.type === 'basic') { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    })),
  );
});
