// Count frames using real browser timestamps, independent of simulation speed.
export function frameCounter(element) {
  let start = null
  let frames = 0
  return (now, active) => {
    if (!active) {
      if (!element.hidden) element.hidden = true
      start = null
      return
    }
    if (start === null) {
      start = now
      frames = 0
      element.textContent = '— FPS'
      element.hidden = false
      return
    }
    frames++
    const elapsed = now - start
    if (elapsed < 1000) return
    const label = Math.round((1000 * frames) / elapsed) + ' FPS'
    if (element.textContent !== label) element.textContent = label
    start = now
    frames = 0
  }
}
