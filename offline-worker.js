// Vite injects the allowlist and a digest of the complete release.
const files = new Set(__GAME_FILES__)
const prefix = 'ocean-tycoon-shell-'
const version = prefix + __GAME_VERSION__

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(version)
      .then((cache) =>
        cache.addAll(
          [...files].map((path) => new Request(path, { cache: 'reload' })),
        ),
      ),
  )
})

// Let the previous worker finish serving open games before retiring its assets.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys()
      await Promise.all(
        names
          .filter((name) => name.startsWith(prefix) && name !== version)
          .map((name) => caches.delete(name)),
      )
      await self.clients.claim()
    })(),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  // Keep invitation codes in the address bar only. Never store API replies.
  const path = url.pathname === '/' ? '/index.html' : url.pathname
  if (!files.has(path)) return
  event.respondWith(
    (async () => {
      const cache = await caches.open(version)
      return (await cache.match(path)) || fetch(request)
    })(),
  )
})
