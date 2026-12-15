import test from 'node:test'
import assert from 'node:assert/strict'
import { weatherAt } from './weather.js'
test('sun travels from morning through sunset, midnight and sunrise', () => {
  assert.equal(weatherAt(0).day, 1)
  assert.equal(weatherAt(225).dusk, 1)
  assert.equal(weatherAt(375).day, 0)
  assert.equal(weatherAt(525).dusk, 1)
  assert.equal(weatherAt(600).height, weatherAt(0).height)
})
test('storms fade in and out and recur at night on the shared clock', () => {
  for (const [t, value] of [
    [0, 0],
    [90, 0],
    [95, 0.5],
    [100, 1],
    [138, 0.5],
    [144, 0],
    [350, 1],
  ])
    assert.equal(weatherAt(t).storm, value)
  assert.equal(weatherAt(350).day, 0)
  assert.deepEqual(weatherAt(-10), weatherAt(0))
})
