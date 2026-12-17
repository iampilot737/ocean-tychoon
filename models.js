import { pinOffset, swingAngle } from './hinges.js'
import { batchStatic, instancePool } from './batching.js'
import { height, floorPiece } from './structures.js'
import * as T from 'three'
import { Deck } from './deck'
import { hitRadius, bossScale } from './raids.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
const pi = Math.PI
export function group(parent, x = 0, y = 0, z = 0) {
  let g = new T.Group()
  parent.add(g)
  g.position.set(x, y, z)
  return g
}
function mesh(parent, geo, color, x, y, z) {
  let m = new T.Mesh(
    geo,
    color.isMaterial || Array.isArray(color)
      ? color
      : new T.MeshStandardMaterial({ color, flatShading: true }),
  )
  m.castShadow = m.receiveShadow = true
  parent.add(m)
  m.position.set(x, y, z)
  return m
}
const cube = new T.BoxGeometry()
function box(p, c, x, y, z, w, h, d) {
  let m = mesh(p, cube, c, x, y, z)
  m.scale.set(w, h, d)
  return m
}
function cyl(p, c, x, y, z, r, h, r2 = r) {
  return mesh(p, new T.CylinderGeometry(r, r2, h, 16), c, x, y, z)
}
function tube(p, c, r, ...arr) {
  return mesh(
    p,
    new T.TubeGeometry(
      new T.CatmullRomCurve3(arr.map((a) => new T.Vector3(...a))),
      20,
      r,
      8,
    ),
    c,
    0,
    0,
    0,
  )
}
function wood(color) {
  let canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 96
  let ctx = canvas.getContext('2d')
  ctx.fillStyle = color
  ctx.fillRect(0, 0, 512, 96)
  for (let i = 0; i < 210; i++) {
    ctx.fillStyle = Math.random() < 0.55 ? '#51250826' : '#ffdf9b33'
    ctx.beginPath()
    ctx.ellipse(
      Math.random() * 512,
      Math.random() * 96,
      Math.random() * 120,
      Math.random() * 1.6,
      Math.random() * 0.06 - 0.03,
      0,
      2 * pi,
    )
    ctx.fill()
  }
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return new T.MeshStandardMaterial({ map })
}
const boards = ['#b06632', '#d18a46', '#bc7137', '#df9950', '#a95d2e'].map(wood)
const rope = 0xeaba77,
  iron = 0x344251,
  red = 0xf43d23,
  cream = 0xfff1cf
