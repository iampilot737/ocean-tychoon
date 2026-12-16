import { deleteRoomSave, writePlayer, readPlayer } from './saves.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { Deck } from './deck.js'
import {
  deleteSolo,
  removedSolo,
  readSolo,
  writeSolo,
  rememberRoom,
  readRoom,
} from './saves.js'
const store = new Map()
globalThis.localStorage = {
  getItem: (k) => store.get(k) ?? null,
  setItem: (k, v) => store.set(k, v),
  removeItem: (k) => store.delete(k),
}
function run() {
  const grid = new Deck()
  const bag = Array(14).fill(10)
  bag[0] = bag[8] = null
  return {
    grid,
    stations: [],
    level: 1,
    bag,
    stats: [88, 50, 75, 100],
    coins: 45,
    armoured: true,
    position: { x: 0, z: 1.65 },
    yaw: 3,
    pitch: -0.2,
  }
}
test('independent games restore extensions, equipment and cooking progress', () => {
  const state = run()
  state.grid.build({ x: -1, z: 5 })
  state.grid.build({ x: -1, z: 7 })
  state.stations.push({
    x: -1,
    z: 5,
    id: 'fire',
    stock: 0,
    remaining: 4,
    elapsed: 0,
    model: { base: { rotation: { y: 1.3 } } },
  })
  state.level = 3
  state.bag[12] = 1
  assert.equal(writeSolo(1, state), true)
  writeSolo(2, run())
  assert.equal(readSolo(3), null)
  assert.equal(readSolo(2).tiles.length, 0)
  assert.equal(readSolo(2).level, 1)
  const back = readSolo(1)
  assert.equal(back.level, 3)
  assert.equal(back.coins, 45)
  assert.equal(back.armoured, true)
  assert.deepEqual(back.stats, state.stats)
  assert.deepEqual(back.bag, state.bag)
  assert.equal(back.tiles.length, 2)
  assert.equal(back.stations[0].rotation, 1.3)
  assert.equal(back.stations[0].remaining, 4)
  assert.equal(back.stations[0].model, undefined)
})
test('joining by code fills a free slot and never replaces another saved crew', () => {
  const world = { tiles: [], level: 1 }
  assert.equal(rememberRoom({ ...world, code: 'ABC234' }, 2), 2)
  assert.equal(rememberRoom({ ...world, code: 'XYZ567' }), 1)
  assert.equal(rememberRoom({ ...world, code: 'ABC234', level: 3 }), 2)
  assert.equal(rememberRoom({ ...world, code: 'CWV222' }), 3)
  assert.equal(rememberRoom({ ...world, code: 'HHH888' }), null)
  assert.equal(readRoom(1).code, 'XYZ567')
  assert.equal(readRoom(2).level, 3)
  assert.equal(readRoom(3).code, 'CWV222')
})
test('missing storage and malformed saved data are handled', () => {
  store.set('ocean-solo-v1-3', '{')
  assert.equal(readSolo(3), null)
  assert.equal(writeSolo(null, run()), false)
})

test('personal equipment follows the right room without copying its shared layout', async () => {
  const { writePlayer, readPlayer } = await import('./saves.js')
  const code = 'AAA222'
  store.clear()
  const slot = rememberRoom({ code, level: 2, tiles: [{ x: 1, z: 5 }] }, 1)
  const state = run()
  assert.equal(writePlayer(slot, code, state), true)
  assert.equal(readPlayer(slot, code).armoured, true)
  assert.deepEqual(readPlayer(slot, code).bag, state.bag)
  assert.equal(readPlayer(slot, code).grid, undefined)
  assert.equal(readPlayer(slot, 'BBB222'), null)
})

test('deleting a single-player slot frees only that slot and preserves crew saves', () => {
  store.clear()
  for (const slot of [1, 2, 3]) writeSolo(slot, run())
  rememberRoom({ code: 'XYZ234', level: 4, tiles: [] }, 2)
  const before = new Map(store)
  assert.equal(deleteSolo(2, readSolo(2)), 'deleted')
  assert.equal(readSolo(2), null)
  before.delete('ocean-solo-v1-2')
  assert.deepEqual(store, before)
  assert.equal(readRoom(2).code, 'XYZ234')
  assert.ok(writeSolo(2, run()))
  assert.equal(readSolo(2).level, 1)
})

test('a save edited while deletion is pending survives stale confirmation', () => {
  store.clear()
  writeSolo(1, run())
  const preview = readSolo(1)
  writeSolo(1, { ...run(), coins: 101 })
  assert.equal(deleteSolo(1, preview), 'changed')
  assert.equal(readSolo(1).coins, 101)
  assert.equal(deleteSolo(4, preview), 'failed')
  const removed = { key: 'ocean-solo-v1-1', newValue: null }
  assert.ok(removedSolo(removed, 1))
  assert.equal(removedSolo(removed, 2), false)
  assert.equal(removedSolo({ ...removed, newValue: '{}' }, 1), false)
})

