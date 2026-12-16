const storageKey = 'ocean-settings-v1'
export const defaults = Object.freeze({
  sensitivity: 100,
  invert: false,
  fps: true,
  fov: 72,
  sound: true,
  microphone: 100,
  music: 80,
  effects: 80,
  quality: 'auto',
})

export function loadSettings() {
  const values = { ...defaults }
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey))
    if (!saved) return values
    for (const [name, min, max] of [
      ['sensitivity', 25, 250],
      ['fov', 60, 100],
      ['microphone', 0, 150],
      ['music', 0, 100],
      ['effects', 0, 100],
    ]) {
      if (Number.isFinite(saved[name]))
        values[name] = Math.max(min, Math.min(max, saved[name]))
    }
    for (const name of ['invert', 'sound', 'fps'])
      if (typeof saved[name] === 'boolean') values[name] = saved[name]
    if (['auto', 'performance', 'high'].includes(saved.quality))
      values.quality = saved.quality
  } catch {}
  return values
}

export function saveSettings(values) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(values))
    return true
  } catch {
    return false
  }
}

export function turnCamera(settings, yaw, pitch, dx, dy, speed) {
  const multiplier = (speed * settings.sensitivity) / 100
  return {
    yaw: yaw - dx * multiplier,
    pitch: Math.min(
      1.49,
      Math.max(-1.49, pitch - dy * multiplier * (settings.invert ? -1 : 1)),
    ),
  }
}
export function resolution(quality, deviceRatio, mobile, autoScale) {
  if (quality === 'performance') return Math.min(deviceRatio, 1) * 0.8
  if (quality === 'high') return Math.min(deviceRatio, mobile ? 1.5 : 2)
  if (!mobile && autoScale < 1) return Math.min(deviceRatio, 1) * autoScale
  return Math.min(deviceRatio, mobile ? 1.15 : 1.5) * autoScale
}
