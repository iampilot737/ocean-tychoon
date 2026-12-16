import { batchStatic } from './batching.js'
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { t } from './language'
import { group, makeHook, makeHammer, makeBow, makeSword } from './models'

export const treasures = ['Sun crown', 'Pearl circlet', 'Coral horns']
let unlocked = 0
try {
  unlocked = Number(localStorage.getItem('ocean-treasure')) & 7
} catch {}
export const found = (i) => !!(unlocked & (1 << i))
export function claim(i) {
  unlocked |= 1 << i
  values[4] = 3 + i
  try {
    localStorage.setItem('ocean-treasure', String(unlocked))
    localStorage.setItem('ocean-avatar', JSON.stringify(values))
    return true
  } catch {
    return false
  }
}
const choices = {
  'Skin tone': ['#ffcc9f', '#e8a16c', '#bb7047', '#85452d', '#522e24'],
  'Hair colour': ['#2d2024', '#663924', '#ad4c28', '#f2bb59', '#dce4f5'],
  'Shirt colour': ['#154179', '#209483', '#da465e', '#9355bd', '#fbe8bc'],
  'Life jacket': ['#ff6818', '#ffd23c', '#0ba2c5', '#74c53e', '#d83562'],
  Headwear: ['Sun hat', 'Beanie', 'None', ...treasures],
}
const values = [1, 0, 0, 0, 0]
try {
  const saved = JSON.parse(localStorage.getItem('ocean-avatar'))
  Object.values(choices).forEach((options, i) => {
    if (
      Number.isInteger(saved?.[i]) &&
      options[saved[i]] &&
      (i !== 4 || saved[i] < 3 || found(saved[i] - 3))
    )
      values[i] = saved[i]
  })
} catch {}
export const appearance = () => [...values]
const dark = 0x182c45,
  white = 0xfff5d8
