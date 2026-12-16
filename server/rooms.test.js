import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { serve } from './http.js'
import { rewardShares } from '../raids.js'

async function room(t, battle = false) {
  t.mock.timers.enable({ apis: ['Date'], now: 1000000 })
  const db = new DatabaseSync(':memory:')
  db.exec(
    readFileSync(new URL('../drizzle/0000_rooms.sql', import.meta.url), 'utf8'),
  )
  t.after(() => db.close())
  async function post(payload) {
    const req = new Request('https://game.test/api/rooms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    const response = await serve(req, async (sql, ...args) =>
      db.prepare(sql).get(...args),
    )
    assert.equal(response.status, 200)
    return response.json()
  }
  const host = await post({ op: 'create', battle })
  const code = host.world.code
  const join = () => post({ op: 'join', code })
  const sync = (p, command, pose) =>
    post({ op: 'sync', code, token: p.token, command, pose })
  const leave = (p) => post({ op: 'leave', code, token: p.token })
  return { post, host, join, sync, leave, code, db }
}

test('room codes, racing joins, privacy, departure, replacement and expiry', async (t) => {
  const { host, join, leave, sync, code, post } = await room(t)
  assert.match(code, /^[A-Z2-9]{6}$/)
  const clients = await Promise.all([join(), join(), join(), join()])
  assert.equal(clients.filter((v) => v.error === 'full').length, 1)
  const state = await sync(host)
  assert.equal(new Set(state.crew.map((p) => p.slot)).size, 4)
  assert.ok(!JSON.stringify(state).includes(host.token))
  assert.equal((await post({ op: 'sync', code })).error, 'expired')
  await leave(host)
  assert.equal((await join()).crew.length, 4)
  assert.equal((await sync(host)).error, 'expired')
  t.mock.timers.tick(61000)
  assert.equal((await join()).error, 'missing')
})

test('crew can see armour, names, movement, fishing lines and updates to the same raft', async (t) => {
  const { host, join, sync } = await room(t)
  const friend = await join()
  await sync(
    host,
    { seq: 1, type: 'build', x: 1, z: 5 },
    {
      name: 'Sailor',
      armour: true,
      hp: 100,
      x: 1,
      z: 2,
      tool: 'rod',
      line: [1, 0, 9],
    },
  )
  const snapshot = await sync(friend)
  assert.equal(snapshot.crew[0].armour, true)
  assert.equal(snapshot.crew[0].name, 'Sailor')
  assert.equal(snapshot.crew[0].x, 1)
  assert.deepEqual(snapshot.crew[0].line, [1, 0, 9])
  assert.deepEqual(snapshot.world.tiles, [{ x: 1, z: 5 }])
  assert.equal(
    (await sync(friend, { seq: 1, type: 'build', x: 1, z: 5 })).result,
    false,
  )
  await sync(host, { seq: 2, type: 'upgrade', level: 1 })
  assert.equal((await join()).world.level, 2)
})

test('a contested haul is awarded only once, even if a response is retried', async (t) => {
  const { host, join, sync } = await room(t)
  const friend = await join()
  const haul = {
    seq: 1,
    type: 'loot',
    items: [
      [0, 0],
      [2, 0],
      [2, 0],
    ],
  }
  const [a, b] = await Promise.all([sync(host, haul), sync(friend, haul)])
  assert.deepEqual([...a.result, ...b.result], [0, 2])
  const again = await sync(host, haul)
  assert.equal(again.world.generations[2], 1)
  assert.deepEqual(again.result, a.result)
})