const items = []
export function loot(p, k) {
  if (items[k]) {
    const g = items[k].clone()
    p.add(g)
    return g
  }
  const g = group(p)
  if (k === 0) {
    for (let i = 0; i < 16; i++) {
      let a = (i * pi) / 8
      box(
        g,
        boards[i % 4],
        0.54 * Math.sin(a),
        0,
        0.54 * Math.cos(a),
        0.215,
        1.32,
        0.07,
      ).rotation.y = a
    }
    cyl(g, boards[4], 0, 0, 0, 0.52, 1.29)
    for (let h of [-0.49, 0, 0.49]) cyl(g, iron, 0, h, 0, 0.59, 0.103)
    cyl(g, 0x502813, 0.24, 0.65, 0, 0.067, 0.04)
  } else if (k === 1) {
    box(g, boards[1], 0, 0, 0, 2, 0.18, 0.47)
  } else if (k === 2) {
    g.rotation.z = 1.3
    cyl(g, 0x8ee9ff, 0, 0, 0, 0.24, 0.82)
    cyl(g, 0xb4f6ff, 0, 0.5, 0, 0.11, 0.2, 0.24)
    cyl(g, red, 0, 0.66, 0, 0.12, 0.13)
    cyl(g, 0x126bd2, 0, 0, 0, 0.25, 0.32)
  } else if (k === 3) {
    for (let a of [-0.55, 0, 0.55]) {
      const l = group(g)
      l.rotation.y = a
      const leaf = mesh(l, new T.OctahedronGeometry(), 0x66c536, 0, 0, -0.3)
      leaf.scale.set(0.31, 0.13, 1)
      box(l, 0xbfea46, 0, 0.09, -0.22, 0.043, 0.04, 1.55)
    }
  } else {
    box(g, boards[4], 0, 0, 0, 1, 1, 1)
    for (let a = 0; a < 4; a++) {
      const s = group(g)
      s.rotation.y = (a * pi) / 2
      for (let y of [-0.46, 0.46]) {
        box(s, boards[3], 0, y, 0.53, 1.12, 0.13, 0.09)
        box(s, boards[1], y, 0, 0.53, 0.13, 0.82, 0.09)
      }
      box(s, boards[1], 0, 0, 0.525, 1.1, 0.14, 0.07).rotation.z = pi / 4
    }
    for (let i = -2; i <= 2; i++)
      box(g, boards[2], 0, 0.51, i * 0.19, 1, 0.06, 0.18)
  }
  if (k !== 1) batchStatic(g)
  items[k] = g.clone()
  return g
}
export function raft(scene) {
  const deck = group(scene),
    props = group(deck)
  const plank = new RoundedBoxGeometry(1.987, 0.22, 0.387, 1, 0.032)
  let grid = new Deck()
  const foundations = group(deck)
  const nail = new T.CylinderGeometry(0.025, 0.025, 0.006, 8)
  const nailMaterial = new T.MeshStandardMaterial({ color: iron })
  let support, planks, nails
  function foundation({ x, z }) {
    support(x, 0.15, z, 1.97, 0.38, 1.97)
    for (let n = -2; n <= 2; n++) {
      planks[Math.floor(Math.random() * 4)](x, 0.43, z + n * 0.4)
      for (const side of [-0.84, 0.84]) nails(x + side, 0.541, z + n * 0.4)
    }
  }
  function setupDeck() {
    for (const m of foundations.children) m.dispose()
    foundations.clear()
    support = instancePool(foundations, cube, boards[4], 32)
    planks = boards
      .slice(0, 4)
      .map((mat) => instancePool(foundations, plank, mat, 48))
    nails = instancePool(foundations, nail, nailMaterial, 320, false)
    for (const tile of grid.tiles.values()) foundation(tile)
  }
  setupDeck()
  const ghost = group(deck)
  ghost.visible = false
  const tint = new T.MeshBasicMaterial({
    transparent: true,
    opacity: 0.58,
    depthWrite: false,
  })
  for (let i = -2; i <= 2; i++) {
    const board = mesh(ghost, plank, tint, 0, 0.43, i * 0.4)
    board.castShadow = false
  }
  const outline = new T.MeshBasicMaterial()
  for (const edge of [-0.98, 0.98]) {
    box(ghost, outline, edge, 0.545, 0, 0.04, 0.025, 2).castShadow = false
    box(ghost, outline, 0, 0.545, edge, 2, 0.025, 0.04).castShadow = false
  }
  const corners = group(deck)
  for (let i of [-3.8, 3.8])
    for (let j of [-3.8, 3.8]) {
      cyl(corners, boards[4], i, 0.52, j, 0.16, 1.18)
      for (let k = 0; k < 3; k++)
        cyl(corners, rope, i, 0.83 + k * 0.075, j, 0.177, 0.066)
    }
  batchStatic(corners)
  const mast = group(props, 0, 0.54, -1.7)
  cyl(mast, boards[4], 0, 3.26, 0, 0.096, 6.52, 0.15)
  for (let y of [1.45, 5.56])
    cyl(mast, boards[4], 0, y, 0, 0.078, 5.36).rotation.z = pi / 2
  for (let y of [0, 1.45, 5.56])
    for (let i = 0; i < 5; i++)
      cyl(mast, rope, 0, y + i * 0.065, 0, 0.17, 0.063)
  for (let x of [-3.8, 3.8]) {
    tube(
      mast,
      0x704727,
      0.032,
      [0, 5.94, 0],
      [x * 0.48, 3, -1],
      [x, 0.36, -2.1],
    )
    tube(
      mast,
      0x704727,
      0.03,
      [Math.sign(x) * 2.59, 5.56, 0],
      [x * 0.82, 2.7, 2.1],
      [x, 0.36, 5.5],
    )
  }
  batchStatic(mast)
  const sail = new T.PlaneGeometry(4.9, 4, 36, 24)
  sail.clearGroups()
  sail.addGroup(0, 3 * 216, 0)
  sail.addGroup(3 * 216, 18 * 216, 1)
  sail.addGroup(21 * 216, 3 * 216, 0)
  const cloth = mesh(
    mast,
    sail,
    [red, cream].map(
      (color) => new T.MeshStandardMaterial({ color, side: T.DoubleSide }),
    ),
    0,
    3.51,
    0.09,
  )
  const emblem = document.createElement('canvas')
  emblem.width = emblem.height = 512
  const ctx = emblem.getContext('2d')
  ctx.fillStyle = '#fff1cf'
  ctx.fillRect(0, 0, 512, 512)
  ctx.strokeStyle = '#123d55'
  ctx.lineWidth = 3.7
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.translate(124, 91)
  ctx.scale(5.5, 6.8)
  ctx.stroke(
    new Path2D(
      'M29 8A5 5 0 1 1 19 8A5 5 0 1 1 29 8M24 14V42M14 19H34M4 29Q24 56 44 29M4 36V28L11 30M37 30L44 28V36',
    ),
  )
  const logo = new T.CanvasTexture(emblem)
  logo.colorSpace = T.SRGBColorSpace
  cloth.material[1].color.set(0xffffff)
  cloth.material[1].map = logo
  const flag = mesh(
    mast,
    new T.PlaneGeometry(1.65, 0.68, 14, 3),
    new T.MeshStandardMaterial({ color: red, side: T.DoubleSide }),
    0.83,
    6.12,
    0,
  )
  const ring = group(props, 1.92, 1.12, 3.89)
  for (let i = 0; i < 8; i++)
    mesh(
      ring,
      new T.TorusGeometry(0.6, 0.168, 12, 14, pi / 4),
      i % 2 ? red : cream,
      0,
      0,
      0,
    ).rotation.z = (i * pi) / 4
  for (let x of [1.35, 2.5]) cyl(props, boards[4], x, 1, 3.62, 0.09, 1.32)
  let b = loot(props, 0)
  b.position.set(2.78, 1.2, -0.96)
  let c = loot(props, 4)
  c.position.set(-2.53, 1.11, 0.6)
  c.rotation.y = 0.26
  let d = loot(props, 0)
  d.position.set(-2, 1.21, -0.7)
  for (let i = 0; i < 5; i++)
    mesh(
      props,
      new T.TorusGeometry(0.45, 0.059, 8, 32),
      rope,
      -3,
      0.61 + i * 0.09,
      -3,
    ).rotation.x = pi / 2
  return {
    deck,
    props,
    mast,
    get grid() {
      return grid
    },
    reset() {
      ghost.visible = false
      if (grid.tiles.size !== 16) {
        grid = new Deck()
        setupDeck()
      }
    },
    preview(tile, affordable) {
      ghost.visible = !!tile
      if (!tile) return
      ghost.position.set(tile.x, 0, tile.z)
      tint.color.set(affordable ? 0x29ef9e : 0xff5344)
      outline.color.set(affordable ? 0xafffdd : 0xffb5a4)
    },
    build(tile) {
      if (!grid.build(tile)) return false
      foundation(tile)
      return true
    },
    animate(t) {
      deck.position.y = 0.055 * Math.sin(t * 1.5)
      for (let obj of [cloth, flag]) {
        let p = obj.geometry.attributes.position
        for (let i = 0; i < p.count; i++) {
          let x = p.getX(i),
            y = p.getY(i)
          p.setZ(
            i,
            obj === cloth
              ? Math.cos((y * pi) / 4) *
                  (0.73 + 0.09 * Math.sin(x + t * 2)) *
                  (1 - 0.05 * x * x)
              : 0.21 * (x + 0.84) * Math.sin(x * 4 - t * 4),
          )
        }
        p.needsUpdate = true
        obj.geometry.computeVertexNormals()
      }
    },
  }
}
export function makeHook(parent) {
  const h = group(parent)
  tube(
    h,
    iron,
    0.034,
    [0, 0.3, 0],
    [0, -0.13, 0],
    [-0.09, -0.24, 0],
    [-0.22, -0.2, 0],
    [-0.25, -0.04, 0],
  )
  cyl(h, 0xadb7bf, -0.25, 0.01, 0, 0.001, 0.18, 0.052)
  for (let i = 0; i < 8; i++) cyl(h, rope, 0, 0.12 + i * 0.022, 0, 0.047, 0.02)
  mesh(h, new T.TorusGeometry(0.063, 0.023, 8, 24), iron, 0, 0.35, 0)
  return batchStatic(h)
}

