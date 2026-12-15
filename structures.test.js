import { Deck } from './deck.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  height,
  foundationHeight,
  obstructed,
  canPlace,
  stairAngle,
  planStairs,
  fitsGrid,
  hasFloor,
  removeBuild,
  stairEnd,
  zipPartner,
  changeChest,
} from './structures.js'
import { recipes, spend } from './crafting.js'
test('25 wood covers the building pieces including two zipline posts', () => {
  const bag = Array(14).fill(10)
  bag[1] = 25
  for (const id of ['beam', 'floor', 'stairs', 'chest', 'door', 'zip', 'zip'])
    assert.ok(
      spend(
        bag,
        recipes.find((r) => r.id === id),
      ),
    )
  assert.equal(bag[1], 0)
  assert.equal(bag[9], 4)
})
test('stairs snap to all four landing orientations and allow walking above and beneath the deck', () => {
  for (const [dx, dz] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ]) {
    const beam = { id: 'beam', x: 1 + 2 * dx, z: 1 + 2 * dz }
    const stair = {
      id: 'stairs',
      x: 1,
      z: 1,
      rotation: stairAngle([beam], 1, 1, 0),
    }
    assert.ok(canPlace([beam], stair))
    assert.ok(!canPlace([], stair))
    const all = [beam, stair]
    assert.equal(foundationHeight(all, beam.x, beam.z, 0), 0)
    let y = 0
    for (let i = -10; i <= 11; i++) {
      const x = 1 + (i * dx) / 10,
        z = 1 + (i * dz) / 10
      assert.ok(!obstructed(stair, x, z, y))
      const next = foundationHeight(all, x, z, y)
      assert.ok(next >= y && next - y < 0.2)
      y = next
    }
    assert.equal(y, height)
  }
})
test('beam-free floors preserve existing lower stations and allow one object upstairs', () => {
  const beam = { id: 'beam', x: 1, z: 3 },
    floor = { id: 'floor', x: 1, z: 1 },
    fire = { id: 'fire', x: 1, z: 1 },
    chest = { id: 'chest', upper: true, x: 1, z: 1 }
  assert.equal(canPlace([fire], floor), true)
  assert.equal(canPlace([fire, beam], floor), true)
  assert.equal(canPlace([fire, beam], chest), false)
  assert.equal(canPlace([fire, beam, floor], chest), true)
  assert.equal(canPlace([fire, beam, floor, chest], chest), false)
  assert.ok(obstructed(chest, 1, 1, height))
  assert.ok(!obstructed(chest, 1, 1, 0))
})
test('a hinged door blocks across its width and clears the middle when open', () => {
  for (const rotation of [0, Math.PI / 2]) {
    const door = { id: 'door', x: 1, z: 1, rotation }
    assert.equal(obstructed(door, 1, 1, 0), true)
    door.open = true
    assert.equal(obstructed(door, 1, 1, 0), false)
  }
})
test('posts link in independent pairs and only storable items may be transferred', () => {
  const posts = Array.from({ length: 4 }, () => ({ id: 'zip' }))
  const box = { id: 'chest', contents: {} }
  assert.equal(zipPartner([posts[0]], posts[0]), undefined)
  const all = [posts[0], box, ...posts.slice(1)]
  for (const [i, p] of posts.entries())
    assert.equal(zipPartner(all, p), posts[i ^ 1])
  for (const item of [0, 8, 11, 12, 14])
    assert.equal(changeChest(box, item, 1), false)
  assert.equal(changeChest(box, 13, 10), true)
  assert.equal(changeChest(box, 13, -11), false)
  assert.equal(changeChest(box, 13, -2), true)
  assert.equal(box.contents[13], 8)
})
test('removal protects storage and dependent structures and keeps other cable pairs', () => {
  const beam = { id: 'beam', x: 1, z: 1 },
    stairs = { id: 'stairs', x: 1, z: -1, rotation: 0 }
  const all = [beam, stairs]
  assert.equal(removeBuild(all, beam), false)
  assert.equal(removeBuild(all, stairs), true)
  assert.equal(removeBuild(all, beam), true)
  const chest = { id: 'chest', contents: { 1: 3 } }
  assert.equal(removeBuild([chest], chest), false)
  const posts = [1, 3, 5, 7].map((x) => ({ id: 'zip', x, z: 1 }))
  const [a, b, c, d] = posts
  assert.ok(removeBuild(posts, a))
  assert.equal(zipPartner(posts, c), d)
  assert.equal(zipPartner(posts, b), undefined)
})

