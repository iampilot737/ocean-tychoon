// Coordinates and drifting salvage are shared by the renderer and room service.
export const raftCentres = [
  [0, 9],
  [0, -9],
  [-9, 0],
  [9, 0],
]
export function onRaft(x, z) {
  return raftCentres.some(
    ([a, b]) => Math.abs(a - x) <= 4 && Math.abs(b - z) <= 4,
  )
}
export const costs = { bow: [5, 2], sword: [5, 3], arrows: [2, 1] }
export function salvage(i, t) {
  const a = ((i % 16) * Math.PI) / 8 + t * 0.14
  const r = i < 16 ? 15.3 : 4.45
  return { x: r * Math.sin(a), z: r * Math.cos(a) }
}
export const winsNeeded = 3
const countdown = 3000
const breakTime = 4000

export function equip(p) {
  const [x, z] = raftCentres[p.slot]
  Object.assign(p, {
    x,
    z,
    y: 2.16,
    yaw: Math.atan2(x, z),
    pitch: 0,
    ready: false,
    wins: p.wins ?? 0,
    swimming: false,
    shot: null,
    dashId: 0,
    dashCredit: 0,
    dashReady: 0,
    moved: 0,
    fetchAt: 0,
    attackAt: 0,
    armour: true,
    tool: 'bow',
    hp: 100,
    arrows: 20,
    bandages: 2,
    wood: 0,
    scrap: 0,
    bow: 1,
    sword: 1,
  })
}
function startIfReady(room) {
  if (
    !room.battle.start &&
    room.crew.length >= 2 &&
    room.crew.every((q) => q.ready)
  )
    room.battle.start = room.clock + countdown
}
export function battleTick(room, p, pose, now, readPose) {
  const b = room.battle
  room.clock = now
  startIfReady(room)
  if (b.finished) return
  b.round ??= 1
  if (b.start && room.crew.length < 2) {
    // A forfeit cannot award the remaining player an entire tournament.
    b.cancelled = true
    b.finished = true
    return
  }
  if (b.nextAt) {
    if (now < b.nextAt) return
    b.round++
    b.start = now + countdown
    b.nextAt = 0
    b.winner = null
    b.name = ''
    b.until.fill(0)
    for (const q of room.crew) equip(q)
    return
  }
  const playing = b.start && now >= b.start
  if (pose && (pose.round ?? 1) === b.round && p.hp > 0) {
    const { x, y, z, hp, yaw, pitch } = p
    readPose(p, pose, now)
    Object.assign(p, {
      armour: true,
      hp,
      away: false,
      line: null,
      tool: pose.tool === 'sword' ? 'sword' : 'bow',
    })
    if (!playing) {
      Object.assign(p, { x, y, z, yaw, pitch })
    } else {
      const step = Math.hypot(p.x - x, p.z - z)
      if (
        Number.isSafeInteger(pose.dashId) &&
        pose.dashId > (p.dashId || 0) &&
        now >= (p.dashReady || 0)
      ) {
        p.dashId = pose.dashId
        p.dashReady = now + 1500
        p.dashCredit = 2
      }
      const reach = 0.5 + 8 * Math.min(2, (now - (p.moved || b.start)) / 1000)
      const credit = now < p.dashReady - 950 ? p.dashCredit : 0
      if (step > reach + credit) {
        p.x = x
        p.z = z
      } else if (step > reach) p.dashCredit -= step - reach
      const radius = Math.hypot(p.x, p.z)
      if (radius > 19) {
        p.x *= 19 / radius
        p.z *= 19 / radius
      }
      p.swimming = !onRaft(p.x, p.z)
      p.y = p.swimming ? 0.88 : Math.min(3.4, Math.max(2.16, p.y))
    }
    p.moved = now
  }
  if (playing) {
    const left = room.crew.filter((q) => q.hp > 0)
    if (left.length <= 1) {
      const winner = left[0]
      b.winner = winner?.id || null
      b.name = winner ? winner.name || '#' + (winner.slot + 1) : ''
      if (winner) winner.wins = (winner.wins ?? 0) + 1
      if (winner?.wins >= winsNeeded) b.finished = true
      else b.nextAt = now + breakTime
    }
  }
}
export function battleAction(room, p, a) {
  const b = room.battle,
    now = room.clock
  if (b.finished || b.nextAt || !p.hp || (a.round ?? 1) !== b.round)
    return false
  if (a.type === 'ready' && !b.start) {
    p.ready = true
    startIfReady(room)
    return true
  }
  if (!b.start || now < b.start) return false
  if (a.type === 'heal' && p.bandages > 0 && p.hp < 100) {
    p.hp = Math.min(100, p.hp + 40)
    p.bandages--
    return true
  }
  if (a.type === 'craft' && Object.hasOwn(costs, a.item)) {
    const [wood, scrap] = costs[a.item]
    if (
      p.wood < wood ||
      p.scrap < scrap ||
      (a.item !== 'arrows' && p[a.item] >= 2)
    )
      return false
    p.wood -= wood
    p.scrap -= scrap
    p[a.item] += a.item === 'arrows' ? 10 : 1
    return true
  }
  if (a.type === 'fetch' && !(p.fetchAt > now)) {
    let best = 7,
      index = -1
    for (let i = 0; i < 32; i++) {
      if (b.until[i] > now) continue
      const q = salvage(i, (now - b.start) / 1000),
        d = Math.hypot(q.x - p.x, q.z - p.z)
      if (d < best) {
        best = d
        index = i
      }
    }
    if (index < 0) return false
    b.until[index] = now + 12000
    p.fetchAt = now + 900
    p.wood += 2
    p.scrap++
    return true
  }
  if (a.type !== 'attack' || p.attackAt > now) return false
  const bow = p.tool === 'bow'
  if (bow && !p.arrows) return false
  if (bow) p.arrows--
  p.attackAt = now + (bow ? 850 : 550)
  const dx = -Math.sin(p.yaw),
    dz = -Math.cos(p.yaw)
  let target = null,
    range = bow ? 40 : 3.3
  for (const q of room.crew) {
    if (q === p || q.hp <= 0) continue
    const x = q.x - p.x,
      z = q.z - p.z,
      along = x * dx + z * dz
    if (along < 0 || Math.hypot(x, z) > range) continue
    const side = Math.abs(x * dz - z * dx)
    const vertical = p.y + along * Math.tan(p.pitch) - q.y
    if (bow ? side > 0.78 || vertical < -1.8 || vertical > 0.44 : side > 1.24)
      continue
    target = q
    range = Math.hypot(x, z)
  }
  p.shot = {
    at: now,
    bow,
    x: p.x,
    y: p.y,
    z: p.z,
    tx: p.x + dx * range,
    ty: p.y + range * Math.tan(p.pitch),
    tz: p.z + dz * range,
  }
  if (!target) return 'miss'
  const damage = bow ? (p.bow === 2 ? 34 : 25) : p.sword === 2 ? 50 : 35
  target.hp = Math.max(0, target.hp - damage)
  battleTick(room, p, null, now)
  return damage
}