export function makeHammer(camera) {
  const tool = group(camera)
  tool.visible = false
  tool.rotation.z = 0.33
  tool.scale.setScalar(0.72)
  box(tool, boards[2], 0, -0.1, 0, 0.07, 0.67, 0.07)
  for (let i = 0; i < 9; i++)
    cyl(tool, rope, 0, -0.2 - i * 0.023, 0, 0.054, 0.021)
  const head = new RoundedBoxGeometry(0.37, 0.14, 0.16, 2, 0.015)
  mesh(tool, head, iron, 0, 0.19, 0)
  for (const x of [-0.19, 0.19])
    box(tool, 0x8ba5b7, x, 0.19, 0, 0.035, 0.15, 0.165)
  return batchStatic(tool)
}

// A compact bamboo rod, with the fishing line anchored at its tip.
export function fishingGear(camera, scene) {
  const rod = group(camera, 0.43, -0.43, -0.75)
  rod.rotation.set(-0.96, 0, 0.19)
  cyl(rod, 0xca8738, 0, 0.83, 0, 0.012, 1.8, 0.032)
  cyl(rod, boards[4], 0, 0, 0, 0.042, 0.42)
  for (const y of [0.2, 0.63, 1.05, 1.4, 1.71]) {
    cyl(rod, iron, 0, y, 0, 0.034 - y * 0.01, 0.044)
    mesh(
      rod,
      new T.TorusGeometry(0.035, 0.006, 8, 16),
      cream,
      0,
      y,
      0.044,
    ).rotation.x = pi / 2
  }
  cyl(rod, iron, 0.055, 0.16, 0.07, 0.092, 0.05).rotation.z = pi / 2
  cyl(rod, rope, 0.085, 0.16, 0.07, 0.065, 0.035).rotation.z = pi / 2
  batchStatic(rod)
  const tip = group(rod, 0, 1.71, 0.044)
  const float = group(scene)
  cyl(float, red, 0, 0.07, 0, 0.108, 0.15, 0.14)
  cyl(float, cream, 0, -0.065, 0, 0.14, 0.12, 0.075)
  cyl(float, iron, 0, 0.22, 0, 0.024, 0.2)
  cyl(
    float,
    new T.MeshBasicMaterial({ color: 0xffdd25 }),
    0,
    0.32,
    0,
    0.04,
    0.08,
  )
  const line = cyl(
    scene,
    new T.MeshBasicMaterial({ color: 0xf8f4ce }),
    0,
    0,
    0,
    0.007,
    1,
  )
  line.castShadow = false
  const ripple = mesh(
    float,
    new T.RingGeometry(0.93, 1, 48),
    new T.MeshBasicMaterial({
      color: 0xc0fbff,
      transparent: true,
      side: T.DoubleSide,
    }),
    0,
    0,
    0,
  )
  ripple.rotation.x = -pi / 2
  rod.visible = line.visible = float.visible = false
  return { rod, tip, float, line, ripple }
}

export function campfire(deck) {
  const base = group(deck)
  cyl(base, iron, 0, 0.07, 0, 0.66, 0.14)
  const flames = []
  for (let i = 0; i < 10; i++) {
    const a = (i * pi) / 5
    const stone = mesh(
      base,
      new T.DodecahedronGeometry(0.19),
      i % 2 ? 0x677381 : 0x959390,
      0.56 * Math.cos(a),
      0.18,
      0.56 * Math.sin(a),
    )
    stone.scale.y = 0.78
    const fire = mesh(
      base,
      new T.ConeGeometry(0.16, 0.46, 6),
      new T.MeshBasicMaterial({ color: i % 2 ? 0xffbd25 : 0xff5925 }),
      0.24 * Math.cos(a),
      0.46,
      0.24 * Math.sin(a),
    )
    fire.castShadow = false
    flames.push(fire)
  }
  for (let a of [-0.7, 0.7])
    box(base, boards[4], 0, 0.25, 0, 1, 0.14, 0.17).rotation.y = a
  for (let x of [-0.47, 0.47]) cyl(base, iron, x, 0.5, 0, 0.04, 0.85)
  cyl(base, iron, 0, 0.8, 0, 0.025, 1.26).rotation.z = pi / 2
  const fish = group(base, 0, 0.8, 0)
  const body = mesh(fish, new T.SphereGeometry(0.18, 14, 10), 0x55bbd9, 0, 0, 0)
  body.scale.set(1.68, 0.94, 0.55)
  const tail = mesh(
    fish,
    new T.ConeGeometry(0.16, 0.21, 4),
    0x347e9a,
    -0.33,
    0,
    0,
  )
  tail.rotation.z = -pi / 2
  for (let z of [-0.075, 0.075])
    mesh(fish, new T.SphereGeometry(0.029, 8, 6), iron, 0.17, 0.045, z)
  fish.visible = false
  return {
    base,
    animate(t, s) {
      flames.forEach((f, i) => {
        f.scale.y =
          0.7 + 0.34 * Math.sin(10 * t + i * 4) + 0.15 * Math.cos(17 * t + i)
        f.position.y = 0.29 + 0.21 * f.scale.y
        f.rotation.z = 0.22 * Math.sin(7 * t + i)
      })
      fish.visible = s.remaining > 0 || s.stock > 0
      fish.rotation.x = s.remaining > 0 ? t * 2 : 0
      body.material.color.set(s.stock ? 0xda6a1d : 0x55bbd9)
    },
  }
}

