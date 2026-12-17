import { hingeFor, swung, physicalBuilds, setWeld } from '../hinges.js'
import { visiblePets } from '../pets.js'
import { syncVoice } from './voice.js'
import { battleTick, battleAction, equip } from '../battle.js'
import { swim, canFetch } from '../dolphin.js'
import {
  currentPosition,
  touches,
  reserved,
  netCentre,
  removeBuild,
  canPlace,
  changeChest,
  floorPiece,
  deckOf,
  fitsGrid,
} from '../structures.js'
import { advanceRaids, defendRaid, shootArrow, freshRaids } from '../raids.js'
import { retired as obsolete, refund } from '../tropics.js'
import { Deck } from '../deck.js'
import { advanceStation } from '../crafting.js'

const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const generateCode = () =>
  Array.from(
    crypto.getRandomValues(new Uint8Array(6)),
    (n) => alphabet[n % 32],
  ).join('')
const expiry = 60_000
const keepRaft = (room) =>
  room.persistent ||
  room.tiles.length ||
  room.stations.length ||
  room.shark.load ||
  room.stowed?.length ||
  room.level > 1
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const bounded = (n, max = 500) =>
  Number.isFinite(n) ? Math.min(max, Math.max(-max, n)) : 0
const validTile = ({ x, z }) =>
  [x, z].every(
    (n) => Number.isInteger(n) && Math.abs(n) <= 499 && Math.abs(n % 2) === 1,
  )
const slotPoints = [
  [0, 1.65],
  [-1.65, 2.3],
  [1.65, 1.65],
  [0, -0.25],
]

function crewMember(crew) {
  const slot = slotPoints.findIndex((_, n) => !crew.some((p) => p.slot === n))
  const [x, z] = slotPoints[slot]
  return {
    slot,
    id: crypto.randomUUID(),
    locker: crypto.randomUUID(),
    token: crypto.randomUUID(),
    x,
    z,
    y: 2.16,
    yaw: Math.PI,
    pitch: 0,
    petMask: 0,
    look: [1, 0, 0, 0, 0],
    name: '',
    hp: 100,
    meals: 0,
    away: true,
    damage: 0,
    seq: 0,
  }
}

function readPose(p, s, now) {
  if (!s) return
  for (const key of ['x', 'y', 'z', 'yaw', 'pitch', 'hp', 'charge', 'swing'])
    p[key] = bounded(s[key], key === 'yaw' ? 1e6 : 500)
  p.name = typeof s.name === 'string' ? s.name.trim().slice(0, 20) : ''
  p.look = [5, 5, 5, 5, 6].map((size, i) =>
    Number.isInteger(s.look?.[i]) && s.look[i] >= 0 && s.look[i] < size
      ? s.look[i]
      : 0,
  )
  p.tool = ['hammer', 'hook', 'rod', 'sword', 'bow'].includes(s.tool)
    ? s.tool
    : ''
  p.line =
    Array.isArray(s.line) && s.line.length === 3
      ? s.line.map((n) => bounded(n))
      : null
  p.petMask = visiblePets(s.petMask)
  p.armour = !!s.armour
  p.away = !!s.away
  p.swimming = !!s.swimming
  p.wet = p.swimming && !p.away ? p.wet || now : 0
}

