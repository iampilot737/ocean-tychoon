import test from 'node:test'
import assert from 'node:assert/strict'
import translations from './translations.json' with { type: 'json' }
import { t, setLanguage } from './language.js'
import { recipes, stationHint } from './crafting.js'
test('every translation preserves dynamic values', () => {
  for (const [key, options] of Object.entries(translations)) {
    assert.equal(options.length, 2)
    for (const text of options) {
      assert.ok(text.trim())
      assert.equal(text.includes('{0}'), key.includes('{0}'), key)
    }
  }
})
test('station countdowns and recipes follow language changes', () => {
  for (const [locale, expected] of [
    ['zh-Hans', '净水中 • 23 秒'],
    ['ms', 'Menapis air • 23 saat'],
    ['en-GB', 'Purifying water • 23s'],
  ]) {
    setLanguage(locale)
    assert.equal(stationHint({ id: 'water', elapsed: 7 }), expected)
    if (locale !== 'en-GB')
      for (const r of recipes) {
        assert.notEqual(t(r.name), r.name)
        assert.notEqual(t(r.detail), r.detail)
      }
  }
})
