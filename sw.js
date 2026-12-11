/* Service worker do app: guarda os arquivos para funcionar sem internet. Gerado no build. */
const VERSAO = '1bb5f5b04f'
const CACHE = `app-treino-${VERSAO}`
const ARQUIVOS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./favicon.svg",
  "./icon-192.png",
  "./icon-512.png",
  "./icon-maskable-512.png",
  "./apple-touch-icon.png",
  "./assets/index-YMbwHi0W.js",
  "./assets/EditarTreino-CmigbufS.js",
  "./assets/Evolucao-DmwJs2MD.js",
  "./assets/Graficos-BupwzLmM.js",
  "./assets/Historico-CU_0oKnn.js",
  "./assets/Mais-Bf7yFWlc.js",
  "./assets/index-D9ir1DDg.css"
]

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
