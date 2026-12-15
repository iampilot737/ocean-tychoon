import * as T from 'three'
import { raft, loot, group, makeSword } from './models'
import { player, gauntlet, appearance } from './avatar'
import { turnCamera } from './settings'
import { t } from './language'
import { raftCentres, onRaft, salvage, costs } from './battle'
import { batchStatic } from './batching'

function makeBow(parent) {
  const bow = group(parent)
  function curve(points, r, colour) {
    const path = new T.CatmullRomCurve3(
      points.map(([y, z]) => new T.Vector3(0, y, z)),
    )
    bow.add(
      new T.Mesh(
        new T.TubeGeometry(path, 24, r, 7),
        new T.MeshStandardMaterial({ color: colour }),
      ),
    )
  }
  curve(
    [
      [-0.7, 0.16],
      [-0.48, 0.015],
      [0, -0.08],
      [0.48, 0.015],
      [0.7, 0.16],
    ],
    0.034,
    0xcb702c,
  )
  curve(
    [
      [-0.7, 0.16],
      [0, 0.23],
      [0.7, 0.16],
    ],
    0.006,
    0xffffff,
  )
  curve(
    [
      [-0.14, -0.071],
      [0, -0.08],
      [0.14, -0.071],
    ],
    0.045,
    0x233759,
  )
  for (const side of [-1, 1])
    curve(
      [
        [side * 0.44, -0.001],
        [side * 0.49, 0.02],
      ],
      0.042,
      0xffcb46,
    )
  return batchStatic(bow)
}
const $ = (s) => document.querySelector(s)
export function arena({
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
    dead = false,
    elapsed = 0,
    flash = 0,
    lastHP = 100,
    swing = 0
  const keys = new Set()
  const bag = $('#battleCraft')
  const note = $('#battleNote')
  function toast(msg) {
    note.textContent = msg
    flash = 1.4
  }
  function act(type, item) {
    if (dead || get().world.battle.finished || elapsed < 0) return
    if (type === 'attack') {
      swing = 1
      tone(tool === 'bow' ? 490 : 180)
    }
    connection.action({ type, item }, (result) => {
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
  function command(id) {
    if (id === 'bow' || id === 'sword') tool = id
    else if (id === 'menu') {
      bag.hidden = !bag.hidden
      if (!bag.hidden) document.exitPointerLock?.()
      else lock()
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
    Digit1: 'bow',
    Digit2: 'sword',
    KeyE: 'fetch',
    KeyH: 'heal',
    KeyC: 'menu',
    Space: 'jump',
  }
  window.onkeydown = (e) => {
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
    if (!mobile && bag.hidden) turn(e.movementX, e.movementY)
  }
  canvas.onmousedown = (e) => {
    if (!mobile && bag.hidden) {
      lock()
      if (e.button === 0) act('attack')
    }
  }
  canvas.style.touchAction = 'none'
  const touches = new Map()
  canvas.onpointerdown = (e) => {
    if (!mobile) return
    canvas.setPointerCapture(e.pointerId)
    touches.set(e.pointerId, {
      x: e.clientX,
      y: e.clientY,
      move: e.clientX < innerWidth * 0.42,
    })
  }
  canvas.onpointermove = (e) => {
    const q = touches.get(e.pointerId)
    if (!q) return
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
      if (Math.hypot(camera.position.x - p.x, camera.position.z - p.z) > 4)
        camera.position.set(p.x, p.y, p.z)
    }
    const now = world.clock + performance.now() - received
    elapsed = (now - b.start) / 1000
    const pos = camera.position
    dead = p.hp <= 0
    const done = dead || b.finished
    if (done || elapsed < 0) {
      $('#battleResult').hidden = false
      $('#battleResult').textContent = b.finished
        ? b.winner === p.id
          ? '🏆 ' + t('You won!')
          : t('Winner • {0}', b.name || '—')
        : dead
          ? t('Eliminated')
          : Math.ceil(-elapsed)
      if (done) {
        bag.hidden = true
        if (document.pointerLockElement) document.exitPointerLock()
      }
    } else {
      $('#battleResult').hidden = true
      const side = stickX + keys.has('KeyD') - keys.has('KeyA'),
        forward = -stickY + keys.has('KeyW') - keys.has('KeyS')
      const speed =
        (dt *
          (onRaft(pos.x, pos.z) ? (keys.has('ShiftLeft') ? 6 : 4.5) : 3.5)) /
        Math.max(1, Math.hypot(side, forward))
      pos.x += speed * (side * Math.cos(yaw) - forward * Math.sin(yaw))
      pos.z += speed * (-side * Math.sin(yaw) - forward * Math.cos(yaw))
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
        a.bow = makeBow(a.grip)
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
        a.tag.style.left = 50 + v.x * 50 + '%'
        a.tag.style.top = 50 - v.y * 50 + '%'
        a.tag.textContent = (q.name || '#' + (q.slot + 1)) + '  ♥ ' + q.hp
      }
      const moving = Math.hypot(a.pos.x - q.x, a.pos.z - q.z) > 0.08
      a.pos.lerp(q, Math.min(1, dt * 12))
      a.bow.visible = q.tool === 'bow'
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