// Move the one shared shark using room time, independent of the creator's connection.
function simulate(room, now) {
  const q = room.shark
  const elapsed = Math.max(0, (now - room.clock) / 1000)
  for (const s of room.stations) {
    advanceStation(s, elapsed)
    if (s.id === 'fire' && s.stock) {
      const cook = room.crew.find((p) => p.id === s.cook)
      if (cook) {
        cook.meals++
        s.stock = 0
      }
      delete s.cook
    }
  }
  // Only count time with an active crew. An abandoned tab cannot run
  // the raid clock through an offline gap, even before its seat expires.
  const active = room.crew.filter(
    (p) => p.away === false && p.hp > 0 && now - p.seen < 3000,
  )
  room.raids ??= freshRaids()
  if (room.running && active.length) {
    let deck
    advanceRaids(room.raids, Math.min(elapsed, 3), active, {
      stations: physicalBuilds(room.stations),
      get grid() {
        if (!deck) {
          deck = new Deck()
          for (const t of room.tiles) deck.build(t)
        }
        return deck
      },
    })
  }
  room.running = !!active.length
  const swimmers = room.crew.filter(
    (p) => p.wet && now - p.seen < 3000 && p.hp > 0,
  )
  for (let left = Math.min(elapsed, 1); left > 0; left -= 0.05) {
    const dt = Math.min(left, 0.05)
    const target = swimmers.sort((a, b) => distance(q, a) - distance(q, b))[0]
    let x, z, speed
    if (target && now - q.bite < 1300) {
      x = q.x + Math.sin(q.heading)
      z = q.z + Math.cos(q.heading)
      speed = 3.5
    } else if (target) {
      x = target.x
      z = target.z
      speed = 4.7
    } else {
      const angle = (now - room.start) * 0.00031 - 0.52
      x = 8 * Math.sin(angle)
      z = 8 * Math.cos(angle)
      speed = 3.8
    }
    const turn = Math.atan2(x - q.x, z - q.z) - q.heading
    q.heading += bounded(Math.atan2(Math.sin(turn), Math.cos(turn)), dt * 4)
    const step = Math.min(dt * speed, Math.hypot(x - q.x, z - q.z))
    q.x += Math.sin(q.heading) * step
    q.z += Math.cos(q.heading) * step
    q.close = !!target && distance(q, target) < 3 && now - q.bite >= 3500
    if (q.close && distance(q, target) < 1.85 && now - target.wet >= 1300) {
      q.bite = now
      target.damage += target.armour ? 10 : 20
    }
  }
  room.clock = now
}

