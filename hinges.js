// The closed grid coordinates stay authoritative for building, saving and
// addressing a room command. Only the physical pose rotates around the jamb.
import { deckOf } from './structures.js'

export const pinOffset = 0.79
export const swingAngle = -Math.PI / 2
export const weldable = (s) =>
  ['beam', 'floor', 'window', 'stairs', 'chest', 'water', 'fire'].includes(s.id)

export function fitsHinge(piece, door) {
  return (
    door?.id === 'door' &&
    weldable(piece) &&
    deckOf(piece) === deckOf(door) &&
    Math.max(Math.abs(piece.x - door.x), Math.abs(piece.z - door.z)) <= 2
  )
}

export function hingeFor(all, piece) {
  if (!piece.weld) return
  return all.find(
    (d) => d.x === piece.weld.x && d.z === piece.weld.z && fitsHinge(piece, d),
  )
}

export function setWeld(all, piece, door, attach) {
  if (
    !all.includes(piece) ||
    !all.includes(door) ||
    !fitsHinge(piece, door) ||
    door.open
  )
    return false
  if (attach === true && !piece.weld) {
    piece.weld = { x: door.x, z: door.z }
  } else if (attach === false && hingeFor(all, piece) === door) {
    delete piece.weld
  } else return false
  return true
}

export function hingePoint(door) {
  return {
    x: door.x - pinOffset * Math.cos(door.rotation),
    z: door.z + pinOffset * Math.sin(door.rotation),
  }
}

export function swung(piece, door, angle = door?.open ? swingAngle : 0) {
  if (!door || !angle) return piece
  const pin = hingePoint(door)
  const x = piece.x - pin.x,
    z = piece.z - pin.z
  const c = Math.cos(angle),
    s = Math.sin(angle)
  return {
    id: piece.id,
    deck: deckOf(piece),
    landing: piece.landing,
    weld: piece.weld,
    x: pin.x + x * c + z * s,
    z: pin.z + z * c - x * s,
    rotation: piece.rotation + angle,
  }
}

export function physicalBuilds(all) {
  if (!all.some((piece) => piece.weld)) return all
  return all.map((piece) => swung(piece, hingeFor(all, piece)))
}
