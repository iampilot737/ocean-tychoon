// Coordinates are in deck space. A support includes its own walkable landing.
export const height = 2.65
export const goods = [1, 2, 3, 4, 9, 5, 6, 7, 10, 13]
export const floorPiece = (s) => s.id === 'beam' || s.id === 'floor'
export const at = (s, x, z) => s.x === x && s.z === z
const covers = (s, x, z) =>
  x >= s.x - 1 && x < s.x + 1 && z >= s.z - 1 && z < s.z + 1
// Each structure's deck is its zero-based starting floor. Older saves only
// distinguished the foundation and the first upstairs deck with "upper".
export const deckOf = (s) => s.deck ?? (s.upper ? 1 : 0)
export const standingDeck = (feet) =>
  Math.max(0, Math.floor((feet + 0.4) / height))
export const stairEnd = (s, sign = 1) => ({
  x: s.x + sign * 2 * Math.round(Math.sin(s.rotation)),
  z: s.z + sign * 2 * Math.round(Math.cos(s.rotation)),
})
// Beams, floor tiles and extended flights all provide a walkable surface
// one deck above their bases. The flight and its end platform are one build.
function landingOf(s) {
  if (floorPiece(s)) return s
  return s.id === 'stairs' && s.landing ? stairEnd(s) : null
}
export function hasFloor(all, x, z, deck = 1, physical = false) {
  return all.some((build) => {
    const s = physical ? (build.motion ?? build) : build
    if (deckOf(s) + 1 !== deck) return false
    if (physical) return movingLanding(s, x, z)
    const tile = landingOf(s)
    return tile && covers(tile, x, z)
  })
}
const adjacent = (s, x, z) => Math.abs(s.x - x) + Math.abs(s.z - z) === 2
const stepAngle = (s, x, z) => Math.atan2(s.x - x, s.z - z)
export function stairAngle(all, x, z, yaw, deck = 0) {
  const angles = []
  for (const s of all) {
    if (deckOf(s) !== deck) continue
    const tile = landingOf(s)
    if (tile && adjacent(tile, x, z)) angles.push(stepAngle(tile, x, z))
  }
  return angles.sort((a, b) => Math.cos(a - yaw) - Math.cos(b - yaw))[0]
}

export function fitsGrid(grid, piece) {
  if (!grid.covers(piece.x, piece.z)) return false
  if (!piece.landing) return true
  const end = stairEnd(piece)
  return grid.covers(end.x, end.z)
}

function roomForFloor(all, x, z, deck) {
  return (
    !hasFloor(all, x, z, deck + 1) &&
    !all.some(
      (s) =>
        deckOf(s) === deck &&
        at(s, x, z) &&
        (s.id === 'stairs' || s.id === 'zip'),
    )
  )
}

export function canPlace(all, piece) {
  const { id, x, z, rotation, landing } = piece
  const deck = deckOf(piece)
  if (
    !Number.isSafeInteger(deck) ||
    deck < 0 ||
    (landing && (id !== 'stairs' || landing !== true))
  )
    return false
  const here = all.filter((s) => deckOf(s) === deck && at(s, x, z))
  if (id === 'net')
    return (
      !deck &&
      !here.length &&
      !hasFloor(all, x, z, 1) &&
      Number.isFinite(rotation) &&
      !reserved(all, netCentre({ x, z, rotation }))
    )
  if (id === 'floor')
    return (
      roomForFloor(all, x, z, deck) &&
      // The raft grid supports the first raised deck. Higher decks can
      // grow from any neighboring tile at the same height.
      (deck === 0 ||
        all.some((s) => {
          if (deckOf(s) !== deck) return false
          const top = landingOf(s)
          return top && adjacent(top, x, z)
        }))
    )
  if (id === 'stairs') {
    if (
      here.length ||
      hasFloor(all, x, z, deck + 1) ||
      !Number.isFinite(rotation) ||
      Math.abs(Math.sin(rotation * 2)) > 0.00001
    )
      return false
    // Keep headroom above the flight below, including at the turn.
    if (
      all.some(
        (s) =>
          s.id === 'stairs' && at(s, x, z) && Math.abs(deckOf(s) - deck) === 1,
      )
    )
      return false
    const high = stairEnd(piece)
    if (deck > 0) {
      const low = stairEnd(piece, -1)
      if (!hasFloor(all, low.x, low.z, deck)) return false
    }
    return landing
      ? deck > 0 && roomForFloor(all, high.x, high.z, deck)
      : hasFloor(all, high.x, high.z, deck + 1)
  }
  if (deck && !hasFloor(all, x, z, deck)) return false
  if (id === 'beam') return !here.length && !hasFloor(all, x, z, deck + 1)
  if (!['chest', 'door', 'window', 'zip', 'fire', 'water'].includes(id))
    return false
  if (id === 'zip' && hasFloor(all, x, z, deck + 1)) return false
  return !here.some((s) => s.id !== 'floor')
}

// On the raft, keep snapping to a raised tile. Higher up, face away from the
// current landing to add a flight, supplying the far landing if needed.
export function planStairs(all, grid, x, z, yaw, deck) {
  if (!grid.covers(x, z)) return null
  const piece = { id: 'stairs', x, z, deck, upper: deck > 0 }
  if (!deck) {
    piece.rotation = stairAngle(all, x, z, yaw)
    return canPlace(all, piece) ? piece : null
  }
  const turns = [0, Math.PI / 2, Math.PI, -Math.PI / 2].sort(
    (a, b) => Math.cos(a - yaw) - Math.cos(b - yaw),
  )
  for (const rotation of turns) {
    if (Math.cos(rotation - yaw) > -0.4) continue
    const stair = { ...piece, rotation }
    const end = stairEnd(stair)
    if (!grid.covers(end.x, end.z)) continue
    if (!hasFloor(all, end.x, end.z, deck + 1)) stair.landing = true
    if (canPlace(all, stair)) return stair
  }
  return null
}

