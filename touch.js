// Movement is independent of both the looking finger and the action finger.
export function stickVector(x, y, radius) {
  const distance = Math.hypot(x, y)
  const magnitude = Math.min(1, distance / Math.max(1, radius))
  const speed = Math.max(0, Math.min(1, (magnitude - 0.12) / 0.64))
  const dx = distance ? x / distance : 0
  const dz = distance ? y / distance : 0
  return {
    x: dx * speed,
    z: dz * speed,
    sprint: magnitude >= 0.98,
    left: dx * magnitude * radius,
    top: dz * magnitude * radius,
  }
}

export function actionLabel({
  state,
  selected,
  fishing,
  castFish,
  placing,
  swimming,
  reeling,
}) {
  if (swimming && !(selected >= 5 && selected <= 7)) return 'Climb'
  if (placing?.weld)
    return placing.unlink ? 'Unweld' : placing.first ? 'Weld' : 'Select'
  if (placing) return 'Place'
  if (fishing) return castFish ? (castFish.biting ? 'Catch' : 'Wait…') : 'Cast'
  if (selected === 8) return 'Build'
  if (selected >= 5) return ['Eat', 'Drink', 'Heal'][selected - 5]
  if (selected) return 'Inspect'
  if (state === 'charging') return 'Release'
  if (state !== 'idle') return reeling ? 'Reeling…' : 'Reel in'
  return 'Cast'
}

export function touchInput({
  canvas,
  playing,
  look,
  primary,
  release,
  cancel,
}) {
  const stick = document.querySelector('#stick')
  const button = document.querySelector('#primary')
  const motion = { x: 0, z: 0, sprint: false }
  let movement, aim, action, previousX, previousY
  const capture = (e) => {
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  function steer(e) {
    const r = stick.getBoundingClientRect()
    const next = stickVector(
      e.clientX - r.left - r.width / 2,
      e.clientY - r.top - r.height / 2,
      r.width * 0.39,
    )
    Object.assign(motion, next)
    stick.firstElementChild.style.transform =
      'translate(' + next.left + 'px,' + next.top + 'px)'
    stick.classList.toggle('sprint', motion.sprint)
  }
  function stop() {
    movement = null
    Object.assign(motion, { x: 0, z: 0, sprint: false })
    stick.firstElementChild.style.transform = ''
    stick.classList.remove('sprint')
  }
  stick.onpointerdown = (e) => {
    if (!playing() || movement != null) return
    movement = e.pointerId
    capture(e)
    steer(e)
  }
  stick.onpointermove = (e) => {
    if (e.pointerId === movement) steer(e)
  }
  stick.onpointerup =
    stick.onpointercancel =
    stick.onlostpointercapture =
      (e) => {
        if (e.pointerId === movement) stop()
      }
  canvas.onpointerdown = (e) => {
    if (!playing() || aim != null || e.pointerType === 'mouse') return
    capture(e)
    aim = e.pointerId
    previousX = e.clientX
    previousY = e.clientY
  }
  canvas.onpointermove = (e) => {
    if (e.pointerId !== aim || !playing()) return
    look(e.clientX - previousX, e.clientY - previousY)
    previousX = e.clientX
    previousY = e.clientY
  }
  canvas.onpointerup =
    canvas.onpointercancel =
    canvas.onlostpointercapture =
      (e) => {
        if (e.pointerId === aim) aim = null
      }
  button.onpointerdown = (e) => {
    if (!playing() || action != null) return
    capture(e)
    action = e.pointerId
    primary()
  }
  button.onpointerup = (e) => {
    if (e.pointerId !== action) return
    action = null
    if (playing()) release()
  }
  button.onpointercancel = button.onlostpointercapture = (e) => {
    if (e.pointerId !== action) return
    action = null
    cancel()
  }
  function reset() {
    stop()
    aim = action = null
    cancel()
  }
  return { motion, reset }
}