test('shared cooking delivers one meal to its cook and a purifier can only be emptied once', async (t) => {
  const { host, join, sync } = await room(t)
  const friend = await join()
  const fire = { x: -1, z: 3 }
  const water = { x: 1, z: 1 }
  await sync(host, { seq: 1, type: 'place', id: 'fire', ...fire })
  await sync(host, { seq: 2, type: 'place', id: 'water', ...water })
  assert.ok((await sync(friend, { seq: 1, type: 'cook', ...fire })).result)
  assert.equal(
    (await sync(host, { seq: 3, type: 'cook', ...fire })).result,
    false,
  )
  t.mock.timers.tick(5999)
  assert.equal((await sync(host)).crew[1].meals, 0)
  t.mock.timers.tick(1)
  assert.deepEqual(
    (await sync(friend)).crew.map((p) => p.meals),
    [0, 1],
  )
  t.mock.timers.tick(24000)
  assert.equal((await sync(host, { seq: 4, type: 'take', ...water })).result, 1)
  assert.equal(
    (await sync(friend, { seq: 2, type: 'take', ...water })).result,
    false,
  )
  assert.deepEqual(
    (await sync(host)).crew.map((p) => p.meals),
    [0, 1],
  )
})

test('a shared shark targets swimmers only and accounts for their armour', async (t) => {
  const { host, join, sync } = await room(t)
  const friend = await join()
  let damage = 0
  for (let n = 0; n < 60 && !damage; n++) {
    t.mock.timers.tick(200)
    damage = (
      await sync(friend, null, {
        swimming: true,
        armour: true,
        x: 0,
        z: 5,
        hp: 100,
      })
    ).crew[1].damage
  }
  assert.equal(damage, 10)
  await sync(friend, null, { swimming: false, x: 0, z: 3, hp: 90 })
  t.mock.timers.tick(8000)
  assert.deepEqual(
    (await sync(host)).crew.map((p) => p.damage),
    [0, 10],
  )
})

test('last player leaves and the same room restores its deck, upgrade and stations days later', async (t) => {
  const { host, sync, leave, join, post } = await room(t)
  await sync(host, { seq: 1, type: 'build', x: 1, z: 5 })
  await sync(host, {
    seq: 2,
    type: 'place',
    x: 1,
    z: 5,
    id: 'water',
    rotation: 1,
  })
  await sync(host, { seq: 3, type: 'upgrade', level: 1 })
  t.mock.timers.tick(35000)
  await leave(host)
  t.mock.timers.tick(86400000 * 4)
  await post({ op: 'create' })
  const back = await join()
  assert.deepEqual(back.world.tiles, [{ x: 1, z: 5 }])
  assert.equal(back.world.stations[0].id, 'water')
  assert.equal(back.world.stations[0].stock, 1)
  assert.equal(back.world.level, 2)
  assert.equal(back.crew.length, 1)
  assert.equal((await sync(host)).error, 'expired')
  t.mock.timers.tick(80000)
  assert.equal((await join()).world.level, 2)
})

test('a newly chosen multiplayer slot can reopen before the first build', async (t) => {
  const { post, leave } = await room(t)
  const game = await post({ op: 'create', persistent: true })
  const code = game.world.code
  await post({ op: 'leave', code, token: game.token })
  t.mock.timers.tick(86400000)
  await post({ op: 'create' })
  assert.equal((await post({ op: 'join', code })).world.code, code)
})

