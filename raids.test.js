import test from 'node:test'
import assert from 'node:assert/strict'
import { Deck } from './deck.js'
import {
  advanceRaids,
  defendRaid,
  freshRaids,
  grantRaidLoot,
  rewardShares,
  raidPrize,
  savedRaids,
  skiffPosition,
} from './raids.js'
const sailor = (options = {}) => ({
  x: 0,
  z: 1.65,
  y: 2.16,
  yaw: Math.PI,
  hp: 100,
  ...options,
})
const raft = () => ({ grid: new Deck(), stations: [] })
test('warning and boarding use active play time, every 600 seconds including raid duration', () => {
  const a = freshRaids(),
    w = raft(),
    p = sailor()
  const tick = (dt) => advanceRaids(a, dt, [p], w)
  advanceRaids(a, 300, [], w)
  assert.equal(a.clock, 0)
  tick(569.9)
  assert.equal(a.dock, null)
  tick(0.1)
  const ship = skiffPosition(a)
  tick(29.9)
  assert.ok(skiffPosition(a).z < ship.z)
  assert.equal(a.foes.length, 0)
  tick(0.1)
  assert.equal(a.foes.length, 2)
  assert.equal(a.number, 1)
  tick(4)
  assert.ok(p.raidDamage > 0)
  tick(87)
  assert.equal(a.result, 'escaped')
  assert.equal(p.raidWins, undefined)
  tick(508.9)
  assert.equal(a.foes.length, 0)
  tick(0.1)
  assert.equal(a.number, 2)
  assert.equal(a.foes.length, 2)
  assert.equal(a.dock.dx, 1)
})
test('a sailor can evade the warning ring, armour halves damage, no damage in menus', () => {
  const r = freshRaids(),
    w = raft(),
    p = sailor()
  advanceRaids(r, 600, [p], w)
  advanceRaids(r, 3, [p], w)
  assert.ok(r.foes.every((f) => f.aboard && f.wind))
  const safe = sailor({ x: 3, z: -3 }),
    armoured = sailor({ armour: true }),
    away = sailor({ away: true })
  advanceRaids(r, 1, [p, safe, armoured, away], w)
  assert.equal(p.raidDamage, 24)
  assert.equal(armoured.raidDamage, 12)
  assert.equal(safe.raidDamage, undefined)
  assert.equal(away.raidDamage, undefined)
})
test('mid-raid saves preserve boarding positions, combat and victory', () => {
  const r = freshRaids(),
    w = raft(),
    p = sailor()
  advanceRaids(r, 600.5, [p], w)
  const copy = savedRaids(JSON.parse(JSON.stringify(r)))
  assert.deepEqual(copy, r)
  assert.equal(defendRaid(copy, p, [p]), 0)
  advanceRaids(copy, 3, [p], w)
  assert.equal(defendRaid(copy, { ...p, yaw: 0 }, [p]), 0)
  assert.equal(defendRaid(copy, p, [p]), 10)
  assert.equal(
    copy.foes.reduce((n, f) => n + f.hp, 0),
    70,
  )
  p.tool = 'sword'
  assert.equal(defendRaid(copy, p, [p]), 20)
  for (let i = 0; i < 5; i++) defendRaid(copy, p, [p])
  assert.equal(copy.result, 'won')
  assert.equal(p.raidWins, 1)
  assert.equal(savedRaids(undefined).clock, 0)
  assert.equal(savedRaids({ ...copy, foes: [{}] }).clock, 0)
})
test('a victory gives exactly 25 of every supply plus coins and keeps equipment', () => {
  const bag = [null, 2, 3, 4, 5, 6, 7, 8, null, 9, 10, 1, 1, 11, 1]
  const coins = grantRaidLoot(bag, 1)
  assert.equal(coins, 25)
  assert.deepEqual(bag, [
    null,
    27,
    28,
    29,
    30,
    31,
    32,
    33,
    null,
    34,
    35,
    1,
    1,
    36,
    1,
  ])
})
test('zombies can follow players onto upper floors and expanded decks', () => {
  const w = raft(),
    r = freshRaids(),
    p = sailor({ x: -1, z: 5, y: 4.81 })
  w.grid.build({ x: -1, z: 5 })
  w.stations.push({ id: 'beam', x: -1, z: 5 })
  advanceRaids(r, 600, [p], w)
  assert.ok(r.dock.z >= 8)
  advanceRaids(r, 7, [p], w)
  assert.ok(r.foes.some((f) => f.aboard && f.h > 2.4))
  assert.ok(p.raidDamage > 0)
})

function clearWave(r, p, crew = [p]) {
  for (let i = 0; i < 100 && r.foes.length; i++) {
    const f = r.foes[0]
    if (!f.aboard) return
    p.yaw = Math.atan2(p.x - f.x, p.z - f.z)
    assert.ok(defendRaid(r, p, crew) > 0)
  }
}