test('a winding staircase can climb and descend through the same tiles at different heights', () => {
  const grid = new Deck()
  const all = [{ id: 'beam', x: -1, z: 3 }]
  const points = [
    [-1, -1],
    [-1, 3],
    [3, 3],
    [3, -1],
  ]
  const path = []
  for (let i = 0; i < 12; i++) {
    const [x, z] = points[i % 4],
      [tx, tz] = points[(i + 1) % 4]
    const s = planStairs(
      all,
      grid,
      (x + tx) / 2,
      (z + tz) / 2,
      Math.atan2(x - tx, z - tz),
      i,
    )
    assert.ok(s && fitsGrid(grid, s))
    assert.equal(!!s.landing, i > 0)
    assert.deepEqual(stairEnd(s), { x: tx, z: tz })
    all.push(s)
    assert.ok(hasFloor(all, tx, tz, i + 1))
    assert.equal(canPlace(all, s), false)
    for (let j = 0; j <= 40; j++)
      path.push([
        x + ((tx - x) * j) / 40,
        z + ((tz - z) * j) / 40,
        i * height + height * Math.max(0, Math.min(1, (j - 10) / 20)),
      ])
  }
  let feet = 0
  for (const [x, z, y] of path.concat(path.slice().reverse())) {
    assert.ok(!all.some((s) => obstructed(s, x, z, feet)))
    feet = foundationHeight(all, x, z, feet)
    assert.ok(Math.abs(feet - y) < 1e-6)
    assert.equal(foundationHeight(all.slice().reverse(), x, z, feet), feet)
  }
  assert.equal(feet, 0)
  assert.equal(removeBuild(all, all[2]), false)
  for (let i = 12; i > 1; i--) assert.ok(removeBuild(all, all.at(-1)))
  assert.equal(all.length, 2)
})
test('extra stairs need a lower landing, a clear flight and room for the upper landing', () => {
  const grid = new Deck()
  const beam = { id: 'beam', x: -1, z: 3 }
  const flight = {
    id: 'stairs',
    x: 1,
    z: 3,
    deck: 1,
    rotation: Math.PI / 2,
    landing: true,
  }
  const edge = { ...flight, x: 3 }
  assert.equal(fitsGrid(grid, edge), false)
  assert.equal(
    planStairs([{ ...beam, x: 1 }], grid, 3, 3, -Math.PI / 2, 1),
    null,
  )
  assert.equal(canPlace([], flight), false)
  assert.equal(canPlace([beam], { ...flight, deck: 1.5 }), false)
  assert.equal(canPlace([beam], { ...flight, rotation: 0.2 }), false)
  assert.equal(canPlace([beam], { ...flight, deck: 0 }), false)
  assert.equal(canPlace([beam], flight), true)
  const all = [beam, flight]
  const extension = { id: 'floor', deck: 1, x: 3, z: 1 }
  assert.ok(canPlace(all, extension))
  assert.equal(canPlace(all, { ...extension, x: 1, z: 3 }), false)
  const chest = { id: 'chest', deck: 2, x: 3, z: 3, contents: {} }
  assert.ok(canPlace(all, chest))
  assert.ok(!canPlace(all, { ...chest, deck: 3 }))
  all.push(chest)
  assert.ok(!removeBuild(all, flight))
  assert.equal(obstructed(chest, 3, 3, 0), false)
  assert.equal(obstructed(chest, 3, 3, height * 2), true)
})
test('a higher flight can meet an existing beam without a duplicate landing', () => {
  const grid = new Deck()
  const all = [
    { id: 'beam', x: -1, z: 3 },
    { id: 'beam', x: 3, z: 3 },
  ]
  const high = { id: 'beam', x: 3, z: 3, deck: 1 }
  assert.ok(canPlace(all, high))
  all.push(high)
  const flight = planStairs(all, grid, 1, 3, -Math.PI / 2, 1)
  assert.equal(flight.deck, 1)
  assert.ok(!flight.landing)
  all.push(flight)
  assert.equal(removeBuild(all, high), false)
  assert.equal(foundationHeight(all, 3, 3, height), height)
  assert.equal(foundationHeight(all, 3, 3, 2 * height), 2 * height)
})

test('beam-free tiles support stairs and windows, with clear stair headroom', () => {
  const tile = { id: 'floor', x: 1, z: 1 }
  const pane = { id: 'window', deck: 1, x: 1, z: 1, rotation: 0 }
  assert.ok(canPlace([], tile))
  assert.ok(!canPlace([], pane))
  assert.ok(canPlace([tile], pane))
  assert.ok(!canPlace([tile, pane], pane))
  assert.ok(!removeBuild([tile, pane], tile))
  assert.ok(obstructed(pane, 1.8, 1, height))
  assert.ok(!obstructed(pane, 1.8, 1, 0))
  assert.ok(!obstructed(pane, 1, 1.8, height))
  assert.ok(obstructed({ ...pane, rotation: Math.PI / 2 }, 1, 1.8, height))
  const stairs = planStairs([tile], new Deck(), 1, 3, 0, 0)
  assert.ok(stairs)
  assert.ok(!canPlace([tile, stairs], { ...tile, z: 3 }))
})

test('higher decks extend beyond the first tile but cannot float in isolation', () => {
  const start = { id: 'beam', deck: 1, x: -3, z: 1 }
  const next = { ...start, id: 'floor', x: -1 }
  const last = { ...next, x: 1 }
  assert.ok(!canPlace([start], last))
  assert.ok(canPlace([start, next], last))
  assert.ok(!canPlace([start, next, last], last))
})
