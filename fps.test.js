import test from 'node:test'
import assert from 'node:assert/strict'
import { frameCounter } from './fps.js'

test('FPS counts rendered frames over actual elapsed time and resets on pause', () => {
  const label = { hidden: true }
  const frame = frameCounter(label)
  for (let i = 0; i <= 60; i++) frame(i * 1000 / 60, true)
  assert.equal(label.textContent, '60 FPS')
  frame(1250, true)
  frame(1500, true)
  frame(1750, true)
  frame(2250, true)
  assert.equal(label.textContent, '3 FPS')
  frame(2500, false)
  assert.ok(label.hidden)
  for (let i = 0; i <= 30; i++) frame(9000 + i * 1000 / 30, true)
  assert.equal(label.hidden, false)
  assert.equal(label.textContent, '30 FPS')
})
