function smooth(x) {
  const v = Math.min(1, Math.max(0, x))
  return v * v * (3 - 2 * v)
}

// Use the saved or shared world clock, independent of frame rate.
export function weatherAt(seconds) {
  const t = Math.max(0, seconds)
  const angle = 2 * Math.PI * ((t % 600) / 600 + 0.125)
  const height = Math.sin(angle)
  const day = smooth((height + 0.16) / 0.36)
  const dusk = 1 - smooth(Math.abs(height) / 0.42)
  const phase = (t + 150) % 240
  const storm = smooth(phase / 10) * smooth((54 - phase) / 12)
  const flash = storm * smooth(1 - Math.abs((phase % 13) - 3) / 0.65)
  return { angle, height, day, dusk, storm, flash }
}
