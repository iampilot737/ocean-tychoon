import test from 'node:test'
import assert from 'node:assert/strict'
import { dashState, sprintSpeed, zipDuration } from './movement.js'
test('zipline travels twice as fast as sprint on short and long rides', () => {
  for (const length of [2, 6, 25])
    assert.equal(zipDuration(length) * 2, length / sprintSpeed)
})
test('dash covers one tile independent of frame rate and has a cooldown', () => {
  for (const step of [0.01, 0.1, 0.25]) {
    const d = dashState(),
      change = { x: 0, z: 0 }
    assert.ok(d.start(1, -1, 0))
    let distance = 0
    for (let i = 0; i < 0.25; i += step) {
      change.x = change.z = 0
      d.step(step, change)
      distance += Math.hypot(change.x, change.z)
    }
    assert.ok(Math.abs(distance - 2) < 0.00001)
    assert.equal(d.start(0, 0, 0), false)
    d.step(1.5, change)
    assert.ok(d.start(0, 0, Math.PI))
    d.step(0.16, change)
    assert.equal(change.z, 2)
  }
})
