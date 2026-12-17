import { test } from 'node:test'
import assert from 'node:assert/strict'
import { actionLabel, stickVector } from './touch.js'
import { t, setLanguage, setTouchMode } from './language.js'

test('the stick has a dead zone, analog speed and sprint at its outer edge', () => {
  const rest = stickVector(1, 0, 50)
  assert.equal(rest.x, 0)
  const walk = stickVector(15, -20, 50)
  assert.ok(walk.x > 0 && walk.z < 0 && Math.hypot(walk.x, walk.z) < 1)
  assert.equal(walk.sprint, false)
  const sprint = stickVector(120, -160, 50)
  assert.equal(sprint.sprint, true)
  assert.equal(Math.hypot(sprint.left, sprint.top), 50)
  assert.equal(Math.hypot(sprint.x, sprint.z), 1)
})
test('touch actions follow hook, rod, hammer, stations, food and swimming', () => {
  const check = (input, label) =>
    assert.equal(actionLabel({ state: 'idle', selected: 0, ...input }), label)
  check({}, 'Cast')
  check({ state: 'charging' }, 'Release')
  check({ state: 'water' }, 'Reel in')
  check({ state: 'water', reeling: true }, 'Reeling…')
  check({ fishing: true, castFish: { biting: true } }, 'Catch')
  check({ selected: 8 }, 'Build')
  check({ placing: true }, 'Place')
  check({ placing: { weld: true } }, 'Select')
  check({ placing: { weld: true, first: {} } }, 'Weld')
  check({ placing: { weld: true, first: {}, unlink: true } }, 'Unweld')
  check({ swimming: true }, 'Climb')
  check({ swimming: true, selected: 6 }, 'Drink')
})
test('touch hints are localised and desktop controls remain available', () => {
  setTouchMode(true)
  for (const locale of ['en-GB', 'zh-Hans', 'ms']) {
    setLanguage(locale)
    assert.ok(!/WASD/.test(t('Swim with WASD • Space near raft to climb')))
    assert.ok(t('E • Collect {0} fresh water', 3).includes('3'))
  }
  setLanguage('en-GB')
  setTouchMode(false)
  assert.equal(t('Left click to build'), 'Left click to build')
})