test('upper and lower buildings sync, a contested chest pays once and a reopened room keeps the rest', async (t) => {
  const { host, join, sync, leave } = await room(t)
  const friend = await join()
  const spot = { x: 1, z: 1 }
  let seq = 0
  const act = (a) => sync(host, { ...spot, ...a, seq: ++seq })
  const place = (id, opts = {}) => act({ type: 'place', id, ...opts })
  assert.equal((await place('floor', { x: -3 })).result, true)
  assert.equal(
    (await place('window', { x: -3, upper: true, rotation: 0 })).result,
    true,
  )
  assert.equal((await place('floor', { x: -3 })).result, false)
  assert.equal((await place('beam', { z: 3 })).result, true)
  assert.equal((await place('door')).result, true)
  assert.equal((await place('floor')).result, true)
  assert.equal((await place('chest', { upper: true })).result, true)
  assert.equal(
    (await place('stairs', { x: -1, z: 3, rotation: Math.PI / 2 })).result,
    true,
  )
  assert.equal((await act({ type: 'door', open: true })).result, true)
  const transfer = { ...spot, type: 'transfer', upper: true, item: 3, delta: 3 }
  assert.equal((await act(transfer)).result, true)
  const take = { ...transfer, delta: -2 }
  const results = await Promise.all([
    act(take),
    sync(friend, { ...take, seq: 1 }),
  ])
  assert.equal(results.filter((r) => r.result).length, 1)
  await sync(friend, { ...take, seq: 1 })
  await leave(host)
  await leave(friend)
  t.mock.timers.tick(86400000)
  const { world } = await join()
  assert.equal(world.stations.length, 7)
  assert.equal(world.stations.find((s) => s.id === 'window').upper, true)
  assert.equal(world.stations.find((s) => s.id === 'chest').contents[3], 1)
  assert.equal(world.stations.find((s) => s.id === 'door').open, true)
})
test('nets only catch on contact, reserve loot once and require manual pickup before removal', async (t) => {
  const { host, join, sync } = await room(t)
  const friend = await join()
  const pos = { x: -1, z: 3 }
  let seq = 0
  const act = async (a) =>
    (await sync(host, { ...pos, ...a, seq: ++seq })).result
  assert.equal(await act({ type: 'place', id: 'net', rotation: 0 }), true)
  assert.equal(await act({ type: 'catchNet', i: 0, g: 0 }), false)
  assert.equal(await act({ type: 'catchNet', i: 13, g: 0 }), true)
  assert.equal(await act({ type: 'catchNet', i: 13, g: 0 }), false)
  assert.deepEqual(await act({ type: 'loot', items: [[13, 0]] }), [])
  assert.equal(await act({ type: 'remove', id: 'net' }), false)
  assert.deepEqual(
    (await sync(friend, { type: 'emptyNet', ...pos, seq: 1 })).result,
    [3],
  )
  assert.deepEqual(await act({ type: 'emptyNet' }), [])
  assert.equal(await act({ type: 'remove', id: 'net' }), true)
  assert.equal((await sync(friend)).world.stations.length, 0)
})
test('friendly fire checks direction, cooldown, armour and paused players', async (t) => {
  const { host, join, sync } = await room(t)
  const b = await join()
  const pose = { x: 0, y: 2, z: 0, hp: 100, tool: 'sword', yaw: 0 }
  const strike = async (seq) =>
    (await sync(host, { type: 'swing', seq }, pose)).result
  const other = { ...pose, z: -2 }
  await sync(b, null, other)
  assert.equal(await strike(1), 20)
  assert.equal(await strike(2), false)
  t.mock.timers.tick(800)
  await sync(b, null, { ...other, armour: true })
  assert.equal(await strike(3), 10)
  for (const [i, change] of [
    { away: true },
    { z: 2 },
    { z: -4 },
    { hp: 0 },
  ].entries()) {
    t.mock.timers.tick(800)
    await sync(b, null, { ...other, ...change })
    assert.equal(await strike(i + 4), false)
  }
  assert.equal((await sync(b)).crew[1].friendly, 30)
})