function shape(parent, geo, c, x, y, z) {
  const m = new T.Mesh(
    geo,
    c.isMaterial ? c : new T.MeshStandardMaterial({ color: c }),
  )
  parent.add(m)
  m.position.set(x, y, z)
  m.castShadow = true
  return m
}
function oval(p, c, x, y, z, w, h, d) {
  const m = shape(p, new T.SphereGeometry(1, 20, 14), c, x, y, z)
  m.scale.set(w, h, d)
  return m
}
function block(p, c, x, y, z, w, h, d, r = 0.04) {
  return shape(p, new RoundedBoxGeometry(w, h, d, 2, r), c, x, y, z)
}
function disc(p, c, y, a, b, h) {
  return shape(p, new T.CylinderGeometry(a, b, h, 32), c, 0, y, 0)
}
function sailor(parent) {
  const mats = values.slice(0, 4).map(() => new T.MeshStandardMaterial())
  const [skin, hair, shirt, vest] = mats
  const root = group(parent),
    torso = group(root, 0, 0.67, 0)
  block(torso, shirt, 0, 0.28, 0, 0.51, 0.58, 0.33, 0.12)
  block(torso, vest, 0, 0.32, 0.115, 0.57, 0.5, 0.2, 0.07)
  for (let y of [0.17, 0.26])
    block(torso, dark, 0, y, 0, 0.576, 0.044, 0.483, 0.02)
  block(torso, white, 0, 0.45, 0.22, 0.41, 0.065, 0.02)
  disc(torso, skin, 0.586, 0.112, 0.112, 0.19)
  const head = group(torso, 0, 0.91, 0)
  block(head, skin, 0, 0, 0, 0.59, 0.615, 0.56, 0.21)
  oval(head, hair, 0, 0.17, 0.065, 0.343, 0.26, 0.286)
  oval(head, hair, 0, 0.04, 0.204, 0.31, 0.25, 0.145)
  for (const side of [-1, 1]) {
    block(torso, vest, 0.16 * side, 0.33, -0.152, 0.242, 0.52, 0.16, 0.06)
    block(torso, white, 0.16 * side, 0.45, -0.235, 0.167, 0.066, 0.02)
    oval(head, skin, 0.29 * side, -0.025, 0, 0.064, 0.084, 0.058)
    oval(head, hair, 0.267 * side, 0.118, -0.043, 0.055, 0.14, 0.157)
    oval(head, 0x211d23, 0.115 * side, 0, -0.279, 0.029, 0.046, 0.014)
    oval(head, white, 0.115 * side - 0.006, 0.015, -0.292, 0.009, 0.01, 0.006)
    block(
      head,
      hair,
      0.115 * side,
      0.087,
      -0.274,
      0.08,
      0.018,
      0.022,
      0.009,
    ).rotation.z = side * 0.09
  }
  for (let i = -2; i <= 2; i++)
    oval(head, hair, i * 0.088, 0.213, -0.186, 0.095, 0.08, 0.1).rotation.z =
      0.36
  shape(
    head,
    new T.TorusGeometry(0.065, 0.009, 8, 20, Math.PI),
    0x703628,
    0,
    -0.093,
    -0.281,
  ).rotation.z = Math.PI
  const hat = group(head),
    cap = group(head)
  disc(hat, 0xf8ce79, 0.22, 0.469, 0.483, 0.048)
  disc(hat, 0xeeb450, 0.318, 0.29, 0.356, 0.166)
  disc(hat, shirt, 0.28, 0.344, 0.36, 0.065)
  oval(cap, shirt, 0, 0.267, 0, 0.35, 0.24, 0.35)
  disc(cap, shirt, 0.206, 0.37, 0.368, 0.12)
  oval(cap, white, 0, 0.53, 0, 0.08, 0.08, 0.08)
  const arms = [],
    legs = []
  for (const side of [-1, 1]) {
    const arm = group(torso, side * 0.34, 0.474, 0)
    arm.rotation.z = side * 0.11
    block(arm, shirt, 0, -0.091, 0, 0.182, 0.321, 0.206, 0.087)
    block(arm, white, 0, -0.195, 0, 0.187, 0.043, 0.21)
    block(arm, skin, 0, -0.329, 0, 0.138, 0.24, 0.159, 0.06)
    oval(arm, skin, 0, -0.46, 0, 0.089, 0.102, 0.092)
    const leg = group(root, 0.145 * side, 0.674, 0)
    block(leg, dark, 0, -0.126, 0, 0.255, 0.35, 0.309, 0.07)
    block(leg, skin, 0, -0.389, 0, 0.18, 0.257, 0.19, 0.055)
    block(leg, shirt, 0, -0.563, -0.035, 0.227, 0.18, 0.326, 0.064)
    block(leg, white, 0, -0.633, -0.035, 0.234, 0.061, 0.332, 0.027)
    legs.push(leg)
    arms.push(arm)
  }
  const prizes = treasures.map((_, i) => {
    const band = group(head)
    const color = [0xffc131, 0x19d8ce, 0xff5269][i]
    disc(band, color, 0.26, 0.37, 0.371, 0.085)
    for (let j = 0; j < 10; j++) {
      const a = (j * Math.PI) / 5,
        x = 0.34 * Math.sin(a),
        z = 0.34 * Math.cos(a)
      if (i === 0)
        shape(
          band,
          new T.ConeGeometry(0.095, j % 2 ? 0.14 : 0.22, 5),
          color,
          x,
          0.36,
          z,
        )
      if (i === 1) oval(band, 0xfff9ef, x, 0.31, z, 0.071, 0.071, 0.071)
    }
    if (i === 2)
      for (const sign of [-1, 1]) {
        block(band, color, 0.32 * sign, 0.42, 0, 0.085, 0.41, 0.09).rotation.z =
          -sign * 0.34
        block(
          band,
          0xff9875,
          0.46 * sign,
          0.48,
          0,
          0.075,
          0.24,
          0.08,
        ).rotation.z = -sign * 0.96
      }
    oval(
      band,
      [0xeb324c, 0x3486ff, 0xffdd69][i],
      0,
      0.27,
      0.38,
      0.075,
      0.096,
      0.045,
    )
    return band
  })
  const style = { flat: false, palette: mats }
  for (const part of [hat, cap, ...prizes, ...arms, ...legs])
    batchStatic(part, [], style)
  batchStatic(head, [hat, cap, ...prizes], style)
  batchStatic(torso, [head, ...arms], style)
  function dress(outfit = values) {
    Object.values(choices)
      .slice(0, 4)
      .forEach((list, i) => mats[i].color.set(list[outfit[i]]))
    prizes.forEach((p, i) => (p.visible = outfit[4] === 3 + i))
    hat.visible = outfit[4] === 0
    cap.visible = outfit[4] === 1
  }
  dress()
  return { root, arms, legs, torso, head, dress }
}