test('a legacy landing can grow into a saved tower, with the player still upstairs', () => {
  store.clear()
  const game = run()
  const piece = (id, x, z, rotation = 0, fields = {}) => ({
    id,
    x,
    z,
    elapsed: 0,
    remaining: 0,
    stock: 0,
    model: { base: { rotation: { y: rotation } } },
    ...fields,
  })
  game.stations = [
    piece('beam', -1, 3),
    piece('stairs', -1, 1),
    piece('floor', -3, 3),
    piece('chest', -3, 3, 0, { upper: true, contents: { 1: 2 } }),
  ]
  assert.ok(writeSolo(1, game))
  assert.equal(readSolo(1).stations[3].upper, true)
  game.stations.push(
    piece('stairs', 1, 3, Math.PI / 2, { deck: 1, landing: true }),
    piece('stairs', 3, 1, Math.PI, { deck: 2, landing: true }),
    piece('chest', 3, -1, 0, { deck: 3, contents: { 1: 5 } }),
  )
  game.elevation = 3 * 2.65
  game.position = { x: 3, z: -0.05 }
  assert.ok(writeSolo(1, game))
  const restored = readSolo(1)
  assert.equal(restored.elevation, game.elevation)
  assert.equal(restored.stations.at(-1).deck, 3)
  assert.equal(restored.stations.at(-1).contents[1], 5)
  assert.equal(restored.stations[5].landing, true)
  game.stations.splice(4, 1)
  assert.ok(writeSolo(1, game))
  assert.equal(readSolo(1), null)
})

test('a retired rocket refunds once and leaves the raft intact', () => {
  const state = run()
  state.stations.push({
    id: 'rocket',
    x: 1,
    z: 1,
    model: { base: { rotation: { y: 0 } } },
  })
  assert.ok(writeSolo(1, state))
  const loaded = readSolo(1)
  assert.deepEqual(loaded.stations, [])
  assert.deepEqual(loaded.bag.slice(1, 5), [16, 18, 10, 18])
  assert.ok(
    writeSolo(1, { ...state, bag: loaded.bag, stations: loaded.stations }),
  )
  assert.deepEqual(readSolo(1).bag, loaded.bag)
})

test('removing a multiplayer save clears only that slot and rejects stale confirmations', () => {
  store.clear()
  const world = { code: 'ABC234', tiles: [], level: 1 }
  rememberRoom(world, 2)
  rememberRoom({ ...world, code: 'XYZ789' }, 1)
  writePlayer(2, world.code, run())
  writeSolo(2, run())
  const previous = readRoom(2)
  rememberRoom({ ...world, level: 2 }, 2)
  assert.equal(deleteRoomSave(2, previous), 'changed')
  assert.ok(readPlayer(2, world.code))
  assert.equal(deleteRoomSave(2, readRoom(2)), 'deleted')
  assert.equal(readRoom(2), null)
  assert.equal(readPlayer(2, world.code), null)
  assert.ok(readSolo(2))
  assert.equal(readRoom(1).code, 'XYZ789')
  assert.equal(rememberRoom({ ...world, code: 'NEW234' }, 2), 2)
})

test('boat ownership survives solo and multiplayer saves with or without a sword', () => {
  store.clear()
  rememberRoom({ code: 'AAA222', tiles: [], level: 1 }, 1)
  for (const sword of [0, 1]) {
    const state = run()
    state.bag.push(sword, 1)
    assert.ok(writeSolo(1, state))
    assert.deepEqual(readSolo(1).bag, state.bag)
    assert.ok(writePlayer(1, 'AAA222', state))
    assert.deepEqual(readPlayer(1, 'AAA222').bag, state.bag)
  }
})

test('solo and crew slots retain independent hatch progress', () => {
  store.clear()
  const state = run()
  state.pets = [1, 0, -1]
  assert.ok(writeSolo(1, state))
  rememberRoom({ code: 'AAA222', tiles: [], level: 1 }, 1)
  state.pets = [0, 2, 1]
  assert.ok(writePlayer(1, 'AAA222', state))
  assert.deepEqual(readSolo(1).pets, [1, 0, -1])
  assert.deepEqual(readPlayer(1, 'AAA222').pets, [0, 2, 1])
})

test('solo and co-op keep bow ammunition without a sword or a boat', () => {
  store.clear()
  const state = run()
  state.bag.push(0, 0, 1, 9)
  assert.ok(writeSolo(1, state))
  assert.deepEqual(readSolo(1).bag, state.bag)
  rememberRoom({ code: 'AAA222', tiles: [], level: 1 }, 1)
  assert.ok(writePlayer(1, 'AAA222', state))
  assert.deepEqual(readPlayer(1, 'AAA222').bag, state.bag)
})

test('open welded builds save closed coordinates and ignore missing anchors', () => {
  const game = run()
  const base = { stock: 0, elapsed: 0, remaining: 0, rotation: 0, z: 1 }
  const beam = {
    ...base,
    id: 'beam',
    x: 3,
    weld: { x: 1, z: 1 },
    model: { base: { rotation: { y: -Math.PI / 2 } } },
    motion: { x: 0.21, z: 3.79 },
  }
  game.stations = [beam, { ...base, id: 'door', x: 1, open: true }]
  assert.ok(writeSolo(1, game))
  const [part, door] = readSolo(1).stations
  assert.equal(door.open, true)
  assert.deepEqual(part.weld, beam.weld)
  assert.deepEqual([part.x, part.z, part.rotation], [3, 1, 0])
  assert.equal(part.motion, undefined)
  game.stations.pop()
  assert.ok(writeSolo(1, game))
  assert.equal(readSolo(1).stations[0].weld, undefined)
})