test('one active raid per room, defence, retries, individual payouts and rejoining', async (t) => {
  const { host, sync, join, leave } = await room(t)
  const ally = await join()
  const pose = { x: 0, z: 1.65, y: 2.16, hp: 100, yaw: Math.PI, tool: 'sword' }
  const tick = async (ms, p = host, extra = {}) => {
    t.mock.timers.tick(ms)
    return sync(p, null, { ...pose, ...extra })
  }
  await sync(host, { type: 'upgrade', seq: 1, level: 1 })
  await tick(10000, host, { away: true })
  assert.equal((await tick(10000)).world.raids.clock, 0)
  for (let n = 0; n < 285; n++) await tick(2000)
  assert.equal((await sync(host)).world.raids.clock, 570)
  await leave(ally)
  await leave(host)
  t.mock.timers.tick(86400000)
  const a = await join(),
    b = await join()
  assert.equal(a.world.raids.clock, 570)
  await tick(0, a)
  for (let i = 0; i < 30; i++) {
    await tick(1000, a)
    await tick(0, b)
  }
  const landing = await tick(0, a)
  assert.equal(landing.world.raids.foes.length, 3)
  assert.deepEqual((await sync(b)).world.raids, landing.world.raids)
  for (let i = 0; i < 5; i++) {
    await tick(1000, a)
    await tick(0, b)
  }
  const victims = (await sync(a)).crew
  assert.ok(victims.every((x) => x.raidDamage > 0))
  const attack = async (seq, foe) =>
    sync(
      a,
      { type: 'defend', seq },
      { ...pose, yaw: Math.atan2(-foe.x, pose.z - foe.z) },
    )
  const state = await sync(b)
  const first = state.world.raids.foes[0]
  const hit = await attack(1, first)
  assert.equal(hit.result, 20)
  assert.deepEqual((await attack(1, first)).world.raids, hit.world.raids)
  assert.equal((await attack(2, first)).result, false)
  let result
  for (let seq = 3; seq <= 7; seq++) {
    const next = await tick(800, b)
    result = await attack(seq, next.world.raids.foes[0])
    assert.equal(result.result, 20)
  }
  assert.equal(result.world.raids.result, 'won')
  assert.deepEqual(
    result.crew.map((p) => p.raidWins),
    [1, 1],
  )
  assert.equal(
    result.crew.some((p) => p.friendly),
    false,
  )
  assert.deepEqual(
    (await attack(7, first)).crew.map((p) => p.raidWins),
    [1, 1],
  )
  const late = await join()
  assert.equal(late.crew[2].raidWins, undefined)
})

test('crew shares one boss, even after leaving, and retries cannot pay twice', async (t) => {
  const { host, join, sync, leave, code, db } = await room(t)
  const mate = await join()
  const pose = {
    x: 0,
    z: 1.65,
    y: 2.16,
    hp: 100,
    armour: true,
    yaw: Math.PI,
    tool: 'sword',
  }
  await sync(host, { type: 'upgrade', seq: 1, level: 1 }, pose)
  await sync(mate, null, pose)
  db.prepare(
    "UPDATE rooms SET data=json_set(data,'$.raids.number',4,'$.raids.clock',599.5),version=version+1 WHERE code=?",
  ).run(code)
  async function tick(a, b, ms = 1000) {
    t.mock.timers.tick(ms)
    await sync(a, null, pose)
    return sync(b, null, pose)
  }
  for (let i = 0; i < 6; i++) await tick(host, mate)
  const defend = async (a, b, seq) => {
    const state = await tick(a, b, 800)
    const foe = state.world.raids.foes[0]
    const result = await sync(
      a,
      { type: 'defend', seq },
      { ...pose, yaw: Math.atan2(-foe.x, pose.z - foe.z) },
    )
    assert.ok(result.result > 0)
    return result
  }
  for (let seq = 2; seq <= 10; seq++) await defend(host, mate, seq)
  const state = await sync(mate)
  assert.deepEqual(state.crew.map(rewardShares), [0, 0])
  assert.equal(state.world.raids.foes[0].boss, true)
  assert.equal(state.world.raids.foes[0].hp, 112)
  await leave(mate)
  await leave(host)
  t.mock.timers.tick(3600000)
  const a = await join(),
    b = await join()
  assert.deepEqual(a.world.raids, state.world.raids)
  for (let i = 0; i < 5; i++) await tick(a, b)
  const idle = await join()
  for (let seq = 1; seq <= 5; seq++) await defend(a, b, seq)
  assert.equal((await sync(b)).world.raids.foes[0].hp, 12)
  const result = await defend(a, b, 6)
  assert.equal(result.world.raids.result, 'won')
  assert.deepEqual(result.crew.map(rewardShares), [2, 2, 0])
  const retry = await sync(a, { type: 'defend', seq: 6 }, pose)
  assert.deepEqual(retry.crew.map(rewardShares), [2, 2, 0])
  assert.deepEqual((await sync(idle)).crew.map(rewardShares), [2, 2, 0])
  assert.deepEqual((await join()).crew.map(rewardShares), [2, 2, 0, 0])
})

