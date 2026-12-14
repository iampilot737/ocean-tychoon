// Positions are fractions of the track. The same frame drives drawing and scoring.
export const biteDuration = 4
export const zoneWidth = 0.22

export function newTarget() {
  return 0.18 + Math.random() * (1 - zoneWidth - 0.3)
}

export function fishingFrame(seconds, target) {
  const phase = (seconds / 1.3) % 2
  const position = 1 - Math.abs(phase - 1)
  const remaining = Math.max(0, biteDuration - seconds)
  return {
    position,
    remaining,
    hit: remaining > 0 && position >= target && position <= target + zoneWidth,
  }
}
