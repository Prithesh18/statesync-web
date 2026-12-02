// Tells the browser to install our service worker,
// and saves a copy of every file the page is using.

const CACHE_NAME = 'statesync-cache-v2' // must match the name in public/sw.js

// Save every file this page loaded (JS, CSS, images...) into the cache.
// This guarantees the cache always matches the version you are running.
async function cacheLoadedFiles() {
  const cache = await caches.open(CACHE_NAME)

  const urls = performance
    .getEntriesByType('resource')
    .map((entry) => entry.name)
    .filter((url) => url.startsWith(window.location.origin))

  urls.push(`${window.location.origin}/index.html`)

  await Promise.all(urls.map((url) => cache.add(url).catch(() => {})))
}

export function registerServiceWorker() {
  // Only in the production build. During `npm run dev` a service worker
  // would cache half-finished files and confuse you.
  if (!import.meta.env.PROD) return
  if (!('serviceWorker' in navigator)) return

  navigator.serviceWorker
    .register('/sw.js')
    .then(() => console.log('Service worker registered'))
    .catch((error) => console.error('Service worker failed:', error))

  // Once the service worker is ready, cache what this page is using
  navigator.serviceWorker.ready.then(cacheLoadedFiles)
}