test('crew flights persist, reject unsupported removals and isolate storage at different heights', async (t) => {
  const { host, join, sync, leave } = await room(t)
  const friend = await join()
  let seq = 0
  const act = (cmd) => sync(host, { ...cmd, seq: ++seq })
  const beam = { type: 'place', id: 'beam', x: -1, z: 3 }
  const chest = { type: 'place', id: 'chest', x: 3, z: 3 }
  const flight = {
    type: 'place',
    id: 'stairs',
    x: 1,
    z: 3,
    rotation: Math.PI / 2,
    deck: 1,
    landing: true,
  }
  const next = { ...flight, x: 3, z: 1, rotation: Math.PI, deck: 2 }
  assert.equal((await act(flight)).result, false)
  assert.equal((await act(beam)).result, true)
  assert.equal(
    (await act({ type: 'place', id: 'stairs', x: -1, z: 1, rotation: 0 }))
      .result,
    true,
  )
  assert.equal((await act(chest)).result, true)
  assert.equal((await act(flight)).result, true)
  const landing = { x: 3, z: 3, y: 2.16 + 2 * 2.65, hp: 100 }
  assert.equal((await sync(friend, { ...next, seq: 1 }, landing)).result, true)
  assert.equal((await act({ ...flight, type: 'remove' })).result, false)
  assert.equal((await act({ ...chest, deck: 2 })).result, true)
  assert.equal(
    (await act({ ...chest, deck: 2, type: 'transfer', item: 3, delta: 4 }))
      .result,
    true,
  )
  assert.equal(
    (await act({ ...chest, type: 'transfer', item: 3, delta: -1 })).result,
    false,
  )
  await leave(host)
  await leave(friend)
  t.mock.timers.tick(86400000)
  const back = await join()
  assert.equal(back.world.stations.at(-1).contents[3], 4)
  assert.equal(back.world.stations.filter((s) => s.landing).length, 2)
  assert.equal(
    (await sync(back, { ...next, seq: 1, type: 'remove' })).result,
    true,
  )
  assert.equal(
    (await sync(back, { ...flight, seq: 2, type: 'remove' })).result,
    false,
  )
})

test('retired structures refund once and cannot be attached again', async (t) => {
  const { host, db, sync, join } = await room(t)
  const b = await join()
  db.exec(
    'UPDATE rooms SET data=json_set(data,\'$.shark.load\',json(\'{"id":"beam"}\'),\'$.crew[0].load\',json(\'{"id":"door"}\'))',
  )
  const cmd = { seq: 1, type: 'recoverBuilds' }
  assert.equal((await sync(host, cmd)).result.length, 2)
  assert.deepEqual((await sync(b, cmd)).result, [])
  assert.deepEqual((await sync(host, { ...cmd, seq: 2 })).result, [])
  assert.equal(
    (await sync(host, { seq: 3, type: 'attach', carrier: 'self', id: 'door' }))
      .result,
    false,
  )
})
test('retired travel actions are unavailable', async (t) => {
  const { host, sync } = await room(t)
  assert.equal(
    (await sync(host, { type: 'gather', seq: 1, index: 1 })).result,
    false,
  )
  assert.equal(
    (
      await sync(
        host,
        { type: 'place', id: 'rocket', seq: 2, x: 1, z: 1 },
        { x: 0, z: 1, hp: 100 },
      )
    ).result,
    false,
  )
})

