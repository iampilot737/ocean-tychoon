import * as T from 'three'
import { group } from './models'
import { batchStatic } from './batching'
import { player, found, claim, treasures } from './avatar'
import { t } from './language'

const names = ['Sun Cay', 'Pearl Bay', 'Coral Key']
function shape(parent, geo, color, x, y, z) {
  const m = new T.Mesh(
    geo,
    new T.MeshStandardMaterial({ color, flatShading: true }),
  )
  m.position.set(x, y, z)
  parent.add(m)
  return m
}
function box(p, c, x, y, z, w, h, d) {
  return shape(p, new T.BoxGeometry(w, h, d), c, x, y, z)
}
function island(scene, i) {
  const root = group(scene, (i - 1) * 16, 0, -20)
  const sand = [0xffd17b, 0xffedd1, 0xffb59d][i]
  shape(root, new T.CylinderGeometry(5, 7, 1.7, 28), sand, 0, -0.15, 0)
  shape(
    root,
    new T.CylinderGeometry(3.7, 4.4, 0.4, 20),
    0x72bd49,
    0,
    0.8,
    -1.25,
  )
  for (const [x, z, h] of [
    [-2, -1, 3 + i * 0.4],
    [2, -2, 4 - i * 0.4],
    [3, 0, 2.4],
  ]) {
    const trunk = group(root, x, 0.9, z)
    trunk.rotation.z = -x * 0.074
    shape(
      trunk,
      new T.CylinderGeometry(0.12, 0.24, h, 8),
      0x99532d,
      0,
      h / 2,
      0,
    )
    for (let j = 0; j < 9; j++) {
      const branch = group(trunk, 0, h, 0)
      branch.rotation.y = j * 2.4
      const leaf = shape(
        branch,
        new T.OctahedronGeometry(),
        j % 2 ? 0x21a56b : 0x86cb36,
        1,
        j % 2 ? 0.28 : -0.14,
        0,
      )
      leaf.scale.set(1.52, 0.19, 0.51)
      leaf.rotation.z = j % 2 ? 0.28 : -0.22
    }
    for (const a of [-0.16, 0.16])
      shape(trunk, new T.IcosahedronGeometry(0.22), 0x874433, a, h - 0.2, 0.17)
  }
  for (let j = 0; j < 10; j++) {
    const rock = shape(
      root,
      new T.DodecahedronGeometry(0.44 + (j % 3) * 0.23),
      j % 2 ? 0x536884 : 0x8598a6,
      4.8 * Math.cos(-0.35 * j),
      0.72,
      4.8 * Math.sin(-0.35 * j),
    )
    rock.rotation.x = j
  }
  batchStatic(root)
  return root
}
function skiff(scene) {
  const body = group(scene)
  const hull = shape(
    body,
    new T.CylinderGeometry(1, 0.68, 0.83, 10),
    0x9c4722,
    0,
    0.21,
    0,
  )
  hull.scale.z = 2
  const deck = shape(
    body,
    new T.CylinderGeometry(1, 1, 0.11, 10),
    0xffbc65,
    0,
    0.62,
    0,
  )
  deck.scale.z = 2
  for (const x of [-0.86, 0.86])
    box(body, 0x087796, x, 0.75, 0, 0.13, 0.24, 1.95)
  for (const z of [-0.9, 0.9]) box(body, 0x86411e, 0, 0.78, z, 1.64, 0.14, 0.29)
  batchStatic(body)
  return body
}
export function expedition(home, backdrop, renderer, ocean, onReturn) {
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(51, 1, 0.05, 550)
  scene.fog = home.fog
  const islands = names.map((_, i) => island(scene, i))
  const ship = skiff(scene),
    actor = player(ship)
  actor.root.visible = true
  actor.root.position.y = 0.68
  actor.root.rotation.y = Math.PI
  actor.grip.visible = false
  const chest = group(scene)
  box(chest, 0x992d15, 0, 0.4, 0, 1.55, 0.84, 1)
  box(chest, 0xffab12, 0, 0.82, 0, 1.61, 0.14, 1.08)
  for (const x of [-0.54, 0.54])
    box(chest, 0xffcb34, x, 0.48, 0, 0.14, 0.97, 1.09)
  box(chest, 0xffc134, 0, 0.56, 0.56, 0.26, 0.31, 0.1)
  const shine = new T.PointLight(0xffac27, 9, 4)
  shine.position.y = 1.3
  chest.add(shine)
  const ui = document.createElement('section')
  ui.id = 'voyage'
  document.body.append(ui)
  ui.hidden = true
  const title = document.createElement('strong')
  const nav = document.createElement('div')
  ui.append(title, nav)
  function button(parent, label, action) {
    const el = document.createElement('button')
    el.textContent = label
    el.onclick = action
    parent.append(el)
    return el
  }
  const back = button(ui, '', leave)
  const pins = [0, 1, 2].map((i) => button(ui, '✕', () => dig(i)))
  let target = -1,
    progress = 0,
    buried = 0
  function reset() {
    pins.forEach((p) => (p.hidden = true))
    chest.visible = false
    nav.replaceChildren()
  }
  function choose() {
    reset()
    title.textContent = t('Choose an island')
    target = -1
    progress = 0
    names.forEach((name, i) =>
      button(nav, (found(i) ? '✓ ' : '') + t(name), () => {
        reset()
        target = i
        title.textContent = t('Sailing…') + ' ' + t(name)
        buried = Math.floor(Math.random() * 3)
      }),
    )
  }
  function dock() {
    title.textContent = t('Dig for treasure')
    pins.forEach((p) => (p.hidden = false))
    button(nav, t('Islands'), choose)
  }
  let collectEgg
  function dig(i) {
    pins[i].hidden = true
    if (i !== buried) {
      title.textContent = t('Try another spot')
      return
    }
    pins.forEach((p) => (p.hidden = true))
    chest.visible = true
    chest.position.set(islands[target].position.x + (i - 1) * 2.55, 0.7, -16.7)
    const saved = claim(target)
    actor.dress()
    title.textContent =
      '✨ ' +
      t(treasures[target]) +
      ' • ' +
      t(saved ? 'Equipped' : 'Saving unavailable on this browser')
    const egg = collectEgg(target)
    if (egg) title.textContent += ' • ' + egg
  }
  function leave() {
    if (ui.hidden) return
    ui.hidden = true
    home.add(...backdrop)
    onReturn()
  }
  const point = new T.Vector3()
  return {
    leave,
    start(armoured, onEgg) {
      collectEgg = onEgg
      scene.add(...backdrop)
      actor.dress()
      actor.armour.visible = armoured
      back.textContent = t('Return to raft')
      ui.hidden = false
      choose()
    },
    frame(dt, time, clock, quality, scale) {
      if (target !== -1 && progress < 1) {
        progress = Math.min(1, progress + dt / 4)
        if (progress === 1) dock()
      }
      const u = progress * progress * (3 - 2 * progress)
      const x = target === -1 ? 0 : islands[target].position.x
      ship.position.set(x * u, 0.09 * Math.sin(time * 2), 12 - 23 * u)
      ship.rotation.set(
        0.04 * Math.sin(time * 2),
        -Math.atan2(x, 23) * (1 - u),
        0.055 * Math.sin(time * 1.7),
      )
      cam.aspect = innerWidth / innerHeight
      cam.updateProjectionMatrix()
      const zoom = Math.max(1, 1.25 / cam.aspect)
      cam.position.set(x * u, (10 - 2 * u) * zoom, ship.position.z + 10 * zoom)
      cam.lookAt(x * u, 1, ship.position.z - 6 + 2 * u)
      cam.updateMatrixWorld()
      pins.forEach((p, i) => {
        if (p.hidden) return
        point.set(x + (i - 1) * 2.55, 0.88, -16.7).project(cam)
        p.style.left = (point.x + 1) * 50 + '%'
        p.style.top = (1 - point.y) * 50 + '%'
      })
      ocean(time, quality, scale, clock, cam.position)
      renderer.render(scene, cam)
    },
  }
}