export function purifier(deck) {
  const base = group(deck)
  box(base, boards[4], 0, 0.11, 0, 1.28, 0.22, 0.91)
  for (const x of [-0.33, 0.33]) cyl(base, iron, x, 0.23, 0, 0.31, 0.12)
  cyl(base, 0x2576a3, -0.33, 0.67, 0, 0.28, 0.86)
  for (const y of [0.36, 0.98]) cyl(base, cream, -0.33, y, 0, 0.291, 0.08)
  cyl(base, iron, -0.33, 1.12, 0, 0.32, 0.1)
  tube(
    base,
    0xe59243,
    0.055,
    [-0.33, 1.13, 0],
    [-0.33, 1.46, 0],
    [0.33, 1.46, 0],
    [0.33, 1.12, 0],
  )
  cyl(
    base,
    new T.MeshStandardMaterial({
      color: 0xaceeff,
      transparent: true,
      opacity: 0.33,
      depthWrite: false,
    }),
    0.33,
    0.68,
    0,
    0.275,
    0.84,
  )
  cyl(base, iron, 0.33, 1.1, 0, 0.295, 0.09)
  const water = cyl(base, 0x00beff, 0.33, 0.3, 0, 0.257, 1)
  const lamp = mesh(
    base,
    new T.SphereGeometry(0.064, 10, 8),
    new T.MeshBasicMaterial(),
    -0.33,
    0.67,
    0.275,
  )
  const tap = cyl(base, iron, 0.33, 0.39, 0.32, 0.047, 0.24)
  tap.rotation.x = pi / 2
  cyl(base, red, 0.33, 0.48, 0.38, 0.07, 0.05)
  return {
    base,
    animate(t, s) {
      const h =
        0.025 + (0.74 * (s.stock + (s.stock < 3 ? s.elapsed / 30 : 0))) / 3
      water.scale.y = h
      water.position.y = 0.29 + h / 2
      lamp.material.color.set(s.stock ? 0x71ff71 : 0xffc944)
    },
  }
}

const gold = 0xffc239,
  teal = 0x078d97
