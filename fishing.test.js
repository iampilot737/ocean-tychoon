import test from 'node:test'
import assert from 'node:assert/strict'
import { fishingFrame, newTarget, zoneWidth, biteDuration } from './fishing.js'

test('only the green part of a pass counts, in either direction', () => {
  const target = 0.4
  assert.equal(fishingFrame(0, target).hit, false)
  assert.equal(fishingFrame(0.65, target).hit, true)
  assert.equal(fishingFrame(1.3, target).hit, false)
  assert.equal(fishingFrame(1.95, target).hit, true)
  assert.equal(fishingFrame(2.6, target).hit, false)
  assert.equal(fishingFrame(3.25, target).hit, true)
  assert.equal(fishingFrame(4.55, target).hit, false)
})

test('all target locations are reachable before escape', () => {
  for (let i = 0; i < 100; i++) {
    const target = newTarget()
    assert.ok(target > 0 && target + zoneWidth < 1)
    const hits = Array.from(
      { length: biteDuration * 10 },
      (_, j) => fishingFrame(j / 10, target).hit,
    )
    assert.ok(hits.filter(Boolean).length >= 6)
  }
})
