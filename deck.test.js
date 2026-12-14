import test from 'node:test'
import assert from 'node:assert/strict'
import { Deck } from './deck.js'

test('new decks have 16 tiles and accept only connected open cells', () => {
  const deck = new Deck()
  assert.equal(deck.tiles.size, 16)
  for (const [x, z] of [
    [3, 3],
    [5, 5],
    [7, 1],
    [2, 5],
  ]) {
    assert.equal(deck.build({ x, z }), false)
  }
  assert.equal(deck.tiles.size, 16)
  for (const [x, z] of [
    [1, 5],
    [1, -5],
    [5, 1],
    [-5, 1],
  ]) {
    assert.equal(deck.build({ x, z }), true)
    assert.equal(deck.covers(x, z), true)
    assert.equal(deck.build({ x, z }), false)
  }
  assert.equal(deck.tiles.size, 20)
  assert.equal(deck.covers(3, 5), false)
})

test('building advances to the next edge until the player needs to move', () => {
  const deck = new Deck()
  const origin = { x: 0, z: 1.65 }
  for (const z of [5, 7, 9]) {
    const tile = deck.target(origin, Math.PI)
    assert.deepEqual(tile, { x: -1, z })
    assert.ok(deck.build(tile))
  }
  assert.equal(deck.target(origin, Math.PI), null)
  assert.deepEqual(deck.target({ x: -1, z: 9 }, Math.PI), { x: -1, z: 11 })
})

test('every aiming angle from the starting deck offers a connected tile', () => {
  for (let degree = 0; degree < 360; degree++) {
    const deck = new Deck()
    const tile = deck.target({ x: 0, z: 0 }, (degree * Math.PI) / 180)
    assert.ok(deck.build(tile))
  }
})