const windowGlass = new T.MeshStandardMaterial({
  color: 0x91efff,
  transparent: true,
  opacity: 0.19,
  roughness: 0.12,
  depthWrite: false,
})
export function building(parent, id) {
  if (id === 'water') return purifier(parent)
  if (id === 'fire') return campfire(parent)
  const base = group(parent)
  let animate = () => {}
  if (id === 'net') {
    for (const side of [-1, 1]) {
      box(base, boards[1], side * 0.96, -0.38, 1.66, 0.11, 0.16, 2.74)
      box(base, boards[0], 0, -0.38, 2 + side * 0.96, 2, 0.16, 0.12)
      cyl(base, teal, side * 0.92, -0.05, 0.72, 0.09, 0.9)
      cyl(base, gold, side * 0.92, 0.35, 0.72, 0.105, 0.13)
    }
    for (let i = -4; i <= 4; i++) {
      box(base, rope, i * 0.2, -0.43, 2, 0.035, 0.035, 1.95)
      box(base, rope, 0, -0.43, 2 + i * 0.2, 1.95, 0.035, 0.035)
    }
    const pile = Array.from({ length: 10 }, (_, i) =>
      box(
        base,
        boards[i % 4],
        ((i % 3) - 1) * 0.47,
        -0.3 + i * 0.045,
        1.6 + (i % 2) * 0.7,
        0.45,
        0.19,
        0.56,
      ),
    )
    animate = (_, s) =>
      pile.forEach((p, i) => (p.visible = i < (s.haul?.length || 0)))
  } else if (floorPiece({ id })) {
    for (let i = 0; i < 6; i++)
      box(
        base,
        boards[i % 4],
        0,
        height - 0.065,
        (i - 2.5) / 3,
        1.99,
        0.13,
        0.326,
      )
    for (const x of [-0.82, 0.82]) {
      box(base, boards[4], x, height - 0.19, 0, 0.14, 0.14, 1.99)
      if (id === 'beam')
        for (const z of [-0.82, 0.82]) {
          box(
            base,
            boards[0],
            x,
            (height - 0.19) / 2,
            z,
            0.16,
            height - 0.19,
            0.16,
          )
          for (const y of [0.12, height - 0.38])
            box(base, iron, x, y, z, 0.195, 0.18, 0.195)
          box(
            base,
            boards[2],
            x * 0.7,
            height - 0.49,
            z,
            0.1,
            0.74,
            0.12,
          ).rotation.z = (Math.sign(x) * Math.PI) / 4
        }
    }
  } else if (id === 'stairs') {
    for (let i = 0; i < 10; i++) {
      box(
        base,
        boards[i % 4],
        0,
        ((i + 1) * height) / 10 - 0.065,
        (i - 4.5) * 0.2,
        1.87,
        0.13,
        0.235,
      )
    }
    for (const x of [-0.8, 0.8]) {
      box(
        base,
        boards[4],
        x,
        height / 2 - 0.08,
        0,
        0.12,
        0.18,
        Math.hypot(height, 2),
      ).rotation.x = -Math.atan(height / 2)
      for (const z of [-0.84, 0.84])
        cyl(base, boards[0], x, ((z + 1) * height) / 2 + 0.38, z, 0.058, 1.02)
      cyl(
        base,
        rope,
        x,
        height / 2 + 0.87,
        0,
        0.043,
        Math.hypot(height, 2),
      ).rotation.x = Math.atan(2 / height)
    }
  } else if (id === 'window') {
    // Keep the view clear at standing eye height on both sides.
    for (const x of [-0.91, 0.91])
      box(base, boards[4], x, 1.23, 0, 0.16, 2.46, 0.18)
    for (let i = 0; i < 4; i++)
      box(base, boards[i % 3], 0, 0.1 + i * 0.2, 0, 1.66, 0.197, 0.11)
    for (const y of [0.85, 2.37])
      box(base, boards[1], 0, y, 0, 1.99, 0.16, 0.28)
    for (const x of [-0.81, 0, 0.81])
      box(base, teal, x, 1.61, 0, 0.055, 1.36, 0.1)
    box(base, teal, 0, 2, 0, 1.66, 0.055, 0.1)
    batchStatic(base)
    // Add after batching so the opaque wood material never replaces glass.
    box(base, windowGlass, 0, 1.61, 0, 1.64, 1.36, 0.025).castShadow = false
  } else if (id === 'door') {
    for (const x of [-0.88, 0.88])
      box(base, boards[4], x, 1.08, 0, 0.17, 2.16, 0.19)
    box(base, boards[1], 0, 2.19, 0, 1.99, 0.16, 0.21)
    const hinge = group(base, -pinOffset, 0, 0)
    for (let i = 0; i < 6; i++)
      box(
        hinge,
        i % 2 ? teal : 0x0fa3a0,
        (i + 0.5) * 0.26,
        1.04,
        0,
        0.253,
        2.06,
        0.09,
      )
    for (const z of [-0.07, 0.07]) {
      for (const y of [0.28, 1.8])
        box(hinge, boards[2], 0.78, y, z, 1.57, 0.16, 0.06)
      cyl(hinge, gold, 1.36, 1, z, 0.085, 0.12).rotation.x = pi / 2
      cyl(hinge, iron, 0.78, 1.39, z, 0.25, 0.05).rotation.x = pi / 2
      cyl(hinge, 0x81e9ff, 0.78, 1.39, z * 1.35, 0.18, 0.02).rotation.x = pi / 2
    }
    const pin = group(hinge)
    for (const y of [0.32, 1.77]) {
      cyl(pin, gold, 0, y, 0, 0.14, 0.29)
      box(pin, iron, 0.26, y, 0, 0.53, 0.13, 0.22)
      cyl(pin, gold, 0.43, y, 0, 0.05, 0.26).rotation.x = pi / 2
    }
    pin.visible = false
    return {
      base,
      hinge,
      pin,
      animate(_, s, raids, dt = 1 / 60) {
        const target = s.open ? swingAngle : 0
        const delta = target - hinge.rotation.y
        hinge.rotation.y +=
          Math.abs(delta) < 0.0001 ? delta : delta * (1 - Math.exp(-11 * dt))
      },
    }
  } else if (id === 'chest') {
    for (let i = 0; i < 3; i++)
      box(base, boards[i], 0, 0.12 + i * 0.19, 0, 1.33, 0.18, 0.79)
    const lid = group(base, 0, 0.595, -0.39)
    box(lid, boards[1], 0, 0.1, 0.39, 1.39, 0.2, 0.85)
    for (const x of [-0.51, 0.51]) {
      box(base, iron, x, 0.3, 0, 0.11, 0.6, 0.84)
      box(lid, iron, x, 0.1, 0.39, 0.12, 0.23, 0.87)
    }
    box(lid, gold, 0, 0.01, 0.84, 0.23, 0.29, 0.045)
    box(lid, iron, 0, 0, 0.87, 0.06, 0.1, 0.02)
    animate = (_, s) =>
      (lid.rotation.x += ((s.viewing ? -1.04 : 0) - lid.rotation.x) * 0.24)
  } else if (id === 'zip') {
    cyl(base, boards[4], 0.73, 1.65, 0, 0.115, 3.3, 0.15)
    for (const y of [0.2, 2.7, 3.18]) cyl(base, iron, 0.73, y, 0, 0.16, 0.19)
    box(base, gold, 0.36, 3.05, 0, 1.02, 0.16, 0.14)
    cyl(base, iron, 0, 3.07, 0, 0.175, 0.14).rotation.x = pi / 2
    for (const y of [1.2, 1.44, 1.68]) cyl(base, gold, 0.73, y, 0, 0.15, 0.1)
    box(base, teal, 0.44, 3.5, 0, 0.58, 0.32, 0.04)
  }
  if (['stairs', 'beam', 'floor', 'zip'].includes(id)) batchStatic(base)
  if (id === 'stairs') {
    // The flight faces local +Z. Keep the landing attached during previews,
    // placement and removal, even when the stair turns a corner.
    let platform
    return {
      base,
      animate,
      setLanding(show) {
        if (show && !platform) {
          platform = building(base, 'floor').base
          platform.position.z = 2
        }
        if (platform) platform.visible = !!show
      },
    }
  }
  return { base, animate }
}
export function zipCable(parent, a, b) {
  const base = group(parent)
  const start = a.model.base.position.clone(),
    end = b.model.base.position.clone()
  start.y += 3.05
  end.y += 3.05
  const wire = cyl(base, iron, 0, 0, 0, 0.032, start.distanceTo(end))
  wire.position.lerpVectors(start, end, 0.5)
  wire.quaternion.setFromUnitVectors(
    new T.Vector3(0, 1, 0),
    end.clone().sub(start).normalize(),
  )
  const trolley = group(base)
  box(trolley, gold, 0, 0, 0, 0.23, 0.2, 0.26)
  cyl(trolley, iron, 0, -0.24, 0, 0.032, 0.46)
  cyl(trolley, gold, 0, -0.49, 0, 0.05, 0.62).rotation.z = pi / 2
  trolley.rotation.y = Math.atan2(b.x - a.x, b.z - a.z)
  trolley.position.copy(start)
  return { base, slide: (f) => trolley.position.lerpVectors(start, end, f) }
}

