// Foundations are two units wide, with centers on odd world coordinates.
const center = (n) => 2 * Math.floor(n / 2) + 1
const key = (x, z) => x + ',' + z

export class Deck {
  constructor() {
    this.tiles = new Map()
    for (let x = -3; x <= 3; x += 2)
      for (let z = -3; z <= 3; z += 2) this.tiles.set(key(x, z), { x, z })
  }

  covers(x, z) {
    return this.tiles.has(key(center(x), center(z)))
  }

  connects(x, z) {
    return (
      this.covers(x + 2, z) ||
      this.covers(x - 2, z) ||
      this.covers(x, z + 2) ||
      this.covers(x, z - 2)
    )
  }

  // Stop at the first open edge in the player's viewing direction.
  target(position, yaw) {
    const dx = -Math.sin(yaw),
      dz = -Math.cos(yaw)
    for (let d = 0.05; d <= 7; d += 0.05) {
      const x = center(position.x + dx * d),
        z = center(position.z + dz * d)
      if (this.covers(x, z)) continue
      if (this.connects(x, z)) return { x, z }
      // At an exact corner, extend a side instead of placing a diagonal tile.
      for (const [a, b] of [
        [x - 2 * Math.sign(dx), z],
        [x, z - 2 * Math.sign(dz)],
      ])
        if (!this.covers(a, b) && this.connects(a, b)) return { x: a, z: b }
      return null
    }
    return null
  }

  build(tile) {
    if (!tile) return false
    const { x, z } = tile
    if (
      x !== center(x) ||
      z !== center(z) ||
      this.covers(x, z) ||
      !this.connects(x, z)
    )
      return false
    this.tiles.set(key(x, z), tile)
    return true
  }
}
