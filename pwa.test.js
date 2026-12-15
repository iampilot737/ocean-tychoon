import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

test('Android launcher icons match their declared PNG sizes', () => {
  const manifest = JSON.parse(readFileSync('public/manifest.webmanifest'))
  assert.equal(manifest.orientation, 'landscape')
  assert.equal(manifest.display, 'standalone')
  assert.equal(manifest.display_override[0], 'fullscreen')
  assert.deepEqual(
    manifest.icons.map((i) => i.sizes),
    ['192x192', '512x512'],
  )
  for (const icon of manifest.icons) {
    const png = readFileSync('public' + icon.src)
    assert.equal(png.toString('ascii', 1, 4), 'PNG')
    assert.equal(png.readUInt32BE(16) + 'x' + png.readUInt32BE(20), icon.sizes)
  }
})

test('offline worker caches the release, excludes room data and retires only its own old caches', async () => {
  const events = {},
    origin = 'https://game.example',
    deleted = []
  const files = ['/index.html', '/assets/game.js', '/icon-192.png']
  let stored
  const cache = {
    addAll: (requests) => {
      stored = Array.from(requests, (r) => r.url)
    },
    match: (path) => (stored.includes(origin + path) ? path : null),
  }
  runInNewContext(readFileSync('offline-worker.js', 'utf8'), {
    URL,
    __GAME_FILES__: files,
    __GAME_VERSION__: 'new',
    Request: class extends Request {
      constructor(path, init) {
        super(origin + path, init)
      }
    },
    self: {
      location: { origin },
      clients: { claim() {} },
      addEventListener: (type, handler) => {
        events[type] = handler
      },
    },
    caches: {
      open: async () => cache,
      keys: async () => [
        'other',
        'ocean-tycoon-shell-old',
        'ocean-tycoon-shell-new',
      ],
      delete: (key) => deleted.push(key),
    },
  })
  let task
  for (const phase of ['install', 'activate']) {
    events[phase]({
      waitUntil: (p) => {
        task = p
      },
    })
    await task
  }
  assert.deepEqual(deleted, ['ocean-tycoon-shell-old'])
  assert.deepEqual(
    stored,
    files.map((path) => origin + path),
  )
  function route(path, method = 'GET') {
    let response
    events.fetch({
      request: new Request(new URL(path, origin), { method }),
      respondWith: (value) => {
        response = value
      },
    })
    return response
  }
  assert.equal(await route('/?room=ABC234'), '/index.html')
  assert.equal(await route('/assets/game.js'), '/assets/game.js')
  assert.equal(route('/api/rooms', 'POST'), undefined)
  assert.equal(route('/api/rooms'), undefined)
  assert.equal(route('https://other.example/index.html'), undefined)
})

test('Vercel reports missing database configuration without revealing credentials', async () => {
  const { default: api } = await import('./api/rooms.js')
  const token = process.env.TURSO_AUTH_TOKEN
  try {
    delete process.env.TURSO_AUTH_TOKEN
    const result = await api.fetch(
      new Request('https://game.example/api/rooms', { method: 'POST' }),
    )
    assert.equal(result.status, 503)
    assert.deepEqual(await result.json(), { error: 'setup' })
  } finally {
    if (token !== undefined) process.env.TURSO_AUTH_TOKEN = token
  }
})
