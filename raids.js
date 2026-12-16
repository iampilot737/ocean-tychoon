// Shared by the solo game and the room service. Times are seconds of active
// play. No render objects, client clocks or connection IDs go into a solo save.

import { goods, height, foundationHeight, obstructed } from './structures.js'

export const period = 600,
  warning = 30,
  duration = 90,
  prize = 25,
  zombieHP = 40
export const isBossRaid = (number) => number > 0 && number % 5 === 0
export const bossScale = 1.25
export const hitRadius = 1.68
export const raidPrize = (bossRaid) => (bossRaid ? prize * 2 : prize)

// The first five waves teach the progression. Slow the growth afterwards
// so that longer games remain playable with the same equipment.
function zombie(r, id, boss = false) {
  const level = r.number - 1
  const base = zombieHP + Math.min(4, level) * 2 + level * 2
  const maxHp = base * (boss ? 2 : 1)
  return {
    ...seat(r.dock, id),
    id,
    boss,
    maxHp,
    hp: maxHp,
    damage: 12 + Math.min(18, 2 * Math.floor(level / 3)) + (boss ? 6 : 0),
    ready: boss ? r.clock + 0.65 : id * 1.3,
    flash: 0,
    wind: 0,
    aboard: false,
    yaw: Math.atan2(r.dock.dx, r.dock.dz),
  }
}

export const fixtures = [
  [0, -1.7, 0.42],
  [2.78, -0.96, 0.79],
  [-2, -0.7, 0.79],
  [-2.53, 0.6, 0.85],
  [1.92, 3.89, 0.83],
  [-3, -3, 0.57],
]
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
export const freshRaids = () => ({
  clock: 0,
  number: 0,
  bossRaid: false,
  dock: null,
  foes: [],
  result: '',
  ended: 0,
})
export function savedRaids(r) {
  const finite = Number.isFinite
  const point = (p) => p && [p.x, p.z, p.h].every(finite)
  if (
    !r ||
    !finite(r.clock) ||
    r.clock < 0 ||
    r.clock >= period ||
    !Number.isSafeInteger(r.number) ||
    r.number < 0 ||
    (r.bossRaid !== undefined && typeof r.bossRaid !== 'boolean') ||
    !Array.isArray(r.foes) ||
    r.foes.length > 5 ||
    !finite(r.ended) ||
    (r.dock && ![r.dock.x, r.dock.z, r.dock.dx, r.dock.dz].every(finite)) ||
    (r.foes.length && !r.dock) ||
    !r.foes.every(
      (f) =>
        point(f) &&
        [f.hp, f.yaw, f.ready, f.flash, f.wind, f.id].every(finite) &&
        (f.maxHp === undefined ||
          (finite(f.maxHp) && f.maxHp >= f.hp && f.maxHp > 0)) &&
        (f.damage === undefined || (finite(f.damage) && f.damage > 0)) &&
        (f.boss === undefined ||
          f.boss === false ||
          (f.boss === true && r.bossRaid && r.foes.length === 1)) &&
        f.id >= 0 &&
        f.id < 5 &&
        Number.isInteger(f.id) &&
        (!f.leap ||
          (point(f.leap.from) &&
            point(f.leap.to) &&
            finite(f.leap.start) &&
            f.leap.span > 0 &&
            finite(f.leap.span))),
    )
  )
    return freshRaids()
  return r
}

// Find a clear approach along a broad side, even on an irregular expanded deck.
function berth(world, number) {
  const [dx, dz] = [
    [0, 1],
    [1, 0],
    [0, -1],
    [-1, 0],
  ][number % 4]
  const tiles = [...world.grid.tiles.values()]
  let best,
    score = Infinity
  for (const t of tiles) {
    const side = t.x * dz - t.z * dx
    const out = t.x * dx + t.z * dz
    if (
      tiles.some(
        (q) =>
          Math.abs(q.x * dz - q.z * dx - side) <= 3 &&
          q.x * dx + q.z * dz > out,
      )
    )
      continue
    const rank = Math.abs(side + 0.9) - out * 0.02
    if (rank < score) {
      score = rank
      best = t
    }
  }
  return { x: best.x + dx * 3.9, z: best.z + dz * 3.9, dx, dz }
}
export function skiffPosition(r) {
  const { x, z, dx, dz } = r.dock
  const offset =
    r.clock >= period - warning
      ? (period - r.clock) ** 2 * 0.055
      : r.result
        ? (r.clock - r.ended) ** 2 * 0.9
        : 0
  return { x: x + dx * offset, z: z + dz * offset }
}
export function seat(dock, i) {
  const offset = [-0.84, 0.84, -1.72, 1.72, 0][i]
  return {
    x: dock.x + offset * dock.dz - dock.dx * 0.56,
    z: dock.z - offset * dock.dx - dock.dz * 0.56,
    h: 0.24,
  }
}

