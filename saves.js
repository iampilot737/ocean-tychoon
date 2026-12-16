import { hingeFor } from './hinges.js'
import { refund, retired } from './tropics.js'
import { canPlace, goods, fitsGrid } from './structures.js'
import { Deck } from './deck.js'

export const slots = [1, 2, 3]
function key(mode, slot) {
  if (!slots.includes(slot)) throw Error('Invalid slot')
  return 'ocean-' + mode + '-v1-' + slot
}
const count = (n) => Number.isSafeInteger(n) && n >= 0
const onGrid = ({ x, z }) =>
  [x, z].every((v) => Number.isSafeInteger(v) && Math.abs(v % 2) === 1)

// Only game data crosses the save boundary. Meshes and other transient objects
// are rebuilt by the same functions used when joining a running crew.
export function writeSolo(
  slot,
  {
    grid,
    stations,
    level,
    coins,
    bag,
    pets,
    stats,
    armoured,
    position,
    elevation = 0,
    cycles,
    waterClock,
    raids,
    yaw,
    pitch,
  },
) {
  try {
    const tiles = [...grid.tiles.values()]
      .slice(16)
      .map(({ x, z }) => ({ x, z }))
    const placed = stations.map(
      ({
        x,
        z,
        id,
        stock,
        remaining,
        elapsed,
        model,
        rotation,
        weld,
        deck,
        landing,
        rank,
        upper,
        open,
        contents,
        haul,
      }) => ({
        deck,
        landing,
        rank,
        upper,
        open,
        contents,
        haul,
        x,
        z,
        id,
        stock,
        remaining,
        elapsed,
        rotation: rotation ?? model.base.rotation.y,
        weld,
      }),
    )
    const { x, z } = position
    localStorage.setItem(
      key('solo', slot),
      JSON.stringify({
        tiles,
        stations: placed,
        level,
        coins,
        bag,
        pets,
        stats,
        armoured,
        x,
        z,
        elevation,
        cycles,
        waterClock,
        raids,
        yaw,
        pitch,
      }),
    )
    return true
  } catch {
    return false
  }
}

export function readSolo(slot) {
  try {
    const save = JSON.parse(localStorage.getItem(key('solo', slot)))
    if (!save || !count(save.level) || !save.level || !count(save.coins))
      return null
    if (!validPlayer(save)) return null
    if (
      ![save.x, save.z, save.yaw, save.pitch].every(Number.isFinite) ||
      typeof save.armoured !== 'boolean'
    )
      return null
    const deck = new Deck()
    if (
      !Array.isArray(save.tiles) ||
      !save.tiles.every((v) => onGrid(v) && deck.build(v))
    )
      return null
    const placed = []
    if (!Array.isArray(save.stations)) return null
    for (const [slot, n] of Object.entries(refund(save.stations)))
      save.bag[slot] += n
    save.stations = save.stations.filter((s) => !retired(s))
    for (const s of save.stations) {
      if (
        !onGrid(s) ||
        !fitsGrid(deck, s) ||
        !canPlace(placed, s) ||
        (s.id === 'net' &&
          (!Array.isArray(s.haul) ||
            s.haul.length > 10 ||
            !s.haul.every((i) => Number.isInteger(i) && i >= 0 && i < 5))) ||
        (s.id === 'chest' &&
          (!s.contents ||
            typeof s.contents !== 'object' ||
            Array.isArray(s.contents) ||
            !Object.entries(s.contents).every(
              ([k, n]) => goods.includes(Number(k)) && count(n),
            ))) ||
        (s.id === 'door' && typeof s.open !== 'boolean') ||
        !count(s.stock) ||
        s.stock > 3 ||
        ![s.rotation, s.elapsed, s.remaining].every(Number.isFinite)
      )
        return null
      placed.push(s)
    }
    // A missing anchor should never make the rest of a save inaccessible.
    for (const s of placed) if (s.weld && !hingeFor(placed, s)) delete s.weld
    return save
  } catch {
    return null
  }
}

