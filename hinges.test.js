import test from 'node:test'
import assert from 'node:assert/strict'
import {
  hingeFor,
  hingePoint,
  setWeld,
  swung,
  swingAngle,
  physicalBuilds,
} from './hinges.js'
import {
  height,
  foundationHeight,
  obstructed,
  removeBuild,
} from './structures.js'

const doorAt = (x, z, rotation = 0) => ({
  id: 'door',
  x,
  z,
  rotation,
  open: false,
})
const beamAt = (x, z) => ({ id: 'beam', x, z, rotation: 0 })

test('a welded landing follows the hinge in all four directions without drifting', () => {
  for (let turn = 0; turn < 4; turn++) {
    const rotation = (turn * Math.PI) / 2
    const door = doorAt(1, 1, rotation)
    const beam = beamAt(
      1 + 2 * Math.round(Math.cos(rotation)),
      1 - 2 * Math.round(Math.sin(rotation)),
    )
    const all = [beam, door]
    assert.ok(setWeld(all, beam, door, true))
    const pin = hingePoint(door)
    for (let i = 0; i <= 20; i++) {
      const q = swung(beam, door, (i * swingAngle) / 20)
      assert.ok(Math.abs(Math.hypot(q.x - pin.x, q.z - pin.z) - 2.79) < 1e-8)
      assert.ok(Math.abs(q.rotation - (i * swingAngle) / 20) < 1e-10)
    }
    for (let i = 0; i < 50; i++) {
      door.open = true
      const [open] = physicalBuilds(all)
      assert.equal(foundationHeight([open], open.x, open.z, height), height)
      assert.equal(foundationHeight([open], beam.x, beam.z, height), 0)
      door.open = false
      assert.equal(swung(beam, door), beam)
      assert.equal(beam.rotation, 0)
    }
  }
})

test('multiple parts move with one door and release independently or on door removal', () => {
  const door = doorAt(1, 1)
  const beam = beamAt(3, 1)
  const window = { id: 'window', x: 1, z: 3, rotation: 0 }
  const all = [door, beam, window]
  assert.ok(setWeld(all, beam, door, true))
  assert.ok(setWeld(all, window, door, true))
  door.open = true
  const [, moved, glass] = physicalBuilds(all)
  assert.ok(Math.abs(moved.x - 0.21) < 1e-6)
  assert.ok(Math.abs(moved.z - 3.79) < 1e-6)
  assert.ok(obstructed(glass, glass.x, glass.z, 0))
  assert.ok(!obstructed(glass, window.x, window.z, 0))
  assert.ok(!setWeld(all, window, door, false))
  door.open = false
  assert.ok(setWeld(all, window, door, false))
  assert.equal(hingeFor(all, window), undefined)
  assert.equal(hingeFor(all, beam), door)
  assert.ok(removeBuild(all, door))
  assert.equal(beam.weld, undefined)
  assert.deepEqual(all, [beam, window])
})

test('reject non-doors, invalid decks, distant, unsupported and conflicting welds', () => {
  const door = doorAt(1, 1),
    other = doorAt(3, 3)
  const beam = beamAt(3, 1)
  const all = [door, other, beam]
  for (const invalid of [
    door,
    other,
    beamAt(-3, 1),
    { ...beam, deck: 1 },
    { ...beam, id: 'zip' },
    { ...beam, id: 'net' },
  ])
    assert.ok(!setWeld([...all, invalid], invalid, door, true))
  assert.ok(!setWeld(all, beam, beam, true))
  assert.ok(setWeld(all, beam, door, true))
  assert.ok(!setWeld(all, beam, other, true))
  assert.ok(!setWeld(all, beam, other, false))
  assert.ok(!setWeld(all, beam, door, true))
  assert.equal(hingeFor(all, beam), door)
})