export function makeBow(parent) {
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
export function arrowView(parent) {
  const root = group(parent)
  mesh(root, new T.BoxGeometry(0.04, 0.04, 0.95), 0xffce51, 0, 0, 0)
  mesh(
    root,
    new T.ConeGeometry(0.085, 0.22, 5),
    0xbdeeff,
    0,
    0,
    0.53,
  ).rotation.x = Math.PI / 2
  root.visible = false
  const end = new T.Vector3()
  let last,
    age = 1
  return {
    root,
    play(shot, dt) {
      if (shot && shot.at !== last) {
        last = shot.at
        age = 0
      }
      age += dt
      root.visible = !!shot && age < 0.38
      if (!root.visible) return
      end.set(shot.tx, shot.ty, shot.tz)
      root.position.set(shot.x, shot.y - 0.14, shot.z).lerp(end, age / 0.38)
      root.lookAt(end)
    },
  }
}
export function makeSword(parent) {
  const sword = group(parent)
  cyl(sword, boards[4], 0, 0, 0, 0.038, 0.32)
  box(sword, gold, 0, 0.14, 0, 0.38, 0.064, 0.085)
  box(sword, 0xc6efff, 0, 0.53, 0, 0.11, 0.73, 0.044)
  box(sword, 0x559bc8, 0, 0.51, 0.024, 0.026, 0.68, 0.01)
  mesh(
    sword,
    new T.ConeGeometry(0.078, 0.15, 4),
    0xecffff,
    0,
    0.97,
    0,
  ).rotation.y = pi / 4
  cyl(sword, gold, 0, -0.15, 0, 0.056, 0.055)
  sword.visible = false
  return batchStatic(sword)
}

// The zombie boat faces local -Z. The curved strakes and trim are one rigid
// hull, so only the sail and the boat itself move during the approach.
export function zombieBoat(scene) {
  const boat = group(scene),
    hull = group(boat)
  const lacquer = 0x352138,
    paint = 0xc63639,
    trim = 0xffb947
  for (const side of [-1, 1]) {
    for (let i = -3; i <= 3; i++) {
      const k = i / 3
      const x = i * 0.8
      const z = side * (1.08 - 0.53 * k * k)
      const rail = group(hull, x, 0.16 * k * k, z)
      rail.rotation.y = side * Math.atan(0.43 * k)
      box(rail, lacquer, 0, 0.19, 0, 0.93, 1.18, 0.18)
      box(rail, paint, 0, 0.57, side * 0.1, 0.92, 0.23, 0.045)
      box(rail, trim, 0, 0.8, 0, 0.95, 0.09, 0.21)
      box(rail, trim, 0, 0.23, side * 0.1, 0.93, 0.045, 0.045)
      cyl(rail, trim, 0, 0.565, side * 0.14, 0.07, 0.04).rotation.x =
        Math.PI / 2
    }
    box(hull, lacquer, side * 2.75, 0.34, 0, 0.18, 1.26, 1)
    box(hull, trim, side * 2.75, 0.99, 0, 0.24, 0.08, 1.04)
    cyl(hull, lacquer, side * 2.5, 1, 0, 0.08, 0.94)
    cyl(hull, trim, side * 2.5, 1.47, 0, 0.14, 0.08)
    cyl(hull, 0xffe98e, side * 2.5, 1.59, 0, 0.106, 0.21)
    cyl(hull, lacquer, side * 2.5, 1.75, 0, 0.025, 0.13, 0.16)
    tube(
      hull,
      rope,
      0.026,
      [0, 5.16, 0.34],
      [side * 1.24, 2.69, 0.15],
      [side * 2.53, 1, 0],
    )
  }
  box(hull, 0x6b3830, 0, 0.62, 0, 5.36, 0.31, 1.71)
  cyl(hull, lacquer, 0, 3, 0.37, 0.085, 5.02, 0.123)
  cyl(hull, trim, 0, 5.5, 0.37, 0.15, 0.18)
  for (const y of [2.53, 5.1])
    cyl(hull, lacquer, 0, y, 0.29, 0.063, 4.67).rotation.z = pi / 2
  batchStatic(hull)
  const banner = document.createElement('canvas')
  banner.width = 512
  banner.height = 320
  const c = banner.getContext('2d')
  c.fillStyle = '#1d1831'
  c.fillRect(0, 0, 512, 320)
  for (const i of [0, 1]) {
    c.fillStyle = '#cc3044'
    c.fillRect(0, i * 293, 512, 27)
    c.fillStyle = '#ffbf48'
    c.fillRect(0, 30 + i * 255, 512, 5)
  }
  c.translate(256, 136)
  c.fillStyle = '#fff1ce'
  function dot(x, y, r) {
    c.beginPath()
    c.arc(x, y, r, 0, 2 * pi)
    c.fill()
  }
  c.fillStyle = '#82cf8c'
  c.fillRect(-77, -55, 154, 133)
  c.fillStyle = '#152637'
  for (const x of [-36, 36]) dot(x, 0, 24)
  c.fillRect(-39, 44, 78, 15)
  c.fillStyle = '#c8ff35'
  for (const x of [-36, 36]) dot(x, 0, 12)
  const map = new T.CanvasTexture(banner)
  map.colorSpace = T.SRGBColorSpace
  const cloth = new T.PlaneGeometry(4.24, 2.53, 12, 8)
  const pos = cloth.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const bulge = Math.cos(pos.getY(i) * 1.24)
    pos.setZ(i, -bulge * 0.53)
    pos.setX(i, pos.getX(i) * (1 - 0.08 * bulge))
  }
  cloth.computeVertexNormals()
  mesh(
    boat,
    cloth,
    new T.MeshStandardMaterial({ map, side: T.DoubleSide }),
    0,
    3.81,
    0.21,
  )
  const pennant = mesh(
    boat,
    new T.PlaneGeometry(1.44, 0.39, 8, 1),
    new T.MeshStandardMaterial({ color: paint, side: T.DoubleSide }),
    0.72,
    5.72,
    0.37,
  )
  const edge = pennant.geometry.attributes.position
  return {
    boat,
    animate(t) {
      for (let i = 0; i < edge.count; i++)
        edge.setZ(
          i,
          (0.72 + edge.getX(i)) * 0.13 * Math.sin(6 * edge.getX(i) - 6 * t),
        )
      edge.needsUpdate = true
      boat.rotation.z = 0.038 * Math.sin(1.6 * t)
      boat.position.y = 0.076 * Math.sin(t * 2)
    },
  }
}

