/* Service worker do app: guarda os arquivos para funcionar sem internet. Gerado no build. */
const VERSAO = '__VERSAO__'
const CACHE = `app-treino-${VERSAO}`
const ARQUIVOS = __ARQUIVOS__

self.addEventListener('install', (evento) => {
  evento.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARQUIVOS)))
  self.skipWaiting()
})

self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    caches
      .keys()
      .then((chaves) => Promise.all(chaves.filter((c) => c.startsWith('app-treino-') && c !== CACHE).map((c) => caches.delete(c))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (evento) => {
  const req = evento.request
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return
  if (req.mode === 'navigate') {
    // página: tenta a rede (para pegar versão nova) e cai no cache sem internet
    evento.respondWith(fetch(req).catch(() => caches.match('./index.html', { ignoreSearch: true })))
    return
  }
  evento.respondWith(
    caches.match(req, { ignoreSearch: true }).then(
      (salvo) =>
        salvo ||
        fetch(req).then((resp) => {
          if (resp.ok) {
            const copia = resp.clone()
            void caches.open(CACHE).then((c) => c.put(req, copia))
          }
          return resp
        }),
    ),
  )
})