test('a dolphin can only deliver nearby loot once across the crew', async (t) => {
  const { host, join, sync } = await room(t)
  const guest = await join()
  const cmd = { type: 'dolphin', i: 21, g: 0, seq: 1 }
  assert.equal((await sync(host, cmd)).result, false)
  t.mock.timers.tick(2800)
  assert.equal((await sync(host, { ...cmd, seq: 2 })).result, true)
  assert.equal((await sync(guest, cmd)).result, false)
  assert.deepEqual(
    (await sync(guest, { type: 'loot', items: [[21, 0]], seq: 2 })).result,
    [],
  )
})

test('four battle seats have separate rafts, locked kits, no late joins and one winner', async (t) => {
  const { host, join, sync, leave } = await room(t, true)
  const players = [host, await join(), await join(), await join()]
  const crew = players[3].crew
  assert.equal(new Set(crew.map((q) => [q.x, q.z].join())).size, 4)
  for (const q of crew)
    assert.deepEqual(
      [q.armour, q.arrows, q.bow, q.sword, q.bandages, q.hp],
      [true, 20, 1, 1, 2, 100],
    )
  for (const p of players) await sync(p, { type: 'ready', seq: 1 })
  assert.equal((await join()).error, 'started')
  assert.equal((await sync(host, { type: 'attack', seq: 2 })).result, false)
  t.mock.timers.tick(3001)
  let seq = 3
  const shoot = () =>
    sync(
      host,
      { type: 'attack', seq: seq++ },
      {
        x: 0,
        z: 9,
        y: 2.16,
        tool: 'bow',
        yaw: 0,
        pitch: 0,
        hp: 1,
        name: 'Coral',
      },
    )
  assert.equal((await shoot()).result, 25)
  const healed = await sync(players[1], { type: 'heal', seq: 2 })
  assert.equal(healed.crew[1].hp, 100)
  assert.equal(healed.crew[1].bandages, 1)
  for (let i = 0; i < 4; i++) {
    t.mock.timers.tick(900)
    await shoot()
  }
  const dead = await sync(players[1], { type: 'heal', seq: 3 }, { hp: 100 })
  assert.equal(dead.result, false)
  assert.equal(dead.crew[1].hp, 0)
  assert.equal(dead.crew[0].hp, 100)
  assert.equal(dead.crew[0].arrows, 15)
  assert.ok(!dead.world.battle.finished)
  await leave(players[2])
  await leave(players[3])
  assert.equal((await sync(host)).world.battle.winner, host.id)
})
test('battle salvage, crafting, melee and retries are resolved once per action', async (t) => {
  const { host, join, sync } = await room(t, true),
    other = await join()
  for (const p of [host, other]) await sync(p, { type: 'ready', seq: 1 })
  t.mock.timers.tick(3001)
  for (let seq = 2; seq <= 4; seq++) {
    const cmd = { type: 'fetch', seq }
    assert.equal((await sync(host, cmd)).result, true)
    assert.equal((await sync(host, cmd)).crew[0].wood, 2 * (seq - 1))
    t.mock.timers.tick(1000)
  }
  assert.equal(
    (await sync(host, { type: 'craft', item: 'sword', seq: 5 })).result,
    true,
  )
  const pose = { tool: 'sword', x: 0, z: 9, y: 2.16, yaw: 0 }
  assert.equal(
    (await sync(host, { type: 'attack', seq: 6 }, pose)).result,
    'miss',
  )
  t.mock.timers.tick(2000)
  assert.equal(
    (await sync(host, { type: 'attack', seq: 7 }, { ...pose, z: -7 })).result,
    50,
  )
  t.mock.timers.tick(650)
  const won = await sync(host, { type: 'attack', seq: 8 }, { ...pose, z: -7 })
  assert.equal(won.world.battle.winner, host.id)
  assert.equal(won.crew[0].arrows, 20)
})