test('successive waves grow stronger and the boss arrives last every fifth raid', () => {
  const r = freshRaids(),
    w = raft(),
    p = sailor({ tool: 'sword' })
  let previousHp = 0,
    previousDamage = 0,
    previousBoss = 0
  for (let number = 1; number <= 16; number++) {
    advanceRaids(r, 600 - r.clock + 6, [p], w)
    assert.equal(r.number, number)
    const { maxHp, damage } = r.foes[0]
    assert.ok(maxHp > previousHp && damage >= previousDamage)
    previousHp = maxHp
    previousDamage = damage
    const before = rewardShares(p)
    clearWave(r, p)
    if ([5, 10, 15].includes(number)) {
      assert.equal(r.foes.length, 1)
      const boss = r.foes[0]
      assert.ok(boss.boss && !boss.aboard)
      assert.equal(boss.hp, 2 * maxHp)
      assert.ok(boss.hp > previousBoss && boss.damage > damage)
      previousBoss = boss.hp
      assert.equal(r.result, '')
      assert.equal(rewardShares(p), before)
      advanceRaids(r, 6, [p], w)
      clearWave(r, p)
    }
    assert.equal(r.result, 'won')
    assert.equal(p.raidWins, number)
    assert.equal(p.bossWins || 0, Math.floor(number / 5))
    const prize = number % 5 === 0 ? 50 : 25
    const bag = Array(15).fill(0)
    assert.equal(raidPrize(r.bossRaid), prize)
    assert.equal(grantRaidLoot(bag, rewardShares(p) - before), prize)
    assert.deepEqual(bag, [
      0,
      prize,
      prize,
      prize,
      prize,
      prize,
      prize,
      prize,
      0,
      prize,
      prize,
      0,
      0,
      prize,
      0,
    ])
    assert.equal(defendRaid(r, p, [p]), 0)
    assert.equal(rewardShares(p) * 25, before * 25 + prize)
  }
})
test('mid-boss saves restore health, attack timing and armour mitigation. Retreat pays nothing', () => {
  const r = { ...freshRaids(), number: 4 },
    w = raft(),
    p = sailor({ tool: 'sword' })
  advanceRaids(r, 606, [p], w)
  clearWave(r, p)
  for (let i = 0; i < 80 && !r.foes[0].wind; i++) advanceRaids(r, 0.1, [p], w)
  const f = r.foes[0]
  assert.ok(f.wind && f.boss)
  p.yaw = Math.atan2(p.x - f.x, p.z - f.z)
  assert.equal(defendRaid(r, p, [p]), 20)
  const copy = savedRaids(JSON.parse(JSON.stringify(r)))
  assert.deepEqual(copy, r)
  assert.equal(copy.foes[0].hp, 92)
  const armoured = sailor({ armour: true })
  const before = p.raidDamage
  advanceRaids(copy, 1.5, [p, armoured], w)
  assert.equal(p.raidDamage - before, 20)
  assert.equal(armoured.raidDamage, 10)
  advanceRaids(copy, 90, [p], w)
  assert.equal(copy.result, 'escaped')
  assert.equal(rewardShares(p), 0)
  advanceRaids(copy, 600 - copy.clock, [p], w)
  assert.equal(copy.number, 6)
  assert.equal(copy.bossRaid, false)
})
test('a legacy save still resolves its original wave before scaling the next', () => {
  const r = { ...freshRaids(), number: 3 },
    w = raft(),
    p = sailor()
  advanceRaids(r, 606, [p], w)
  delete r.bossRaid
  for (const f of r.foes) {
    delete f.boss
    delete f.maxHp
    delete f.damage
    f.hp = 40
  }
  const copy = savedRaids(JSON.parse(JSON.stringify(r)))
  assert.equal(copy.number, 4)
  clearWave(copy, p)
  assert.equal(rewardShares(p), 1)
  advanceRaids(copy, 600 - copy.clock, [p], w)
  assert.equal(copy.bossRaid, true)
  assert.equal(copy.foes[0].maxHp, 56)
})
test('retired upgrades return all ingredients', async () => {
  const { refund } = await import('./tropics.js')
  assert.deepEqual(refund([{ id: 'spark', rank: 3 }, { id: 'thorn' }]), {
    1: 4,
    3: 10,
    4: 1,
  })
})

test('a bow shot hits the nearest zombie in the crosshair and misses off-axis',async()=>{
 const {shootArrow}=await import('./raids.js')
 const p={x:0,y:2.16,z:0,yaw:0,pitch:0}
 const foe={x:0,z:-9,h:0,hp:40,aboard:true}
 const r={foes:[{...foe,z:-15},foe],clock:0}
 assert.equal(shootArrow(r,p,[p],1),20)
 assert.equal(foe.hp,20)
 assert.equal(p.arrow.tz,-9)
 p.yaw=Math.PI/2
 assert.equal(shootArrow(r,p,[p],2),0)
})
