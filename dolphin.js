// The same room clock drives the swim path for every crew member.
export function swim(grid, t) {
  const a = ((t - 2) * Math.PI) / 8
  const x = 9 * Math.sin(a),
    z = 9 * Math.cos(a)
  const phase = ((t + 2) % 8) - 4
  let dive = false
  for (let d = -2; d <= 2; d += 1)
    if (grid.covers(x + d * Math.cos(a), z - d * Math.sin(a))) dive = true
  const leap = Math.abs(phase) < 0.85
  const y = dive
    ? -2
    : leap
      ? 1.52 - 2.32 * phase * phase
      : -0.16 + 0.085 * Math.sin(4 * t)
  return {
    x,
    y,
    z,
    a,
    pitch: leap ? Math.atan((-4.64 * phase) / 3.54) : 0.09 * Math.cos(4 * t),
  }
}
export function canFetch(d, p) {
  return (
    d.y > -0.8 && d.y < 0.55 && (d.x - p.x) ** 2 + (d.z - p.z) ** 2 < 1.55 ** 2
  )
}
