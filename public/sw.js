// StateSync Web service worker: keeps the app working offline.

const CACHE_NAME = 'statesync-cache-v2'

// INSTALL: runs once when the service worker is first added.
// We download the app's main files and store them in the cache.
async function precacheApp() {
  const cache = await caches.open(CACHE_NAME)

  // Fetch the page and read it to find the JS/CSS files it uses
  const response = await fetch('/index.html', { cache: 'reload' })
  const html = await response.clone().text()
  const files = [...html.matchAll(/(?:src|href)="(\/[^"]+)"/g)].map((m) => m[1])

  await cache.put('/index.html', response)
  await Promise.all(files.map((file) => cache.add(file).catch(() => {})))
}

self.addEventListener('install', (event) => {
  event.waitUntil(precacheApp())
  self.skipWaiting() // start working right away
})

// ACTIVATE: runs when the service worker takes over.
// We delete old caches from earlier versions.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names.filter((name) => name !== CACHE_NAME).map((name) => caches.delete(name))
        )
      )
      .then(() => self.clients.claim())
  )
})

// FETCH: runs for every request the page makes.
self.addEventListener('fetch', (event) => {
  const request = event.request

  // Only handle normal file requests from our own site
  // (this also leaves Supabase and other websites alone later)
  if (request.method !== 'GET') return
  if (new URL(request.url).origin !== self.location.origin) return

  // Opening the page: try the network first (so updates arrive),
  // and if we're offline use the saved copy.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone()
            caches.open(CACHE_NAME).then((cache) => cache.put('/index.html', copy))
          }
          return response
        })
        .catch(() => caches.match('/index.html'))
    )
    return
  }

  // Everything else (JS, CSS, images): use the saved copy if we have one,
  // otherwise get it from the network and save it for next time.
  event.respondWith(
    caches.match(request, { ignoreVary: true }).then(
      (saved) =>
        saved ||
        fetch(request).then((response) => {
          if (response.ok) {
            const copy = response.clone()
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy))
          }
          return response
        })
    )
  )
})