test('a crewmate sees new hatchlings and a replacement seat starts empty', async (t) => {
  const { host, join, sync, leave } = await room(t)
  const friend = await join()
  const see = async () =>
    (await sync(friend)).crew.find((p) => p.id === host.id)
  await sync(host, null, { hp: 100, petMask: 1 })
  assert.equal((await see()).petMask, 1)
  await sync(host, null, { hp: 100, petMask: 7 })
  assert.equal((await see()).petMask, 7)
  await sync(host, null, { hp: 100, petMask: 99 })
  assert.equal((await see()).petMask, 0)
  await sync(host, null, { hp: 100, petMask: 4 })
  await leave(host)
  assert.equal(await see(), undefined)
  const next = await join()
  assert.equal(next.crew.find((p) => p.id === next.id).petMask, 0)
})

test('voice offers are private, acknowledged and cleared after leaving voice', async (t) => {
  const { host, join, post, code } = await room(t)
  const friend = await join(),
    observer = await join()
  const session = crypto.randomUUID(),
    other = crypto.randomUUID()
  const tick = (p, voice) => post({ op: 'sync', code, token: p.token, voice })
  const signal = {
    to: friend.id,
    session: other,
    sdp: 'v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n',
  }
  await tick(friend, { session: other })
  await tick(host, { session, signal })
  const outside = await tick(observer)
  assert.equal(JSON.stringify(outside).includes('m=audio'), false)
  const { signals } = await tick(friend, { session: other })
  assert.equal(signals.length, 1)
  assert.equal(signals[0].from, host.id)
  assert.equal(signals[0].sdp, signal.sdp)
  assert.deepEqual(
    (await tick(friend, { session: other, received: [host.id] })).signals,
    [],
  )
  await tick(host, { session, signal })
  await tick(host)
  assert.deepEqual((await tick(friend, { session: other })).signals, [])
  await tick(host, {
    session,
    signal: { ...signal, sdp: signal.sdp + 'm=video 9\r\n' },
  })
  assert.deepEqual((await tick(friend, { session: other })).signals, [])
})

test('co-op bow shot is shared, respects armour and cannot hit twice on retry', async (t) => {
  const { host, join, sync } = await room(t)
  const other = await join()
  await sync(other, null, { x: 0, y: 2.16, z: -3, hp: 100, armour: true })
  const pose = { x: 0, y: 2.16, z: 3, yaw: 0, pitch: 0, tool: 'bow', hp: 100 }
  const command = { type: 'shoot', seq: 1 }
  assert.equal((await sync(host, command, pose)).result, 10)
  await sync(host, command, pose)
  const { crew } = await sync(other)
  assert.equal(crew.find((p) => p.id === other.id).friendly, 10)
  assert.equal(crew.find((p) => p.id === host.id).arrow.tz, -3)
})

