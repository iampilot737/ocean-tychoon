export const sprintSpeed = 6
export const zipDuration = (distance) => distance / 12

// Freeze the chosen direction for one short burst. Integrate only the
// remaining part of the dash on a slow frame.
export function dashState() {
  let remaining = 0,
    cooldown = 0,
    x = 0,
    z = 0
  return {
    reset() {
      remaining = cooldown = 0
    },
    start(side, back, yaw) {
      if (cooldown > 0) return false
      if (!side && !back) back = -1
      const length = Math.hypot(side, back)
      x = (side * Math.cos(yaw) + back * Math.sin(yaw)) / length
      z = (back * Math.cos(yaw) - side * Math.sin(yaw)) / length
      remaining = 0.16
      cooldown = 1.5
      return true
    },
    step(dt, change) {
      cooldown = Math.max(0, cooldown - dt)
      if (!remaining || dt <= 0) return
      const elapsed = Math.min(dt, remaining)
      remaining -= elapsed
      const ratio = 1 - elapsed / dt
      change.x = change.x * ratio + x * elapsed * 12.5
      change.z = change.z * ratio + z * elapsed * 12.5
    },
    get ready() {
      return !cooldown
    },
  }
}
