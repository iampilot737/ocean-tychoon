import test from 'node:test'
import assert from 'node:assert/strict'
import {
  restorePets,
  discover,
  feed,
  bonusWood,
  sharkLoss,
  recovery,
} from './pets.js'

test('old saves start empty and repeat treasure never resets an egg', () => {
  const pets = restorePets()
  assert.deepEqual(pets, [-1, -1, -1])
  const bag = { 5: 1, 13: 1 }
  assert.equal(feed(pets, 0, bag), false)
  assert.ok(discover(pets, 0))
  assert.ok(feed(pets, 0, bag))
  assert.equal(bag[5], 0)
  assert.equal(discover(pets, 0), false)
  assert.equal(pets[0], 1)
  assert.ok(feed(pets, 0, bag))
  assert.equal(bag[13], 0)
  assert.equal(pets[0], 2)
  assert.equal(discover(pets, 0), false)
  assert.equal(feed(pets, 0, { 5: 1 }), false)
  discover(pets, 1)
  assert.equal(feed(pets, 1, bag), false)
  assert.equal(pets[1], 0)
})
test('only hatched pets grant benefits, including with armour', () => {
  const eggs = [0, 1, 1],
    pets = [2, 2, 2]
  assert.deepEqual(
    [bonusWood(eggs, 2), sharkLoss(eggs, 20), recovery(eggs)],
    [0, 20, 12],
  )
  assert.deepEqual(
    [
      bonusWood(pets, 0),
      bonusWood(pets, 4),
      sharkLoss(pets, 20),
      sharkLoss(pets, 10),
      recovery(pets),
    ],
    [0, 1, 14, 7, 18],
  )
})

test('only hatched pets appear in crew updates', async () => {
  const { petMask, visiblePets } = await import('./pets.js')
  assert.equal(petMask([-1, 0, 1]), 0)
  assert.equal(petMask([2, 1, 2]), 5)
  assert.equal(visiblePets(undefined), 0)
  assert.equal(visiblePets('7'), 0)
  assert.equal(visiblePets(7), 7)
})