function action(room, p, a) {
  if (!a || p.hp <= 0) return false
  if (a.carrier !== undefined) return false
  if (a.type === 'recoverBuilds') {
    const retired = [p.load, room.shark.load].filter(Boolean)
    delete p.load
    delete room.shark.load
    if (room.stations.some(obsolete)) {
      retired.push({ id: 'refund', contents: refund(room.stations) })
      room.stations = room.stations.filter((s) => !obsolete(s))
    }
    return retired
  }
  if (a.type === 'shoot') {
    if (
      p.away ||
      p.swimming ||
      p.hp <= 0 ||
      p.tool !== 'bow' ||
      room.clock < (p.nextSwing || 0)
    )
      return false
    p.nextSwing = room.clock + 700
    return shootArrow(
      room.raids,
      p,
      room.crew.filter((q) => room.clock - q.seen < 3000),
      room.clock,
    )
  }
  if (a.type === 'swing' || a.type === 'defend') {
    if (
      p.away ||
      p.swimming ||
      (a.type === 'swing' && p.tool !== 'sword') ||
      room.clock < (p.nextSwing || 0)
    )
      return false
    if (a.type === 'defend' && !room.raids?.foes.length) return false
    p.nextSwing = room.clock + 700
    const lossToZombie = defendRaid(
      room.raids,
      p,
      room.crew.filter(
        (q) => !q.away && q.hp > 0 && room.clock - q.seen < 3000,
      ),
    )
    if (lossToZombie || a.type === 'defend') return lossToZombie
    const target = room.crew
      .filter((q) => {
        const d = distance(p, q)
        return (
          q !== p &&
          !q.away &&
          q.hp > 0 &&
          room.clock - q.seen < 3000 &&
          Math.abs(q.y - p.y) < 1.8 &&
          d <= 2.6 &&
          (d < 0.25 ||
            -(q.x - p.x) * Math.sin(p.yaw) - (q.z - p.z) * Math.cos(p.yaw) >=
              0.65 * d)
        )
      })
      .sort((a, b) => distance(a, p) - distance(b, p))[0]
    if (!target) return false
    const loss = target.armour ? 10 : 20
    target.friendly = (target.friendly || 0) + loss
    return loss
  }
  if (a.type === 'loot' && Array.isArray(a.items)) {
    const won = []
    for (const pair of a.items.slice(0, 42)) {
      if (!Array.isArray(pair)) continue
      const [i, generation] = pair
      if (
        Number.isInteger(i) &&
        i >= 0 &&
        i < 42 &&
        room.generations[i] === generation
      ) {
        room.generations[i]++
        won.push(i)
      }
    }
    return won
  }
  if (a.type === 'dolphin') {
    const { i, g } = a
    if (!Number.isInteger(i) || i < 0 || i >= 42 || room.generations[i] !== g)
      return false
    const t = (room.clock - room.start) / 1000
    if (t < (room.nextFetch || 0)) return false
    const deck = new Deck()
    for (const tile of room.tiles) deck.build(tile)
    const point = currentPosition(deck, i, g, t)
    if (
      !canFetch(swim(deck, t), point) ||
      room.stations.some(
        (s) => s.id === 'net' && s.haul.length < 10 && touches(s, point),
      )
    )
      return false
    room.generations[i]++
    room.nextFetch = t + 10
    return true
  }
  if (a.type === 'catchNet') {
    const { i, g } = a
    if (!Number.isInteger(i) || i < 0 || i >= 42 || room.generations[i] !== g)
      return false
    const net = room.stations.find(
      (s) => s.id === 'net' && s.x === a.x && s.z === a.z,
    )
    if (!net || net.haul.length >= 10) return false
    const deck = new Deck()
    for (const tile of room.tiles) deck.build(tile)
    if (
      !touches(
        net,
        currentPosition(deck, i, g, (room.clock - room.start) / 1000),
      )
    )
      return false
    net.haul.push(i % 5)
    room.generations[i]++
    return true
  }
  if (a.type === 'upgrade' && a.level === room.level) return ++room.level
  if (!validTile(a)) return false
  const { x, z } = a
  const grid = new Deck()
  for (const tile of room.tiles) grid.build(tile)
  if (
    a.type === 'build' &&
    distance(a, p) <= 8 &&
    !reserved(room.stations, a) &&
    room.tiles.length < 512 &&
    grid.build({ x, z })
  ) {
    room.tiles.push({ x, z })
    return true
  }
  if (!grid.covers(x, z)) return false
  const deck = deckOf(a)
  if (!Number.isSafeInteger(deck) || deck < 0) return false
  const byId = a.type === 'remove' || a.type === 'weld'
  const s = room.stations.find(
    (t) =>
      t.x === x &&
      t.z === z &&
      deckOf(t) === deck &&
      (byId ? t.id === a.id : !floorPiece(t)),
  )
  const target =
    s && a.type !== 'place' ? swung(s, hingeFor(room.stations, s)) : a
  if (distance(target, p) > 4.6) return false
  if (a.type === 'remove') return removeBuild(room.stations, s)
  if (a.type === 'weld') {
    if (!s || !a.door || !validTile(a.door) || distance(a.door, p) > 4.6)
      return false
    const door = room.stations.find(
      (d) =>
        d.id === 'door' &&
        d.x === a.door.x &&
        d.z === a.door.z &&
        deckOf(d) === deck,
    )
    return setWeld(room.stations, s, door, a.attach)
  }
  if (
    a.type === 'place' &&
    fitsGrid(grid, a) &&
    canPlace(room.stations, { ...a, rotation: bounded(a.rotation) })
  ) {
    if (
      a.id === 'net' &&
      (!Number.isFinite(a.rotation) ||
        grid.covers(netCentre(a).x, netCentre(a).z))
    )
      return false
    room.stations.push({
      ...(a.id === 'net' ? { haul: [] } : {}),
      x,
      z,
      id: a.id,
      deck,
      upper: deck > 0,
      ...(a.landing ? { landing: true } : {}),
      ...(a.id === 'door'
        ? { open: false }
        : a.id === 'chest'
          ? { contents: {} }
          : {}),
      rotation: bounded(a.rotation),
      remaining: 0,
      elapsed: 0,
      stock: 0,
    })
    return true
  }
  if (!s) return false
  if (a.type === 'emptyNet' && s.id === 'net') return s.haul.splice(0)
  if (a.type === 'transfer') return changeChest(s, a.item, a.delta)
  if (a.type === 'door' && s.id === 'door' && typeof a.open === 'boolean') {
    s.open = a.open
    return true
  }
  if (a.type === 'cook' && s.id === 'fire' && !s.remaining && !s.stock) {
    s.remaining = 6
    s.cook = p.id
    return true
  }
  if (a.type === 'take' && s.stock) {
    const amount = s.stock
    s.stock = 0
    return amount
  }
  return false
}

function reply(room, p, admit = false) {
  const { crew, stowed, ...world } = room
  return {
    world,
    crew: crew.map(
      ({
        inbox,
        turnAfter,
        locker,
        token,
        result,
        seq,
        seen,
        wet,
        ...visible
      }) => visible,
    ),
    id: p.id,
    ...(admit ? { token: p.token, locker: p.locker } : {}),
    signals: Object.values(p.inbox || {}),
    ack: p.seq,
    result: p.result,
  }
}

