import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { handleRoom } from './rooms.js'
import { issueTurn } from './turn.js'
import { syncVoice } from './voice.js'

test('one pair restarts without disturbing a third player or accepting stale signals', () => {
  const a = { id: 'a', voice: crypto.randomUUID() }
  const b = { id: 'b', voice: crypto.randomUUID() }
  const c = { id: 'c', voice: crypto.randomUUID() }
  const room = { crew: [a, b, c] }
  const tick = (p, data) =>
    syncVoice(room, p, { session: p.voice, ...data }, 100)
  const signal = {
    to: b.id,
    session: b.voice,
    sdp: 'v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n',
  }
  tick(a, { signal })
  tick(c, { signal })
  const retry = { to: b.id, session: b.voice, round: 1 }
  tick(a, { retry })
  tick(b, { retry: { to: a.id, session: a.voice, round: 1 } })
  tick(a, { retry, signal })
  assert.deepEqual(a.voiceRounds, { b: 1 })
  assert.deepEqual(b.voiceRounds, { a: 1 })
  assert.ok(b.inbox.c)
  assert.ok(!b.inbox.a)
  tick(a, { signal: { ...signal, round: 1 } })
  tick(b, { received: ['a'] })
  assert.equal(b.inbox.a.round, 1)
  tick(b, { received: ['a'], rounds: { a: 1 } })
  assert.ok(!b.inbox.a)
  tick(a, { session: crypto.randomUUID() })
  assert.ok(!b.voiceRounds.a)
  assert.ok(b.inbox.c)
})

test('TURN requires two active voice seats and a valid session, limits issuance and keeps credentials private', async (t) => {
  const store = new DatabaseSync(':memory:')
  t.after(() => store.close())
  store.exec(
    readFileSync(new URL('../drizzle/0000_rooms.sql', import.meta.url), 'utf8'),
  )
  const db = async (sql, ...args) => store.prepare(sql).get(...args)
  const host = await handleRoom(db, { op: 'create' })
  const code = host.world.code
  const friend = await handleRoom(db, { op: 'join', code })
  const env = { TURN_KEY_ID: 'test-id', TURN_KEY_API_TOKEN: 'test-secret' }
  const auth = { code, token: host.token, session: crypto.randomUUID() }
  const connect = (token, session) =>
    handleRoom(db, { op: 'sync', code, token, voice: { session } })
  let issued = 0
  const cloud = async (url, config) => {
    issued++
    assert.equal(config.headers.Authorization, 'Bearer test-secret')
    assert.ok(url.endsWith('/test-id/credentials/generate-ice-servers'))
    assert.equal(JSON.parse(config.body).ttl, 7200)
    return Response.json({
      iceServers: [
        { urls: ['stun:stun.cloudflare.com:3478'] },
        {
          urls: [
            'turn:turn.cloudflare.com:3478?transport=udp',
            'turns:turn.cloudflare.com:443?transport=tcp',
            'turn:turn.cloudflare.com:53',
          ],
          username: 'test-user',
          credential: 'test-temporary',
        },
      ],
    })
  }
  await connect(host.token, auth.session)
  assert.equal((await issueTurn(db, auth, env, cloud)).error, 'expired')
  const friendSession = crypto.randomUUID()
  await connect(friend.token, friendSession)
  assert.equal((await issueTurn(db, auth, {}, cloud)).error, 'unconfigured')
  assert.equal(
    (await issueTurn(db, { ...auth, token: friend.token }, env, cloud)).error,
    'expired',
  )
  assert.equal(issued, 0)
  const result = await issueTurn(db, auth, env, cloud)
  assert.equal(result.iceServers[0].urls.length, 2)
  assert.equal(result.iceServers[0].credential, 'test-temporary')
  assert.equal(JSON.stringify(result).includes('test-secret'), false)
  assert.equal((await issueTurn(db, auth, env, cloud)).error, 'cooldown')
  assert.equal(issued, 1)
  for (const data of [
    await connect(friend.token, friendSession),
    await db('SELECT data FROM rooms'),
  ])
    assert.doesNotMatch(JSON.stringify(data), /test-temporary|test-secret/)
})