function footprint(s, x, z) {
  if (!s.weld) return covers(s, x, z)
  const dx = x - s.x,
    dz = z - s.z
  const c = Math.cos(s.rotation),
    sn = Math.sin(s.rotation)
  return (
    Math.abs(dx * c - dz * sn) <= 1.000001 &&
    Math.abs(dx * sn + dz * c) <= 1.000001
  )
}
function movingLanding(s, x, z) {
  if (floorPiece(s)) return footprint(s, x, z)
  if (s.id !== 'stairs' || !s.landing) return false
  if (!s.weld) return covers(stairEnd(s), x, z)
  return footprint(
    s,
    x - 2 * Math.sin(s.rotation),
    z - 2 * Math.cos(s.rotation),
  )
}
function stepHeight(s, x, z) {
  const along =
    (x - s.x) * Math.sin(s.rotation) + (z - s.z) * Math.cos(s.rotation)
  return (deckOf(s) + Math.max(0, Math.min(1, (along + 1) / 2))) * height
}
export function foundationHeight(all, x, z, feet) {
  // Several floors may share a column. Choose the highest one within a step
  // of the player's feet, independent of placement order.
  let floor = 0
  for (const build of all) {
    const s = build.motion ?? build
    const top = (deckOf(s) + 1) * height
    if (top <= floor) continue
    if (s.id === 'stairs' && footprint(s, x, z)) {
      const y = stepHeight(s, x, z)
      if (y <= feet + 0.5) floor = Math.max(floor, y)
    }
    if (top > feet + 0.4) continue
    if (movingLanding(s, x, z)) floor = top
  }
  return floor
}
export function obstructed(build, x, z, feet) {
  const s = build.motion ?? build
  const dx = x - s.x,
    dz = z - s.z
  if (s.id === 'net' || floorPiece(s) || deckOf(s) !== standingDeck(feet))
    return false
  if (s.id === 'stairs')
    return footprint(s, x, z) && stepHeight(s, x, z) > feet + 0.5
  if (s.id === 'door' || s.id === 'window') {
    const across = Math.abs(
      dx * Math.cos(s.rotation) - dz * Math.sin(s.rotation),
    )
    const side = Math.abs(dx * Math.sin(s.rotation) + dz * Math.cos(s.rotation))
    return (
      side < 0.24 &&
      across < 1.04 &&
      (s.id === 'window' || !s.open || across > 0.68)
    )
  }
  if (s.id === 'zip') return Math.hypot(dx - 0.73, dz) < 0.26
  return Math.hypot(dx, dz) < 0.87
}
export function changeChest(s, item, delta) {
  if (
    s.id !== 'chest' ||
    !goods.includes(item) ||
    !Number.isSafeInteger(delta) ||
    !delta
  )
    return false
  const next = (s.contents[item] || 0) + delta
  if (next < 0 || !Number.isSafeInteger(next)) return false
  s.contents[item] = next
  return true
}
export function zipPartner(all, s) {
  const posts = all.filter((v) => v.id === 'zip')
  const i = posts.indexOf(s)
  return i < 0 ? undefined : posts[i ^ 1]
}

export function netCentre(s) {
  return {
    x: s.x + 2 * Math.round(Math.sin(s.rotation)),
    z: s.z + 2 * Math.round(Math.cos(s.rotation)),
  }
}
export function reserved(all, tile) {
  return all.some((s) => s.id === 'net' && at(netCentre(s), tile.x, tile.z))
}
export function touches(s, p) {
  const c = netCentre(s)
  return Math.abs(c.x - p.x) <= 1 && Math.abs(c.z - p.z) <= 1
}
export function currentPosition(grid, i, g, t) {
  const start = i < 4 && !g
  const angle = start
    ? [0, -0.035, 0.015, -0.02][i] + t * 0.002
    : i * 2.4 + g * 1.73 + t * 0.052
  const dx = Math.sin(angle),
    dz = Math.cos(angle)
  let r = start
    ? [10, 18, 14, 12][i]
    : 3.6 + 12 * (0.5 + 0.5 * Math.sin(i * 13 + g * 7 + t * 0.14))
  while (
    grid.covers(dx * r, dz * r) ||
    grid.covers(dx * (r - 0.55), dz * (r - 0.55))
  )
    r += 0.15
  return { x: dx * r, z: dz * r }
}
export function removeBuild(all, s) {
  if (
    !s ||
    !all.includes(s) ||
    s.remaining ||
    s.stock ||
    s.haul?.length ||
    Object.values(s.contents || {}).some(Boolean)
  )
    return false
  const rest = []
  for (const item of all) {
    if (item === s) continue
    if (!canPlace(rest, item)) return false
    rest.push(item)
  }
  if (s.id === 'door') {
    for (const other of rest)
      if (other.weld && at(other.weld, s.x, s.z) && deckOf(other) === deckOf(s))
        delete other.weld
  }
  const mate = s.id === 'zip' && zipPartner(all, s)
  if (mate) {
    rest.splice(rest.indexOf(mate), 1)
    rest.push(mate)
  }
  all.splice(0, all.length, ...rest)
  return true
}