function clear(world, x, z, h) {
  return (
    world.grid.covers(x, z) &&
    !(
      h < height - 0.4 &&
      fixtures.some(([a, b, r]) => Math.hypot(a - x, b - z) < r)
    ) &&
    !world.stations.some((s) => obstructed(s, x, z, h))
  )
}
// Zombies vault obstacles in short hops. Pick a dry landing, including an
// upper platform if the player is there. Once airborne the destination is fixed.
function landing(world, f, target, others) {
  const d = distance(f, target)
  const angle = Math.atan2(f.x - target.x, f.z - target.z)
  const focus =
    d > 5
      ? {
          x: f.x + ((target.x - f.x) * 4) / d,
          z: f.z + ((target.z - f.z) * 4) / d,
        }
      : target
  let best,
    score = Infinity
  for (const radius of [1.02, 0.72, 1.38, 0]) {
    for (let i = 0; i < 12; i++) {
      const a = angle + (i * Math.PI) / 6
      const x = focus.x + Math.sin(a) * radius,
        z = focus.z + Math.cos(a) * radius
      const h = foundationHeight(world.stations, x, z, target.y - 2.16)
      if (!clear(world, x, z, h)) continue
      const crowded = others.some(
        (o) =>
          o !== f && o.hp > 0 && distance(o.leap?.to || o, { x, z }) < 0.72,
      )
      const rank =
        (crowded ? 3 : 0) +
        Math.abs(h - (target.y - 2.16)) * 2 +
        Math.abs(radius - 1) * 2 +
        distance(f, { x, z }) * 0.15
      if (rank < score) {
        best = { x, z, h }
        score = rank
      }
    }
  }
  // A gap in a long, narrow raft can leave the entire search circle over water.
  if (!best && world.grid.covers(target.x, target.z)) {
    return {
      x: target.x,
      z: target.z,
      h: foundationHeight(world.stations, target.x, target.z, target.y - 2.16),
    }
  }
  return best
}
function board(r, world, crew) {
  r.number++
  r.clock = 0
  r.result = ''
  r.dock ??= berth(world, r.number - 1)
  r.bossRaid = isBossRaid(r.number)
  r.foes = Array.from({ length: 1 + Math.min(4, crew.length) }, (_, id) =>
    zombie(r, id),
  )
}
function finish(r, crew, victory) {
  r.ended = r.clock
  r.foes = []
  r.result = victory ? 'won' : 'escaped'
  if (victory)
    for (const p of crew) {
      p.raidWins = (p.raidWins || 0) + 1
      if (r.bossRaid) p.bossWins = (p.bossWins || 0) + 1
      p.lastWin = r.number
    }
}
function advanceFoe(r, world, f, targets) {
  const now = r.clock
  if (f.leap) {
    const { from, to, start, span } = f.leap
    const t = Math.min(1, (now - start) / span)
    f.x = from.x + (to.x - from.x) * t
    f.z = from.z + (to.z - from.z) * t
    f.h = from.h + (to.h - from.h) * t + Math.sin(t * Math.PI) * 1.48
    if (t >= 1) {
      f.leap = null
      f.aboard = true
      f.ready = now + 0.35
    }
    return
  }
  if (f.aboard) f.h = foundationHeight(world.stations, f.x, f.z, f.h)
  if (f.wind) {
    if (now >= f.wind) {
      // A visible wind-up gives sailors time to leave the ring.
      const radius = hitRadius * (f.boss ? bossScale : 1)
      const damage = f.damage ?? 12 // Zombies already aboard in older saves.
      for (const p of targets) {
        if (distance(p, f) < radius && Math.abs(p.y - 2.16 - f.h) < 1.65)
          p.raidDamage = (p.raidDamage || 0) + (p.armour ? damage / 2 : damage)
      }
      f.wind = 0
      // Shorter rests make each wave harder even when the number of hits
      // to defeat a zombie rounds up to the same value as last time.
      f.ready = now + 1.3 + 0.8 / (1 + (r.number - 1) * 0.07)
    }
    return
  }
  if (now < f.ready || !targets.length) return
  const target = targets.reduce((a, b) =>
    distance(f, a) <= distance(f, b) ? a : b,
  )
  f.yaw = Math.atan2(f.x - target.x, f.z - target.z)
  if (
    f.aboard &&
    distance(f, target) < (f.boss ? 1.8 : 1.45) &&
    Math.abs(target.y - 2.16 - f.h) < 1.55
  ) {
    f.wind = now + (f.boss ? 1.4 : 1.15)
    return
  }
  const to = landing(world, f, target, r.foes)
  if (!to) {
    f.ready = now + 0.5
    return
  }
  f.leap = {
    from: { x: f.x, z: f.z, h: f.h },
    to,
    start: now,
    span: Math.min(1.6, 0.46 + distance(f, to) * 0.1),
  }
}