// A carried build is saved separately from the crew seat. A new sailor
// reusing that seat must never inherit the previous occupant's chest.
function stow(room, p) {
  if (!p.load || !p.locker) return
  room.stowed ??= []
  room.stowed.push({ locker: p.locker, load: p.load })
}

// A version check prevents two simultaneous requests from owning the same slot or loot.
export async function handleRoom(db, input) {
  const { op, code, token, pose, command } = input || {}
  if (op === 'create') {
    const now = Date.now()
    await db(
      `DELETE FROM rooms WHERE updated < ?
      AND coalesce(json_extract(data,'$.persistent'),0)=0
      AND json_array_length(data,'$.tiles')=0
      AND json_array_length(data,'$.stations')=0
      AND json_extract(data,'$.shark.load') IS NULL
      AND coalesce(json_array_length(data,'$.stowed'),0)=0
      AND json_extract(data,'$.level')=1`,
      now - expiry,
    )
    for (let i = 0; i < 5; i++) {
      const p = crewMember([])
      p.seen = now
      const room = {
        code: generateCode(),
        persistent: input.persistent === true,
        clock: now,
        start: now,
        crew: [p],
        tiles: [],
        stations: [],
        level: 1,
        generations: Array(42).fill(0),
        raids: freshRaids(),
        shark: { x: -4, z: 6.92, heading: 1.05, bite: 0 },
      }
      if (input.battle === true) {
        room.persistent = false
        room.battle = { round: 1, start: 0, until: Array(32).fill(0) }
        equip(p)
      }
      if (
        await db(
          'INSERT OR IGNORE INTO rooms VALUES (?,0,?,?) RETURNING version',
          room.code,
          now,
          JSON.stringify(room),
        )
      )
        return reply(room, p, true)
    }
    return { error: 'busy' }
  }
  if (
    !['join', 'sync', 'leave'].includes(op) ||
    typeof code !== 'string' ||
    !/^[A-Z2-9]{6}$/.test(code)
  )
    return { error: 'missing' }
  for (let retry = 0; retry < 10; retry++) {
    const row = await db('SELECT version,data FROM rooms WHERE code = ?', code)
    if (!row) return { error: 'missing' }
    const room = JSON.parse(row.data),
      now = Math.max(room.clock, Date.now())
    room.crew = room.crew.filter((p) => {
      if (now - p.seen < (room.battle ? 15000 : expiry)) return true
      stow(room, p)
      return false
    })
    if (!room.crew.length) {
      if (!keepRaft(room)) return { error: 'missing' }
      // Empty rooms freeze the world, including active campfires and purifiers.
      room.start += now - room.clock
      room.clock = now
    }
    let p = room.crew.find((v) => v.token === token)
    if (op === 'join') {
      if (room.battle?.start) return { error: 'started' }
      if (room.crew.length >= 4) return { error: 'full' }
      if (!room.battle && input.persistent === true) room.persistent = true
      p = crewMember(room.crew)
      const i =
        room.stowed?.findIndex((item) => item.locker === input.locker) ?? -1
      if (i >= 0) p.load = room.stowed.splice(i, 1)[0].load
      if (room.battle) equip(p)
      room.crew.push(p)
    } else if (!p) return { error: 'expired' }
    p.seen = now
    if (op === 'leave') {
      stow(room, p)
      room.crew.splice(room.crew.indexOf(p), 1)
    }
    if (room.battle)
      battleTick(room, p, op === 'sync' ? pose : null, now, readPose)
    else {
      if (op === 'sync') readPose(p, pose, now)
      simulate(room, now)
    }
    syncVoice(room, p, op === 'sync' ? input.voice : null, now)
    // A retried packet must return the original result without spending twice.
    if (op === 'sync' && command?.seq === p.seq + 1) {
      p.result = room.battle
        ? battleAction(room, p, command)
        : action(room, p, command)
      p.seq = command.seq
    }
    const saved =
      room.crew.length || keepRaft(room)
        ? await db(
            'UPDATE rooms SET version=version+1,updated=?,data=? WHERE code=? AND version=? RETURNING version',
            now,
            JSON.stringify(room),
            code,
            row.version,
          )
        : await db(
            'DELETE FROM rooms WHERE code=? AND version=? RETURNING version',
            code,
            row.version,
          )
    if (saved)
      return op === 'leave' ? { left: true } : reply(room, p, op === 'join')
  }
  return { error: 'busy' }
}
