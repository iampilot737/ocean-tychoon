import test from 'node:test'
import assert from 'node:assert/strict'
import { Scene } from 'three'
import { Deck } from './deck.js'
import { recipes, spend } from './crafting.js'
import { biteDamage, createShark } from './shark.js'

test('one suit costs 13 scrap and halves bite damage when worn', () => {
  const armour = recipes.find((r) => r.id === 'armour')
  const bag = Array(13).fill(0)
  bag[4] = 12
  assert.equal(spend(bag, armour), false)
  assert.equal(bag[4], 12)
  bag[4] = 26
  assert.ok(spend(bag, armour))
  assert.equal(bag[12], 1)
  assert.equal(spend(bag, armour), false)
  assert.equal(bag[4], 13)
  assert.equal(biteDamage(false), 20)
  assert.equal(biteDamage(true), 10)
})

test('a shark gives swimmers time to escape, returns after a bite and leaves the deck safe', () => {
  const shark = createShark(new Scene())
  const deck = new Deck()
  shark.reset()
  const player = { x: 0, z: 5 }
  let time = 0
  function countBites(frames, swimming) {
    let hits = 0
    for (let i = 0; i < frames; i++) {
      time += 1 / 60
      if (shark.update(1 / 60, time, player, swimming, deck)) hits++
    }
    return hits
  }
  assert.equal(countBites(72, true), 0)
  assert.equal(countBites(180, true), 1)
  assert.ok(countBites(600, true) > 0)
  player.z = 3
  assert.equal(countBites(600, false), 0)
})