export function advanceRaids(r, dt, crew, world) {
  if (!crew.length || dt <= 0) return

  // Count down to the next scheduled arrival even after an early victory.
  if (r.clock + dt >= period - 1e-8) {
    dt = Math.max(0, r.clock + dt - period)
    board(r, world, crew)
  }
  if (!r.foes.length) {
    r.clock += dt
    if (r.result && r.clock - r.ended >= 7) {
      r.dock = null
      r.result = ''
    }
    if (!r.dock && r.clock >= period - warning - 1e-8)
      r.dock = berth(world, r.number)
    return
  }
  const targets = crew.filter(
    (p) => !p.swimming && p.hp > 0 && !p.away && world.grid.covers(p.x, p.z),
  )
  do {
    const step = Math.min(0.08, dt)
    dt -= step
    r.clock += step
    if (r.clock >= duration) {
      finish(r, crew, false)
      r.clock += dt
      break
    }
    for (const f of r.foes) advanceFoe(r, world, f, targets)
  } while (dt > 1e-8)
}

export function defendRaid(r, p, crew) {
  if (!r?.foes.length || p.swimming || p.away || p.hp <= 0) return 0
  const target = r.foes
    .filter((f) => {
      const d = distance(f, p)
      return (
        f.aboard &&
        !f.leap &&
        Math.abs(p.y - 2.16 - f.h) < 1.8 &&
        d <= 2.6 &&
        (d < 0.45 ||
          -(f.x - p.x) * Math.sin(p.yaw) - (f.z - p.z) * Math.cos(p.yaw) >=
            0.48 * d)
      )
    })
    .sort((a, b) => distance(p, a) - distance(p, b))[0]
  if (!target) return 0
  return hurt(r, target, crew, p.tool === 'sword' ? 20 : 10)
}
function hurt(r, target, crew, amount) {
  const loss = Math.min(target.hp, Math.round(amount))
  target.hp -= loss
  target.flash = r.clock + 0.38
  if (!target.hp) {
    r.foes.splice(r.foes.indexOf(target), 1)
    if (!r.foes.length) {
      // The boss is the final defender of the skiff. No intermediate payout.
      if (r.bossRaid && !target.boss) r.foes.push(zombie(r, 0, true))
      else finish(r, crew, true)
    }
  }
  return loss
}

// Personal loot is saved with the player's inventory. The room reports a
// cumulative count so repeated snapshots cannot pay twice. A boss victory
// counts as one win and adds one extra share of the same supplies.
export const rewardShares = (p) => (p.raidWins || 0) + (p.bossWins || 0)
export function grantRaidLoot(bag, shares) {
  const amount = shares * prize
  for (const slot of goods) bag[slot] += amount
  return amount
}

// Resolve the game hit once, then use the same endpoint for every viewer.
export function shootArrow(r, p, crew, at) {
  const dx = -Math.sin(p.yaw) * Math.cos(p.pitch)
  const dz = -Math.cos(p.yaw) * Math.cos(p.pitch)
  const dy = Math.sin(p.pitch)
  let distance = 40,
    target,
    zombie = false
  function consider(q, y, enemy) {
    const x = q.x - p.x,
      z = q.z - p.z
    const along = (x * dx + z * dz) / (dx * dx + dz * dz || 1)
    if (
      along < 0 ||
      along > distance ||
      Math.hypot(x - along * dx, z - along * dz) > 0.78
    )
      return
    const vertical = p.y + dy * along - y
    if (vertical < -1.75 || vertical > 0.45) return
    distance = along
    target = q
    zombie = enemy
  }
  if (r?.foes.length) {
    for (const f of r.foes)
      if (f.aboard || f.leap) consider(f, 2.16 + f.h, true)
  } else
    for (const q of crew)
      if (q !== p && !q.away && q.hp > 0) consider(q, q.y, false)
  p.arrow = {
    at,
    x: p.x,
    y: p.y,
    z: p.z,
    tx: p.x + distance * dx,
    ty: p.y + distance * dy,
    tz: p.z + distance * dz,
  }
  if (!target) return 0
  if (zombie) return hurt(r, target, crew, 20)
  const loss = target.armour ? 10 : 20
  target.friendly = (target.friendly || 0) + loss
  return loss
}
