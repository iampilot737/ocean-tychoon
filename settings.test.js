import test from 'node:test'
import assert from 'node:assert/strict'
import {
  defaults,
  loadSettings,
  saveSettings,
  turnCamera,
  resolution,
} from './settings.js'

test('sensitivity scales both axes, inversion only changes pitch and vertical look stops at its limits', () => {
  const standard = turnCamera(defaults, 0, 0, 100, 50, 0.0024)
  const fast = turnCamera(
    { ...defaults, sensitivity: 200, invert: true },
    0,
    0,
    100,
    50,
    0.0024,
  )
  assert.equal(standard.yaw, -0.24)
  assert.equal(fast.yaw, 2 * standard.yaw)
  assert.equal(fast.pitch, -2 * standard.pitch)
  assert.equal(turnCamera(defaults, 0, 0, 0, 10000, 0.0024).pitch, -1.49)
})
test('settings persist independently, reject invalid values and work without browser storage', () => {
  assert.deepEqual(loadSettings(), defaults)
  const values = new Map()
  globalThis.localStorage = {
    getItem: (k) => values.get(k),
    setItem: (k, v) => values.set(k, v),
  }
  const options = {
    ...defaults,
    quality: 'high',
    fps: false,
    microphone: 65,
    sound: false,
    music: 0,
    effects: 53,
    fov: 80,
    invert: true,
    sensitivity: 125,
  }
  assert.ok(saveSettings(options))
  assert.deepEqual(loadSettings(), options)
  saveSettings({
    quality: 'slow',
    invert: 'false',
    music: -10,
    sensitivity: 400,
  })
  assert.deepEqual(loadSettings(), { ...defaults, music: 0, sensitivity: 250 })
  delete globalThis.localStorage
  assert.equal(saveSettings(options), false)
})
test('performance and high quality use different resolutions and automatic adapts', () => {
  assert.equal(resolution('performance', 2, true, 1), 0.8)
  assert.equal(resolution('high', 2, true, 0.7), 1.5)
  assert.equal(resolution('high', 2, false, 0.7), 2)
  assert.equal(resolution('auto', 1, false, 0.7), 0.7)
})

test('automatic desktop fallback avoids oversampling on high DPI screens', () => {
  assert.equal(resolution('auto', 2, false, 1), 1.5)
  assert.equal(resolution('auto', 2, false, 0.8), 0.8)
  assert.equal(resolution('auto', 2, false, 0.62), 0.62)
})