// Low-poly boarders use a single coloured mesh per animated limb.
export function zombieActor(scene, index, boss = false) {
  const root = group(scene),
    body = group(root),
    arms = [],
    legs = []
  const ink = 0x20192a,
    bone = 0xffedcc,
    sash = 0xdb2b42,
    skin = boss ? 0x9580cb : 0x70b995,
    coat = boss
      ? 0xb01936
      : [0x51203d, 0x234363, 0x12666a, 0x463b75, 0x943242][index]
  function oval(parent, color, x, y, z, a, b, c) {
    return mesh(
      parent,
      new T.SphereGeometry(1, 12, 8),
      color,
      x,
      y,
      z,
    ).scale.set(a, b, c)
  }
  cyl(body, coat, 0, 0.98, 0, 0.32, 0.6, 0.29)
  box(body, bone, 0, 1.03, -0.27, 0.23, 0.44, 0.11)
  for (let i = 0; i < 3; i++)
    box(body, sash, 0, 0.91 + i * 0.115, -0.335, 0.23, 0.053, 0.027)
  cyl(body, ink, 0, 0.812, 0, 0.33, 0.12)
  box(body, gold, 0, 0.81, -0.325, 0.14, 0.107, 0.043)
  box(body, ink, 0, 0.81, -0.351, 0.084, 0.061, 0.024)
  oval(body, skin, 0, 1.526, 0, 0.328, 0.321, 0.3)
  oval(body, ink, 0, 1.56, 0.107, 0.34, 0.322, 0.25)
  oval(body, ink, 0, 1.338, -0.09, 0.29, 0.19, 0.215)
  for (const side of [-1, 1]) {
    oval(body, skin, 0.31 * side, 1.5, 0, 0.063, 0.08, 0.065)
    oval(body, ink, 0.118 * side, 1.55, -0.281, 0.033, 0.047, 0.022)
    box(
      body,
      ink,
      0.115 * side,
      1.628,
      -0.274,
      0.137,
      0.035,
      0.035,
    ).rotation.z = side * 0.26
    oval(body, ink, side * 0.076, 1.412, -0.301, 0.099, 0.039, 0.024)
    box(body, gold, side * 0.208, 1.147, -0.247, 0.051, 0.051, 0.053)
    const arm = group(root, side * 0.337, 1.17, 0)
    cyl(arm, coat, 0, -0.112, 0, 0.116, 0.32, 0.104)
    if (boss) {
      oval(arm, gold, 0, 0.063, 0, 0.17, 0.097, 0.186)
      for (let n = -1; n <= 1; n++)
        cyl(arm, 0xffdf79, n * 0.081, -0.034, -0.13, 0.023, 0.16)
      box(
        body,
        gold,
        side * 0.148,
        1.02,
        -0.303,
        0.043,
        0.412,
        0.036,
      ).rotation.z = -side * 0.14
    }
    cyl(arm, gold, 0, -0.255, 0, 0.115, 0.047)
    cyl(arm, skin, 0, -0.376, 0, 0.085, 0.196)
    oval(arm, skin, 0, -0.49, -0.012, 0.102, 0.115, 0.116)
    batchStatic(arm)
    arms.push(arm)
    const leg = group(root, side * 0.149, 0.679, 0)
    cyl(leg, 0x413348, 0, -0.139, 0, 0.13, 0.37, 0.112)
    cyl(leg, ink, 0, -0.444, 0, 0.126, 0.36, 0.092)
    cyl(leg, 0x784534, 0, -0.311, 0, 0.144, 0.084)
    box(leg, ink, 0, -0.59, -0.039, 0.222, 0.163, 0.327)
    batchStatic(leg)
    legs.push(leg)
  }
  for (const side of [-1, 1]) {
    oval(body, ink, side * 0.124, 1.55, -0.286, 0.092, 0.098, 0.042)
    oval(body, 0xd8ff53, side * 0.124, 1.55, -0.324, 0.049, 0.05, 0.021)
  }
  box(body, ink, 0, 1.39, -0.296, 0.27, 0.11, 0.052)
  for (const x of [-0.09, 0.02, 0.09])
    box(body, bone, x, 1.415, -0.33, 0.04, 0.058, 0.028)
  for (let i = -2; i <= 2; i++)
    box(
      body,
      0x244c47,
      i * 0.108,
      1.84,
      0,
      0.108,
      0.12 + 0.06 * Math.cos(i * 3),
      0.25,
    )
  if (boss) {
    root.scale.setScalar(bossScale)
    for (let i = -2; i <= 2; i++)
      mesh(
        body,
        new T.ConeGeometry(0.11, 0.45, 5),
        0x94ff69,
        i * 0.14,
        1.97,
        0,
      ).rotation.z = -i * 0.25
  }
  batchStatic(body)
  const ring = mesh(
    root,
    new T.RingGeometry(hitRadius - 0.09, hitRadius, 40),
    new T.MeshBasicMaterial({
      color: 0xff3c24,
      side: T.DoubleSide,
      transparent: true,
      depthWrite: false,
    }),
    0,
    0.046,
    0,
  )
  ring.rotation.x = -pi / 2
  ring.castShadow = false
  const hp = group(root, 0, boss ? 2.56 : index === 0 ? 2.34 : 2.11, 0)
  const back = box(
    hp,
    new T.MeshBasicMaterial({ color: 0x231733 }),
    0,
    0,
    0,
    0.87,
    0.12,
    0.016,
  )
  const fill = box(
    hp,
    new T.MeshBasicMaterial({ color: 0xff5041 }),
    0,
    0,
    0.018,
    0.8,
    0.067,
    0.018,
  )
  back.castShadow = fill.castShadow = false
  const chest = body.children[0]
  root.visible = false
  return {
    root,
    animate(t, camera, ratio, wind, flash, jump) {
      ring.visible = wind > 0
      ring.material.opacity = 0.65 + 0.35 * Math.sin(t * 19)
      hp.visible = ratio > 0
      hp.quaternion.copy(root.quaternion).invert().multiply(camera.quaternion)
      fill.scale.x = 0.8 * ratio
      fill.position.x = -0.4 * (1 - ratio)
      fill.material.color.set(
        boss ? (wind ? 0xff722b : gold) : wind ? 0xffc936 : 0xff5041,
      )
      chest.material.emissive.setHex(flash ? 0xb43921 : wind ? 0x521001 : 0)
      body.rotation.x = flash ? 0.16 : wind ? -0.09 : 0.015 * Math.sin(t * 4)
      for (let i = 0; i < 2; i++) {
        const sign = i ? 1 : -1
        arms[i].rotation.x = wind
          ? 1.45 + 0.23 * Math.sin(t * 13)
          : jump
            ? 0.84
            : 1.18 + sign * 0.23 * Math.sin(t * 4)
        arms[i].rotation.z = sign * (jump ? 0.94 : 0.18)
        legs[i].rotation.x = jump ? 0.57 * sign : 0
      }
    },
  }
}