export function player(scene) {
  const a = sailor(scene)
  const armour = group(a.torso)
  armour.name = 'Scrap plate'
  armour.visible = false
  const steel = new T.MeshStandardMaterial({
    color: 0x7d99ac,
    metalness: 0.28,
    roughness: 0.48,
  })
  for (const side of [-1, 1]) {
    for (let j = 0; j < 3; j++)
      block(
        armour,
        steel,
        0,
        0.165 + j * 0.15,
        side * 0.237,
        0.58,
        0.158,
        0.074,
        0.036,
      )
    block(armour, steel, side * 0.33, 0.54, 0, 0.227, 0.145, 0.31, 0.055)
    for (let y of [0.16, 0.46])
      for (let x of [-0.21, 0.21])
        oval(armour, 0xffc15c, x, y, side * 0.28, 0.025, 0.025, 0.012)
    block(armour, dark, 0, 0.34, side * 0.28, 0.18, 0.19, 0.022)
    block(
      armour,
      0xffc15c,
      0,
      0.34,
      side * 0.296,
      0.087,
      0.087,
      0.021,
    ).rotation.z = Math.PI / 4
  }
  batchStatic(armour, [], { flat: false, palette: [steel] })
  const grip = group(a.arms[1], 0, -0.46, 0)
  const hook = makeHook(grip),
    hammer = makeHammer(grip),
    bow = makeBow(grip),
    sword = makeSword(grip)
  bow.visible = false
  hook.scale.setScalar(0.72)
  hook.position.y = -0.04
  const rod = group(grip)
  disc(rod, 0xc89041, 0.9, 0.013, 0.035, 2.16)
  disc(rod, dark, -0.02, 0.046, 0.046, 0.43)
  for (const h of [0.24, 0.9, 1.5, 1.95])
    disc(rod, dark, h, 0.035 - h * 0.009, 0.035 - h * 0.009, 0.044)
  batchStatic(rod, [], { flat: false })
  const tip = group(rod, 0, 1.98, 0)
  a.root.visible = false
  let stride = 0
  return {
    ...a,
    armour,
    grip,
    tip,
    animate({
      position,
      yaw,
      pitch,
      time,
      dt,
      jump,
      walking,
      swimming,
      sprinting,
      tool,
      swing,
      charge,
      bite,
    }) {
      a.root.position.copy(position)
      a.root.position.y -= 1.62
      a.root.rotation.y = yaw
      a.head.rotation.x = pitch * 0.38
      stride += dt * (sprinting ? 14 : 9)
      const step =
        jump > 0.02
          ? 0.45
          : walking
            ? Math.sin(stride) * (sprinting ? 0.84 : 0.56)
            : 0
      a.legs[0].rotation.x = step
      a.legs[1].rotation.x = -step
      a.torso.position.y =
        0.67 + Math.abs(step) * 0.055 + 0.009 * Math.sin(time * 3)
      a.arms[0].rotation.x = -step * 0.78
      const arm =
        tool === 'rod'
          ? 1.14
          : tool === 'hammer' || tool === 'sword' || tool === 'bow'
            ? 0.68 + swing * 0.8
            : tool === 'hook'
              ? 0.66 + charge * 0.82
              : step * 0.78
      if (swimming) {
        a.arms[0].rotation.x = 1.45 + Math.sin(time * 5) * 0.68
        a.legs[0].rotation.x = Math.sin(time * 6) * 0.5
        a.legs[1].rotation.x = -a.legs[0].rotation.x
      }
      a.arms[1].rotation.x = swimming ? 1.45 - Math.sin(time * 5) * 0.68 : arm
      grip.rotation.x = -arm
      hook.visible = tool === 'hook'
      bow.visible = tool === 'bow'
      sword.visible = tool === 'sword'
      sword.rotation.x = -0.65 - swing * 1.3
      hammer.visible = tool === 'hammer'
      rod.visible = tool === 'rod'
      rod.rotation.x = -1 + pitch * 0.24 - (bite ? 0.18 : 0)
      hammer.rotation.x = -0.45 - swing * 0.97
    },
  }
}