export function readRoom(slot) {
  try {
    const room = JSON.parse(localStorage.getItem(key('crew', slot)))
    if (
      room &&
      /^[A-Z2-9]{6}$/.test(room.code) &&
      count(room.level) &&
      count(room.size)
    )
      return room
  } catch {}
  return null
}

// Joining a code never replaces a different room, even if all slots are full.
export function rememberRoom(world, preferred, locker) {
  const occupied = slots.find((i) => readRoom(i)?.code === world.code)
  const slot =
    occupied ||
    (preferred && !readRoom(preferred)
      ? preferred
      : slots.find((i) => !readRoom(i)))
  if (!slot) return null
  try {
    const item = {
      code: world.code,
      locker: locker ?? (occupied ? readRoom(occupied)?.locker : undefined),
      size: 16 + world.tiles.length,
      level: world.level,
    }
    localStorage.setItem(key('crew', slot), JSON.stringify(item))
    return slot
  } catch {
    return null
  }
}

// Keep personal supplies on the player's device. Only the room service owns
// the shared layout, so an older local save can never undo another player's work.
function validPlayer(save) {
  if (!save || !count(save.coins) || typeof save.armoured !== 'boolean')
    return false
  if (
    !Array.isArray(save.bag) ||
    !(
      (save.bag.length === 18 &&
        [0, 1].includes(save.bag[14]) &&
        [0, 1].includes(save.bag[15]) &&
        save.bag[16] === 1) ||
      save.bag.length === 14 ||
      (save.bag.length === 15 && save.bag[14] === 1) ||
      (save.bag.length === 16 &&
        [0, 1].includes(save.bag[14]) &&
        save.bag[15] === 1)
    ) ||
    !save.bag.every((n, i) => (i === 0 || i === 8 ? n === null : count(n)))
  )
    return false
  if (
    !Array.isArray(save.stats) ||
    save.stats.length !== 4 ||
    !save.stats.every((n) => Number.isFinite(n) && n >= 0 && n <= 100)
  )
    return false

  return true
}
export function writePlayer(slot, code, { coins, bag, pets, stats, armoured }) {
  try {
    if (!code || readRoom(slot)?.code !== code) return false
    localStorage.setItem(
      key('sailor', slot),
      JSON.stringify({ code, coins, bag, pets, stats, armoured }),
    )
    return true
  } catch {
    return false
  }
}
export function readPlayer(slot, code) {
  try {
    const save = JSON.parse(localStorage.getItem(key('sailor', slot)))
    if (save?.code === code && validPlayer(save)) return save
  } catch {}
  return null
}

// Compare with the save that the player actually saw in the slot picker.
// A second tab may have changed it while the confirmation was open.
export function deleteSolo(slot, expected) {
  try {
    const storageKey = key('solo', slot)
    const current = localStorage.getItem(storageKey)
    if (
      !current ||
      JSON.stringify(JSON.parse(current)) !== JSON.stringify(expected)
    )
      return 'changed'
    localStorage.removeItem(storageKey)
    return localStorage.getItem(storageKey) === null ? 'deleted' : 'failed'
  } catch {
    return 'failed'
  }
}

export function removedSolo(event, slot) {
  return (
    slots.includes(slot) &&
    event.newValue === null &&
    (event.key === null || event.key === key('solo', slot))
  )
}

// Only remove this browser's saved room and personal inventory.
export function deleteRoomSave(slot, expected) {
  try {
    const crew = key('crew', slot)
    const sailor = key('sailor', slot)
    const current = JSON.parse(localStorage.getItem(crew))
    if (!current || JSON.stringify(current) !== JSON.stringify(expected))
      return 'changed'
    const player = localStorage.getItem(sailor)
    if (player && JSON.parse(player).code === expected.code)
      localStorage.removeItem(sailor)
    localStorage.removeItem(crew)
    return localStorage.getItem(crew) === null ? 'deleted' : 'failed'
  } catch {
    return 'failed'
  }
}