export function dolphin(scene) {
  const pod = group(scene),
    body = group(pod),
    tail = group(body, -0.68, 0, 0)
  const blue = 0x488bb0,
    pale = 0xc5eff4
  function oval(parent, c, x, y, z, l, h, w) {
    const piece = mesh(parent, new T.SphereGeometry(1, 16, 12), c, x, y, z)
    piece.scale.set(l, h, w)
    return piece
  }
  oval(body, blue, 0, 0, 0, 1.04, 0.355, 0.325)
  oval(body, pale, 0.16, -0.132, 0, 0.87, 0.246, 0.293)
  oval(body, blue, 0.75, 0.045, 0, 0.42, 0.31, 0.295)
  oval(body, blue, 1.16, -0.048, 0, 0.39, 0.096, 0.144)
  oval(body, pale, 1.16, -0.112, 0, 0.38, 0.065, 0.14)
  mesh(
    body,
    new T.ConeGeometry(0.23, 0.58, 12),
    blue,
    -0.2,
    0.47,
    0,
  ).rotation.z = 0.42
  oval(tail, blue, -0.36, 0, 0, 0.59, 0.176, 0.18)
  for (const side of [-1, 1]) {
    oval(body, 0x082039, 0.922, 0.044, side * 0.267, 0.055, 0.055, 0.038)
    oval(body, 0xffffff, 0.94, 0.061, side * 0.299, 0.015, 0.015, 0.012)
    const flipper = oval(body, blue, 0.21, -0.22, 0.4 * side, 0.14, 0.056, 0.41)
    flipper.rotation.set(0.36 * side, -0.72 * side, 0)
    oval(tail, blue, -0.87, 0, 0.26 * side, 0.17, 0.056, 0.36).rotation.y =
      -0.49 * side
  }
  batchStatic(body, [tail], { flat: false })
  batchStatic(tail, [], { flat: false })
  return (d, t) => {
    pod.position.set(d.x, d.y, d.z)
    pod.rotation.y = d.a
    body.rotation.z = d.pitch
    tail.rotation.z = 0.32 * Math.sin(8 * t)
  }
}

// Baby companions follow the raft's existing swim route.
export function petPod(scene) {
  const swimmers = Array.from({ length: 3 }, () => group(scene))
  const calf = group(swimmers[0])
  calf.scale.setScalar(0.52)
  const swimCalf = dolphin(calf)
  const turtle = swimmers[1],
    penguin = swimmers[2]
  function oval(parent, color, x, y, z, w, h, d) {
    const m = mesh(parent, new T.SphereGeometry(1, 14, 10), color, x, y, z)
    m.scale.set(w, h, d)
    return m
  }
  oval(turtle, 0xe1cf74, 0, 0, 0, 0.61, 0.21, 0.5)
  oval(turtle, 0x148867, 0, 0.11, 0, 0.58, 0.3, 0.47)
  oval(turtle, 0x89cd58, 0.58, 0.14, 0, 0.25, 0.23, 0.23)
  oval(penguin, 0x142a4b, 0, 0.22, 0, 0.33, 0.5, 0.32)
  oval(penguin, 0xfff5dc, 0.12, 0.19, 0, 0.26, 0.38, 0.27)
  oval(penguin, 0x142a4b, 0.08, 0.58, 0, 0.31, 0.29, 0.29)
  oval(penguin, 0xffae20, 0.4, 0.54, 0, 0.15, 0.07, 0.1)
  for (const side of [-1, 1]) {
    oval(turtle, 0x092235, 0.72, 0.22, side * 0.16, 0.045, 0.048, 0.04)
    for (const x of [-0.31, 0.31])
      oval(turtle, 0x88c956, x, 0, 0.49 * side, 0.15, 0.07, 0.29).rotation.y =
        side * x
    oval(penguin, 0xffffff, 0.27, 0.61, side * 0.12, 0.11, 0.13, 0.12)
    oval(penguin, 0x092235, 0.35, 0.63, side * 0.16, 0.047, 0.051, 0.045)
    oval(penguin, 0x214168, 0, 0.27, side * 0.35, 0.14, 0.3, 0.07).rotation.x =
      -side * 0.65
  }
  for (const p of [turtle, penguin]) batchStatic(p, [], { flat: false })
  swimmers.forEach((p) => (p.visible = false))
  return (mask, grid, clock, path, slot) => {
    // Each seat has a quarter of the 16-second lap, even with identical pets.
    const offset = slot * 4
    swimmers.forEach((p, i) => {
      p.visible = !!(mask & (1 << i))
      if (!p.visible) return
      const d = path(grid, clock - offset - 0.65 * (i + 1))
      p.position.set(
        d.x,
        d.y === -2 ? -2 : 0.09 + Math.sin(clock * 4 + i) * 0.085,
        d.z,
      )
      p.rotation.y = d.a
      if (i === 0)
        swimCalf(
          { x: 0, y: Math.max(0, d.y), z: 0, a: 0, pitch: d.pitch },
          clock,
        )
    })
  }
}