export function setupEditor(avatar) {
  const dialog = document.querySelector('#wardrobe'),
    canvas = document.querySelector('#portrait')
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(33, 460 / 640, 0.1, 12)
  cam.position.set(0, 1.44, -4.35)
  cam.lookAt(0, 1, 0)
  const sun = new T.DirectionalLight(0xffedd8, 2)
  sun.position.set(-3, 5, -4)
  scene.add(new T.HemisphereLight(0xffffff, 0xc3e5ff, 2), sun)
  const input = document.querySelector('#playerName')
  const tag = document.querySelector('#nameTag')
  try {
    input.value = localStorage.getItem('ocean-name') || ''
  } catch {}
  tag.textContent = input.value.trim()
  input.oninput = () => {
    tag.textContent = input.value.trim()
    try {
      localStorage.setItem('ocean-name', tag.textContent)
    } catch {}
  }
  input.onkeydown = (e) => {
    if (e.key === 'Enter' && !e.isComposing) dialog.close()
  }
  const preview = player(scene)
  preview.root.visible = true
  preview.grip.visible = false
  preview.root.rotation.y = 0.27
  let renderer
  const draw = () => renderer.render(scene, cam)
  function renderOptions() {
    const list = document.querySelector('#colours')
    list.replaceChildren()
    Object.entries(choices).forEach(([label, opts], i) => {
      const row = document.createElement('div')
      const title = document.createElement('div')
      title.textContent = t(label)
      row.append(title)
      opts.forEach((v, j) => {
        const button = document.createElement('button')
        button.setAttribute('aria-pressed', String(values[i] === j))
        if (i === 4) button.textContent = t(v)
        else {
          button.style.backgroundColor = v
          button.className = 'swatch'
          button.ariaLabel = t(label) + ' ' + (j + 1)
        }
        if (i === 4 && j >= 3 && !found(j - 3)) {
          button.disabled = true
          button.textContent = '🔒 ' + t(v)
        }
        button.onclick = () => {
          values[i] = j
          try {
            localStorage.setItem('ocean-avatar', JSON.stringify(values))
          } catch {}
          avatar.dress()
          preview.dress()
          for (const [k, b] of row.querySelectorAll('button').entries())
            b.setAttribute('aria-pressed', String(k === j))
          draw()
        }
        row.append(button)
      })
      list.append(row)
    })
  }
  let dragX
  canvas.onpointerdown = (e) => {
    dragX = e.clientX
    canvas.setPointerCapture(e.pointerId)
  }
  canvas.onpointermove = (e) => {
    if (canvas.hasPointerCapture(e.pointerId)) {
      preview.root.rotation.y -= (e.clientX - dragX) * 0.019
      dragX = e.clientX
      draw()
    }
  }
  document.querySelector('#character').onclick = () => {
    renderer ??= new T.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
    })
    preview.armour.visible = avatar.armour.visible
    renderOptions()
    dialog.showModal()
    draw()
  }
  document.querySelector('#done').onclick = () => dialog.close()
}

// The first-person camera looks over the cuff of the same steel suit.
export function gauntlet(camera) {
  const cuff = group(camera, 0.33, -0.36, -0.49)
  cuff.rotation.x = 1.02
  cuff.rotation.z = -0.25
  cuff.visible = false
  block(cuff, 0x233a56, 0, 0, 0, 0.137, 0.32, 0.147, 0.04)
  for (const i of [-1, 0, 1]) {
    block(cuff, 0x7998ae, 0, 0.085 * i, 0, 0.155, 0.079, 0.157, 0.027)
    for (const x of [-0.05, 0.05])
      oval(cuff, 0xffc15c, x, 0.085 * i, 0.079, 0.01, 0.01, 0.01)
  }
  return batchStatic(cuff, [], { flat: false })
}
