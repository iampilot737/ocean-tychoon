import * as T from 'three'
import { raft, loot, makeBow, makeSword } from './models'
import { player, gauntlet, appearance } from './avatar'
import { turnCamera } from './settings'
import { t } from './language'
import { raftCentres, onRaft, salvage, costs, winsNeeded } from './battle'
import { dashState } from './movement.js'

const $ = (s) => document.querySelector(s)
export function arena({
  speaking,
  renderer,
  scene,
  ocean,
  mobile,
  preferences,
  connection,
  get,
  lock,
  tone,
}) {
  const canvas = renderer.domElement
  const camera = new T.PerspectiveCamera(preferences.fov, 1, 0.035, 550)
  scene.add(camera)
  const board = raftCentres.map(([x, z]) => {
    const boat = raft(scene)
    boat.props.visible = false
    boat.deck.position.set(x, 0, z)
    return boat
  })
  const items = Array.from({ length: 32 }, () => loot(scene, 4))
  const actors = new Map()
  const sword = makeSword(camera),
    bow = makeBow(camera)
  gauntlet(camera).visible = true
  bow.position.set(0.3, -0.18, -0.75)
  bow.rotation.z = -0.32
  sword.position.set(0.33, -0.35, -0.54)
  const ui = $('#arena')
  ui.hidden = false
  const self = () => get().crew.find((q) => q.id === get().id)
  const me = self()
  camera.position.set(me.x, 2.16, me.z)
  let yaw = me.yaw,
    pitch = -0.05,
    tool = 'bow',
    vy = 0,
    jump = 0,
    stickX = 0,
    stickY = 0,
    round = get().world.battle.round,
    blocked = true,
    elapsed = -3,
    flash = 0,
    lastHP = 100,
    swing = 0
  const keys = new Set()
  const bag = $('#battleCraft')
  const note = $('#battleNote')
  const scores = $('#battleScores')
  const result = $('#battleResult')
  let scoreKey
  function showScores(crew) {
    const key = JSON.stringify([
      round,
      ...crew.map((q) => [q.id, q.name, q.wins]),
    ])
    if (key === scoreKey) return
    scoreKey = key
    const title = document.createElement('strong')
    title.textContent =
      t('Round {0}', round) + '  •  ' + t('First to {0}', winsNeeded)
    scores.replaceChildren(title)
    for (const q of crew) {
      const row = document.createElement('div')
      const label = document.createElement('span')
      label.textContent =
        q.id === me.id ? t('You') : q.name || '#' + (q.slot + 1)
      if (q.id === me.id) row.className = 'local'
      row.append(label)
      for (let i = 0; i < winsNeeded; i++) {
        const dot = document.createElement('i')
        if (i < q.wins) dot.className = 'won'
        row.append(dot)
      }
      scores.append(row)
    }
  }
  function toast(msg) {
    note.textContent = msg
    flash = 1.4
  }
  function act(type, item) {
    if (blocked) return
    if (type === 'attack') {
      swing = 1
      tone(tool === 'bow' ? 490 : 180)
    }
    const sentRound = round
    connection.action({ type, item, round }, (result) => {
      const battle = get().world.battle
      if (battle.round !== sentRound || battle.nextAt || battle.finished) return
      if (typeof result === 'number') {
        toast(t('Hit • −{0} HP', result))
        tone(900)
      } else if (!result)
        toast(
          type === 'fetch'
            ? t('No nearby crates')
            : type === 'attack' && !self().arrows && tool === 'bow'
              ? t('Craft arrows')
              : t('Unavailable'),
        )
      else if (type === 'fetch') toast('+2 🪵    +1 ⚙️')
      else if (type === 'craft') toast(t('Crafted'))
    })
  }
  let dashId = 0
  const dash = dashState()
  const shift = new T.Vector3()
  function command(id) {
    if (blocked) return
    if (id === 'dash') {
      if (
        bag.hidden &&
        dash.start(
          stickX + keys.has('KeyD') - keys.has('KeyA'),
          stickY + keys.has('KeyS') - keys.has('KeyW'),
          yaw,
        )
      )
        dashId++
      return
    }
    if (id === 'bow' || id === 'sword') tool = id
    else if (id === 'menu') {
      bag.hidden = !bag.hidden
      if (bag.hidden) captureMouse()
      else releaseMouse()
    } else if (id === 'jump') {
      if (jump === 0) vy = 5.6
    } else act(id)
  }
  const icons = { bow: '🏹', sword: '🗡️', arrows: '➶ ×10' }
  for (const [item, [wood, scrap]] of Object.entries(costs)) {
    const b = document.createElement('button')
    b.textContent =
      icons[item] +
      (item === 'arrows' ? '' : ' II') +
      '   ' +
      wood +
      ' 🪵  ' +
      scrap +
      ' ⚙️'
    b.onclick = () => act('craft', item)
    b.id = 'buy' + item
    bag.append(b)
  }
  for (const button of ui.querySelectorAll('[data-do]'))
    button.onclick = () => command(button.dataset.do)
  $('#battleExit').onclick = async () => {
    await connection.leave()
    location.reload()
  }
  const bindings = {
    KeyQ: 'dash',
    Digit1: 'bow',
    Digit2: 'sword',
    KeyE: 'fetch',
    KeyH: 'heal',
    KeyC: 'menu',
    Space: 'jump',
  }
  // Keep the cursor hidden over the sea even if the lobby took too long
  // for the browser to allow pointer lock from the Ready click.
  let aiming = false
  function captureMouse() {
    if (mobile || !bag.hidden || get().world.battle.finished) return
    aiming = true
    canvas.style.cursor = 'none'
    if (
      !document.pointerLockElement &&
      navigator.userActivation?.isActive !== false
    )
      lock()
  }
  function releaseMouse() {
    aiming = false
    canvas.style.cursor = ''
    if (document.pointerLockElement === canvas) document.exitPointerLock()
  }
  document.addEventListener('pointerlockchange', () => {
    if (!document.pointerLockElement) releaseMouse()
    else if (!aiming) document.exitPointerLock()
  })
  captureMouse()
  window.onkeydown = (e) => {
    if (e.code === 'Escape') {
      if (!bag.hidden) command('menu')
      else releaseMouse()
      return
    }
    keys.add(e.code)
    if (!e.repeat && bindings[e.code]) command(bindings[e.code])
  }
  window.onkeyup = (e) => keys.delete(e.code)
  window.onblur = () => {
    keys.clear()
    stickX = stickY = 0
  }
  function turn(dx, dy) {
    const v = turnCamera(
      preferences,
      yaw,
      pitch,
      dx,
      dy,
      mobile ? 0.005 : 0.0024,
    )
    yaw = v.yaw
    pitch = v.pitch
  }
  window.onmousemove = (e) => {
    if (aiming && !blocked) turn(e.movementX, e.movementY)
  }
  canvas.onmousedown = (e) => {
    if (!mobile && bag.hidden && !get().world.battle.finished) {
      const resume = !aiming
      if (!document.pointerLockElement) captureMouse()
      if (!resume && e.button === 0) act('attack')
    }
  }
  canvas.style.touchAction = 'none'
  const touches = new Map()
  canvas.onpointerdown = (e) => {
    if (!mobile || blocked || !bag.hidden) return
    canvas.setPointerCapture(e.pointerId)
    touches.set(e.pointerId, {
      x: e.clientX,
      y: e.clientY,
      move: e.clientX < innerWidth * 0.42,
    })
  }
  canvas.onpointermove = (e) => {
    const q = touches.get(e.pointerId)
    if (!q || blocked || !bag.hidden) return
    const dx = e.clientX - q.x,
      dy = e.clientY - q.y
    if (q.move) {
      stickX = T.MathUtils.clamp(dx / 42, -1, 1)
      stickY = T.MathUtils.clamp(dy / 42, -1, 1)
    } else {
      turn(dx, dy)
      q.x = e.clientX
      q.y = e.clientY
    }
  }
  canvas.onpointercancel = canvas.onpointerup = (e) => {
    if (touches.get(e.pointerId)?.move) stickX = stickY = 0
    touches.delete(e.pointerId)
  }
  let received = performance.now(),
    previous
  function frame(dt, time) {
    const data = get(),
      p = self(),
      { world, crew } = data,
      b = world.battle
    if (data !== previous) {
      previous = data
      received = performance.now()
      if (round !== b.round) {
        round = b.round
        camera.position.set(p.x, p.y, p.z)
        yaw = p.yaw
        pitch = -0.05
        tool = 'bow'
        jump = vy = swing = flash = dashId = stickX = stickY = 0
        lastHP = 100
        dash.reset()
        touches.clear()
        keys.clear()
        for (const q of crew) actors.get(q.id)?.pos.copy(q)
      }
      showScores(crew)
      if (Math.hypot(camera.position.x - p.x, camera.position.z - p.z) > 4)
        camera.position.set(p.x, p.y, p.z)
    }
    const now = world.clock + performance.now() - received
    elapsed = (now - b.start) / 1000
    const pos = camera.position
    const done = p.hp <= 0 || b.finished || !!b.nextAt
    blocked = done || elapsed < 0
    result.hidden = !blocked
    $('#battleAim').hidden = blocked
    $('#battleNote').hidden = blocked
    if (blocked) {
      let headline,
        detail = ''
      if (b.cancelled) {
        headline = t('Tournament cancelled')
        detail = t('No opponents left')
      } else if (b.finished) {
        headline =
          '🏆 ' +
          (b.winner === p.id
            ? t('You won the tournament!')
            : t('Champion • {0}', b.name))
        detail = t('First to {0}', winsNeeded)
      } else if (b.nextAt) {
        headline = !b.winner
          ? t('Draw')
          : b.winner === p.id
            ? t('You won the round!')
            : t('Round winner • {0}', b.name)
        detail = t(
          'Next round in {0}s',
          Math.max(0, Math.ceil((b.nextAt - now) / 1000)),
        )
      } else if (p.hp <= 0) {
        headline = t('Eliminated')
        detail = t('Back next round')
      } else {
        headline = t('Round {0}', round)
        detail = Math.ceil(-elapsed)
      }
      $('#battleHeadline').textContent = headline
      $('#battleDetail').textContent = detail
      if (!bag.hidden) {
        bag.hidden = true
        captureMouse()
      }
      if (b.finished && aiming) releaseMouse()
    } else {
      const side = stickX + keys.has('KeyD') - keys.has('KeyA'),
        forward = -stickY + keys.has('KeyW') - keys.has('KeyS')
      const speed =
        (dt *
          (onRaft(pos.x, pos.z) ? (keys.has('ShiftLeft') ? 6 : 4.5) : 3.5)) /
        Math.max(1, Math.hypot(side, forward))
      shift.set(
        speed * (side * Math.cos(yaw) - forward * Math.sin(yaw)),
        0,
        speed * (-side * Math.sin(yaw) - forward * Math.cos(yaw)),
      )
      dash.step(dt, shift)
      pos.add(shift)
      $('#battleDash').disabled = !dash.ready
      const r = Math.hypot(pos.x, pos.z)
      if (r > 19) {
        pos.x *= 19 / r
        pos.z *= 19 / r
      }
      vy -= 15 * dt
      jump = Math.max(0, jump + vy * dt)
      pos.y = T.MathUtils.lerp(
        pos.y,
        (onRaft(pos.x, pos.z) ? 2.16 : 0.88) + jump,
        Math.min(1, dt * 16),
      )
    }
    camera.rotation.set(pitch, yaw, 0, 'YXZ')
    camera.updateMatrixWorld()
    if (camera.aspect !== innerWidth / innerHeight) {
      camera.aspect = innerWidth / innerHeight
      camera.updateProjectionMatrix()
    }
    swing = Math.max(0, swing - dt * 3)
    sword.visible = !done && tool === 'sword'
    bow.visible = !done && tool === 'bow'
    sword.rotation.x = -0.45 - Math.sin(swing * Math.PI) * 1.35
    bow.position.z = -0.75 + Math.sin(swing * Math.PI) * 0.12
    board.forEach((v) => v.animate(time))
    items.forEach((item, i) => {
      item.visible = b.until[i] <= now
      const point = salvage(i, elapsed)
      item.position.set(point.x, 0.31 + 0.1 * Math.sin(time * 2 + i), point.z)
      item.rotation.y = i + time * 0.18
    })
    for (const actor of actors.values()) {
      actor.tag.hidden = true
      actor.root.visible = false
      actor.arrow.visible = false
    }
    for (const q of crew) {
      if (!actors.has(q.id)) {
        const a = player(scene)
        a.armour.visible = true
        a.dress(q.look)
        a.tag = document.createElement('span')
        a.tag.className = 'rival'
        ui.append(a.tag)
        a.labelPoint = new T.Vector3()

        a.pos = new T.Vector3(q.x, q.y, q.z)
        a.arrow = new T.Mesh(
          new T.BoxGeometry(0.035, 0.035, 1.2),
          new T.MeshBasicMaterial({ color: 0xffcc45 }),
        )
        scene.add(a.arrow)
        actors.set(q.id, a)
      }
      const a = actors.get(q.id)
      a.root.visible = q.id !== p.id && q.hp > 0
      const v = a.labelPoint.copy(a.pos)
      v.y += 0.6
      v.project(camera)
      if (a.root.visible && v.z < 1 && v.z > 0) {
        a.tag.hidden = false
        a.tag.classList.toggle('speaking', speaking(q.id))
        a.tag.style.left = 50 + v.x * 50 + '%'
        a.tag.style.top = 50 - v.y * 50 + '%'
        a.tag.textContent = (q.name || '#' + (q.slot + 1)) + '  ♥ ' + q.hp
      }
      const moving = Math.hypot(a.pos.x - q.x, a.pos.z - q.z) > 0.08
      a.pos.lerp(q, Math.min(1, dt * 12))

      const f = (now - (q.shot?.at || 0)) / 420
      if (q.shot?.bow && f >= 0 && f < 1) {
        const s = q.shot
        a.arrow.visible = true
        a.arrow.position
          .set(s.x, s.y - 0.12, s.z)
          .lerp({ x: s.tx, y: s.ty, z: s.tz }, f)
        a.arrow.lookAt(s.tx, s.ty, s.tz)
      }
      a.animate({
        position: a.pos,
        yaw: q.yaw,
        pitch: q.pitch,
        time,
        dt,
        jump: 0,
        walking: moving,
        swimming: q.swimming,
        tool: q.tool,
        swing: f < 1 ? Math.sin(f * Math.PI) : 0,
        charge: 0,
      })
    }
    if (p.hp < lastHP) {
      toast('−' + (lastHP - p.hp) + ' ❤️')
      tone(110)
    }
    lastHP = p.hp
    flash -= dt
    if (flash < 0) note.textContent = ''
    $('#battleStats').textContent =
      '❤️ ' +
      p.hp +
      '   🛡️   🍗 100   💧 100   •   ' +
      t('Alive') +
      ' ' +
      crew.filter((q) => q.hp).length
    $('#battleStock').textContent = '🪵 ' + p.wood + '    ⚙️ ' + p.scrap
    $('#battleBow').textContent =
      '1 🏹 ' + (p.bow === 2 ? 'II ' : '') + '×' + p.arrows
    $('#battleSword').textContent = '2 🗡️' + (p.sword === 2 ? ' II' : '')
    $('#battleHeal').textContent = 'H 🩹 ' + p.bandages
    $('#battleBow').classList.toggle('chosen', tool === 'bow')
    $('#battleSword').classList.toggle('chosen', tool === 'sword')
    for (const [item, [w, s]] of Object.entries(costs))
      $('#buy' + item).disabled =
        p.wood < w || p.scrap < s || (item !== 'arrows' && p[item] === 2)
    ocean(
      time,
      preferences.quality,
      mobile ? 0.75 : 1,
      elapsed,
      camera.position,
    )
    renderer.render(scene, camera)
  }
  return {
    frame,
    pose: () => ({
      round,
      dashId,
      x: camera.position.x,
      y: camera.position.y,
      z: camera.position.z,
      yaw,
      pitch,
      tool,
      name: $('#nameTag').textContent,
      look: appearance(),
    }),
  }
}