test('battle tournament needs three round wins, including a 2–2 decider', async (t) => {
  const { host, join, sync } = await room(t, true)
  const players = [host, await join()]
  const seq = [1, 1]
  const wins = [0, 0]
  for (const p of players) await sync(p, { type: 'ready', seq: 1 })
  for (let round = 1; round <= 5; round++) {
    const i = round % 2
    const shooter = players[i]
    const pose = {
      x: 0,
      y: 2.16,
      z: i ? -9 : 9,
      yaw: i ? Math.PI : 0,
      tool: 'bow',
      round,
      name: i ? 'Blue' : 'Green',
    }
    const start = await sync(shooter)
    assert.equal(start.world.battle.round, round)
    assert.equal(start.world.battle.nextAt || 0, 0)
    assert.ok(!start.world.battle.winner)
    assert.deepEqual(
      start.crew.map((q) => q.wins),
      wins,
    )
    for (const q of start.crew) {
      assert.deepEqual(
        [q.hp, q.arrows, q.bandages, q.wood, q.scrap, q.shot],
        [100, 20, 2, 0, 0, null],
      )
      assert.equal(q.z, q.slot ? -9 : 9)
    }
    assert.ok(start.world.battle.until.every((v) => v === 0))
    const act = (type, n = round) =>
      sync(shooter, { type, round: n, seq: ++seq[i] }, pose)
    assert.equal((await act('attack')).result, false)
    t.mock.timers.tick(3001)
    assert.equal((await act('attack', round - 1)).result, false)
    assert.equal((await act('fetch')).result, true)
    for (let hit = 0; hit < 4; hit++) {
      t.mock.timers.tick(900)
      assert.equal((await act('attack')).result, 25)
    }
    wins[i]++
    const state = await sync(
      shooter,
      { type: 'attack', round, seq: seq[i] },
      pose,
    )
    assert.equal(state.result, 25)
    assert.equal(state.world.battle.winner, shooter.id)
    assert.equal(!!state.world.battle.finished, round === 5)
    assert.deepEqual(
      state.crew.map((q) => q.wins),
      wins,
    )
    assert.equal((await act('attack')).result, false)
    const other = await sync(players[1 - i])
    assert.deepEqual(other.world.battle, state.world.battle)
    assert.deepEqual(
      other.crew.map((q) => q.wins),
      wins,
    )
    assert.equal((await join()).error, 'started')
    t.mock.timers.tick(4000)
  }
  const final = await sync(host)
  assert.deepEqual(
    final.crew.map((q) => q.wins),
    [2, 3],
  )
  assert.equal(final.world.battle.name, 'Blue')
  assert.ok(final.world.battle.finished)
  assert.ok(!final.world.battle.nextAt)
})

test('a lone battle player cannot earn three wins by waiting after a disconnect', async (t) => {
  const { host, join, sync } = await room(t, true)
  const guest = await join()
  for (const p of [host, guest]) await sync(p, { type: 'ready', seq: 1 })
  t.mock.timers.tick(10000)
  await sync(host)
  t.mock.timers.tick(5001)
  const stopped = await sync(host)
  assert.ok(stopped.world.battle.finished)
  assert.ok(stopped.world.battle.cancelled)
  assert.ok(!stopped.world.battle.winner)
  assert.equal(stopped.crew[0].wins, 0)
})

test('crew members can weld, swing, reconnect and release a shared beam', async (t) => {
  const { host, join, sync, leave } = await room(t)
  const friend = await join()
  const door = { x: 1, z: 1 }
  const beam = { id: 'beam', x: 3, z: 1 }
  const weld = { type: 'weld', ...beam, door, attach: true }
  await sync(host, { type: 'place', ...beam, seq: 1 })
  await sync(host, { type: 'place', id: 'door', ...door, seq: 2 })
  assert.equal(
    (await sync(host, { ...weld, door: null, seq: 3 })).result,
    false,
  )
  assert.equal((await sync(host, { ...weld, seq: 4 })).result, true)
  assert.equal((await sync(host, { ...weld, seq: 4 })).result, true)
  assert.deepEqual((await sync(friend)).world.stations[0].weld, door)
  assert.ok(
    (await sync(friend, { type: 'door', ...door, open: true, seq: 1 })).result,
  )
  assert.equal(
    (await sync(host, { ...weld, attach: false, seq: 5 })).result,
    false,
  )
  await leave(host)
  await leave(friend)
  const back = await join()
  assert.deepEqual(back.world.stations[0].weld, door)
  assert.equal(back.world.stations[1].open, true)
  await sync(back, { type: 'door', ...door, open: false, seq: 1 })
  assert.ok((await sync(back, { ...weld, attach: false, seq: 2 })).result)
  assert.equal((await sync(back)).world.stations[0].weld, undefined)
  await sync(back, { ...weld, seq: 3 })
  const removed = await sync(back, {
    type: 'remove',
    ...door,
    id: 'door',
    seq: 4,
  })
  assert.equal(removed.world.stations.length, 1)
  assert.equal(removed.world.stations[0].weld, undefined)
})
