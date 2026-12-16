import test from 'node:test'
import assert from 'node:assert/strict'
import { recipes, spend, advanceStation, interact } from './crafting.js'

test('five leaves make a rope and the rod spends five wood and three ropes once', () => {
  const bag = Array(12).fill(0)
  const [rope, rod] = recipes
  bag[1] = 5
  bag[3] = 5
  assert.equal(spend(bag, rod), false)
  assert.equal(bag[1], 5)
  assert.ok(spend(bag, rope))
  assert.equal(bag[3], 0)
  assert.equal(bag[9], 1)
  assert.equal(spend(bag, rod), false)
  bag[9] = 3
  assert.ok(spend(bag, rod))
  assert.equal(bag[1], 0)
  assert.equal(bag[9], 0)
  assert.equal(bag[11], 1)
  bag[1] = 5
  bag[9] = 3
  assert.equal(spend(bag, rod), false)
})

test('a fire cooks only one fish at a time and can be reused', () => {
  const bag = Array(12).fill(0)
  const fire = { id: 'fire', stock: 0, remaining: 0 }
  bag[10] = 2
  interact(fire, bag)
  advanceStation(fire, 5)
  interact(fire, bag)
  assert.equal(bag[10], 1)
  assert.equal(bag[5], 0)
  advanceStation(fire, 1)
  interact(fire, bag)
  assert.equal(bag[5], 1)
  interact(fire, bag)
  advanceStation(fire, 7)
  interact(fire, bag)
  assert.equal(bag[5], 2)
  assert.equal(bag[10], 0)
})

test('purifiers fill independently, stop at three and resume after collection', () => {
  const bag = Array(12).fill(0)
  const first = { id: 'water', stock: 0, elapsed: 0 },
    second = { ...first }
  advanceStation(first, 120)
  advanceStation(second, 30)
  interact(first, bag)
  assert.equal(bag[6], 3)
  assert.equal(second.stock, 1)
  advanceStation(first, 29)
  assert.equal(first.stock, 0)
  advanceStation(first, 1)
  interact(first, bag)
  interact(second, bag)
  assert.equal(bag[6], 5)
})
test('sword costs 13 wood and five scrap once', () => {
  const recipe = recipes.find((r) => r.id === 'sword')
  const bag = Array(14).fill(0)
  bag[1] = 13
  bag[4] = 4
  assert.equal(spend(bag, recipe), false)
  bag[4] = 5
  assert.ok(spend(bag, recipe))
  assert.equal(bag[1] + bag[4], 0)
  bag[1] = bag[4] = 15
  assert.equal(spend(bag, recipe), false)
})

test('stairs use five wood and starting materials cover survival gear', () => {
  const bag = Array(15).fill(10)
  bag[11] = 0
  const make = id => spend(bag, recipes.find(r => r.id === id))
  assert.ok(make('stairs'))
  assert.equal(bag[1], 5)
  bag[1] = 10
  assert.ok(make('rod'))
  assert.ok(make('fire'))
  assert.ok(make('water'))
  assert.deepEqual(bag.slice(1, 5), [0, 5, 10, 7])
})

test('a reusable boat costs 20 wood and 10 scrap without granting a sword',()=>{
  const boat=recipes.find(r=>r.id==='boat')
  const bag=Array(14).fill(0)
  bag[1]=19
  bag[4]=10
  assert.equal(spend(bag,boat),false)
  bag[1]=20
  assert.ok(spend(bag,boat))
  assert.deepEqual([bag[1],bag[4],bag[14],bag[15]],[0,0,0,1])
  bag[1]=20
  bag[4]=10
  assert.equal(spend(bag,boat),false)
})

test('crafting a bow includes ten arrows and preserves boat and sword slots',()=>{
 const bag=Array(14).fill(0)
 bag[1]=10
 bag[4]=10
 const bow=recipes.find(r=>r.id==='bow'), arrows=recipes.find(r=>r.id==='arrows')
 assert.equal(spend(bag,arrows),false)
 assert.ok(spend(bag,bow))
 assert.equal(spend(bag,bow),false)
 assert.deepEqual(bag.slice(14),[0,0,1,10])
 assert.ok(spend(bag,arrows))
 assert.deepEqual([bag[1],bag[4],bag[17]],[3,7,20])
})
