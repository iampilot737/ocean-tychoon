import {
  hingeFor,
  weldable,
  swung,
  fitsHinge,
  setWeld,
  swingAngle,
} from './hinges.js'
import { dashState, zipDuration, sprintSpeed } from './movement.js'
import { createVoice } from './voice.js'
import { frameCounter } from './fps.js'
import './pwa.js'
import { arena } from './arena.js'
import { swim, canFetch } from './dolphin.js'
import {
  advanceRaids,
  grantRaidLoot,
  rewardShares,
  defendRaid,
  shootArrow,
  fixtures as props,
  freshRaids,
  savedRaids,
} from './raids.js'
import { retired } from './tropics.js'
import { raidView } from './raid-view.js'
import {
  currentPosition,
  touches,
  reserved,
  netCentre,
  removeBuild,
  height,
  goods,
  floorPiece,
  canPlace,
  obstructed,
  planStairs,
  stairEnd,
  deckOf,
  standingDeck,
  changeChest,
  zipPartner,
  foundationHeight,
  hasFloor,
} from './structures.js'
import { createShark, biteDamage } from './shark'
import { newTarget, fishingFrame, zoneWidth } from './fishing.js'
import {
  writePlayer,
  readPlayer,
  writeSolo,
  deleteSolo,
  deleteRoomSave,
  removedSolo,
  readSolo,
  rememberRoom,
  readRoom,
  slots,
} from './saves.js'
import { inviteLink, readInvite } from './invites.js'
import { send, connect } from './network.js'
import { remotePlayers } from './crew.js'
import {
  species,
  restorePets,
  petMask,
  discover,
  feed,
  bonusWood,
  sharkLoss,
  recovery,
} from './pets.js'
import { expedition } from './expedition.js'
import { player, setupEditor, appearance, gauntlet } from './avatar'
import { t, language, setLanguage, setTouchMode } from './language'
import '@fontsource/lilita-one/latin-400.css'
import '@fontsource/nunito/latin-800.css'
import './style.css'
import './touch.css'
import { actionLabel, touchInput } from './touch.js'
import {
  recipes,
  canMake,
  spend,
  interact,
  advanceStation,
  stationHint,
} from './crafting'
import { fishingGear, building, zipCable } from './models'
import {
  loadSettings,
  saveSettings,
  defaults,
  turnCamera,
  resolution,
} from './settings.js'
import { makeMusic } from './music'
import * as T from 'three'
import { environment } from './sea'
import {
  raft,
  dolphin,
  petPod,
  loot,
  makeHook,
  makeHammer,
  makeSword,
  makeBow,
  arrowView,
} from './models'
const $ = (s) => document.querySelector(s)
const preferences = loadSettings()
const voice = createVoice(preferences, () => connection?.refresh())
const mobile = !!(
  window.matchMedia?.('(pointer: coarse)').matches ||
  (window.navigator.maxTouchPoints > 0 &&
    !window.matchMedia?.('(pointer: fine)').matches)
)
document.body.classList.toggle('touch', mobile)
setTouchMode(mobile)
$('#touchDeck').hidden = !mobile
const renderer = new T.WebGLRenderer({ antialias: !mobile })
renderer.shadowMap.enabled = true
renderer.shadowMap.type = T.PCFSoftShadowMap
const canvas = renderer.domElement
document.body.prepend(canvas)
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(46, 1, 0.035, 550)
scene.add(camera)
const ocean = environment(scene, mobile),
  backdrop = new Set(scene.children.filter((c) => c !== camera)),
  boat = raft(scene)
let match = null
let slow = 0,
  scale = 1
let mode = 'menu',
  time = 0,
  last = performance.now()
const chase = new T.PerspectiveCamera(62, 1, 0.04, 550)
const avatar = player(scene)
const cuff = gauntlet(camera)
setupEditor(avatar)
const remotes = remotePlayers(scene, $('#hud'), voice.speaking)
const drawRaid = raidView(scene, mobile, tone)
let raids = freshRaids(),
  raidDamage = 0,
  paidShares = 0
function displayRaid(eye) {
  if (mode !== 'play') return
  drawRaid(
    raids,
    eye,
    camera.position,
    yaw,
    time,
    boat.deck.position.y,
    !swimming && !ride && time >= nextSwing,
    !live || current().lastWin === raids.number,
  )
}
let connection = null,
  snapshot = null,
  live = false,
  waterClock = 0,
  received = 0,
  damage = 0,
  meals = 0,
  signal = 'ok'
let third = false
try {
  third = localStorage.getItem('ocean-view') === 'third'
} catch {}
function toggleView() {
  third = !third
  try {
    localStorage.setItem('ocean-view', third ? 'third' : 'first')
  } catch {}
  say(t(third ? 'Third person' : 'First person'), 1.5)
}
function drawWorld() {
  const follow = third && mode !== 'menu'
  const tag = $('#nameTag')
  const talking = follow && live && voice.speaking()
  tag.classList.toggle('speaking', talking)
  tag.hidden = !follow || (!tag.textContent && !talking)
  avatar.root.visible = follow
  camera.visible = !follow
  cuff.visible = mode !== 'menu' && armoured && !follow && !swimming
  cuff.position.x = Math.min(0.35, camera.aspect * 0.24)
  cuff.position.y = -0.397 + 0.008 * Math.sin(time * 2)
  boat.mast.visible = true
  if (!follow) {
    displayRaid(camera)
    if (live) remotes.draw(frameTime, time, camera)
    return renderer.render(scene, camera)
  }
  const eye = camera.position
  const angle = T.MathUtils.clamp(pitch - 0.11, -1.26, 0.14)
  const distance = 3.65
  const offset = new V(
    Math.min(0.66, 0.64 * chase.aspect),
    -Math.sin(angle) * distance,
    Math.cos(angle) * distance,
  ).applyAxisAngle(up, yaw)
  chase.position.copy(eye).add(offset)
  chase.position.y = Math.max(1.05, chase.position.y - 0.14)
  // Keep the chase camera on the same side of overhead decking as the player.
  if (!ride) {
    const overhead = standingDeck(elevation) + 1
    for (let i = 0; i <= 12; i++) {
      if (
        hasFloor(
          stations,
          eye.x + (offset.x * i) / 12,
          eye.z + (offset.z * i) / 12,
          overhead,
        )
      ) {
        chase.position.y = Math.min(
          chase.position.y,
          0.55 + overhead * height - 0.36 + boat.deck.position.y,
        )
        break
      }
    }
  }
  // Aim over the shoulder at the same section of water as the first-person camera.
  const focus = new V(0, 0, -8).applyEuler(camera.rotation).add(eye)
  chase.lookAt(focus)
  // Keep the mast and canvas out of the line of sight on a narrow deck.
  for (let i = 0; i <= 12; i++) {
    const x = eye.x + (offset.x * i) / 12,
      z = eye.z + (offset.z * i) / 12
    if (Math.abs(z + 1.4) < 0.68 && Math.abs(x) < 2.77) {
      boat.mast.visible = false
      break
    }
  }
  if (!tag.hidden) {
    chase.updateMatrixWorld()
    const anchor = avatar.root.position.clone()
    anchor.y += 2.18
    anchor.project(chase)
    tag.style.left = (anchor.x + 1) * 50 + '%'
    tag.style.top = (1 - anchor.y) * 50 + '%'
  }
  displayRaid(chase)
  if (live) remotes.draw(frameTime, time, chase)
  renderer.render(scene, chase)
}

function resize() {
  chase.aspect = innerWidth / innerHeight
  chase.fov = preferences.fov - 10
  chase.updateProjectionMatrix()
  renderer.setPixelRatio(
    resolution(preferences.quality, devicePixelRatio, mobile, scale),
  )
  renderer.setSize(innerWidth, innerHeight)
  camera.aspect = innerWidth / innerHeight
  camera.clearViewOffset()
  if (mode === 'menu') {
    camera.fov = 46
    camera.position
      .set(8, 5.9, 13)
      .multiplyScalar(Math.max(1, 1.5 / camera.aspect) ** 0.63)
    camera.lookAt(0, 2.59, 0)
    let portrait = camera.aspect <= 1
    camera.setViewOffset(
      innerWidth,
      innerHeight,
      portrait ? 0 : -innerWidth * 0.205,
      portrait ? -innerHeight * 0.215 : 0,
      innerWidth,
      innerHeight,
    )
  } else camera.fov = preferences.fov + (mobile && camera.aspect < 0.9 ? 14 : 0)
  camera.updateProjectionMatrix()
}
window.onresize = () => {
  if (mobile) touch.reset()
  resize()
  if (mode === 'pause' || mode === 'dead') drawWorld()
}
resize()
let saveReady = false,
  nextSave = 0,
  soloSlot = null,
  roomSlot = null,
  lastRoom = ''
let nextShadow = 0,
  frameTime = 0
const updateFPS = frameCounter($('#fps'))
document.addEventListener('visibilitychange', () => updateFPS(0, false))
function frame(now) {
  updateFPS(
    now,
    preferences.fps &&
      !document.hidden &&
      (mode === 'play' || mode === 'voyage' || !!match),
  )
  const elapsed = (now - last) / 1000
  const dt = Math.max(0, Math.min(0.1, elapsed))
  last = now
  frameTime = dt
  if (match) {
    time += dt
    match.frame(dt, time)
    requestAnimationFrame(frame)
    return
  }
  if (live && signal === 'expired' && mode === 'play') pause()
  if (
    mode === 'play' &&
    scale > (mobile ? 0.75 : 0.62) &&
    preferences.quality === 'auto' &&
    !document.hidden
  ) {
    slow = Math.max(
      0,
      slow + (elapsed > (mobile || scale < 1 ? 0.035 : 0.026) ? 1 : -0.65),
    )
    if (slow >= 10) {
      slow = 0
      scale = mobile ? 0.75 : scale === 1 ? 0.8 : 0.62
      resize()
    }
  }
  if (mode === 'voyage') {
    time += dt
    if (live)
      waterClock =
        (snapshot.world.clock -
          snapshot.world.start +
          performance.now() -
          received) /
        1000
    else waterClock += dt
    trip.frame(dt, time, waterClock, preferences.quality, scale)
  }
  if (mode === 'chest' && activeChest) {
    activeChest.model.animate(time, activeChest)
    drawWorld()
  }
  if (mode === 'menu' || mode === 'play') {
    time += dt
    const economy = preferences.quality === 'performance' || scale < 1
    renderer.shadowMap.autoUpdate = preferences.quality === 'high'
    if (!renderer.shadowMap.autoUpdate && time >= nextShadow) {
      renderer.shadowMap.needsUpdate = true
      nextShadow = time + (economy ? 1 / 15 : 1 / 30)
    }
    boat.animate(time)
    if (mode === 'play') update(dt, Math.min(1, Math.max(0, elapsed)))
    ocean(
      time,
      preferences.quality,
      scale,
      mode === 'menu' ? 0 : waterClock,
      camera.position,
    )
    drawWorld()
  }
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)

const keys = new Set(),
  V = T.Vector3
let yaw,
  pitch,
  vy,
  jump,
  stats,
  bag,
  coins,
  level,
  selected,
  noticeUntil = 0
let state = 'idle',
  charge,
  flight,
  reeling
const caught = new Set()
const path = new T.Line3(),
  nearest = new V()
const hammer = makeHammer(camera)
const dash = dashState()
const bow = makeBow(camera),
  arrow = arrowView(scene)
let shot = null
bow.position.set(0.3, -0.18, -0.75)
bow.rotation.z = -0.32
bow.visible = false
const sword = makeSword(camera)
let friendly = 0,
  nextSwing = 0
let swing = 0
const hand = makeHook(camera),
  hook = makeHook(scene)
hand.visible = hook.visible = false
hand.rotation.z = -0.48
const cord = new T.Mesh(
  new T.CylinderGeometry(0.019, 0.019, 1, 8),
  new T.MeshBasicMaterial({ color: 0x663c20 }),
)
scene.add(cord)
cord.visible = false
const from = new V(),
  target = new V(),
  up = new V(0, 1, 0)
// Each item drifts on a circle until it is pulled onto the raft.
const floats = []
for (let i = 0; i < 42; i++) {
  const type = i % 5,
    model = loot(scene, type)
  model.visible = false
  floats.push({ model, type, angle: 0, radius: 0 })
}
function spawn(f) {
  f.model.rotation.y = Math.random() * 5
  f.model.visible = true
}
let pets = restorePets()
const animatePets = petPod(scene)
const animateDolphin = dolphin(scene)
let nextFetch = 0
function drift(dt) {
  if (live)
    waterClock =
      (snapshot.world.clock -
        snapshot.world.start +
        performance.now() -
        received) /
      1000
  else waterClock += dt
  const friend = swim(boat.grid, waterClock)
  animateDolphin(friend, waterClock)
  animatePets(
    petMask(pets),
    boat.grid,
    waterClock,
    swim,
    live ? current().slot : 0,
  )
  if (live) remotes.swimPets(boat.grid, waterClock, swim)
  const nets = stations.filter((s) => s.id === 'net' && s.haul.length < 10)
  for (const [i, f] of floats.entries()) {
    if (caught.has(f)) continue
    const gen = live ? snapshot.world.generations[i] : f.cycle || 0
    f.generation = gen
    const m = f.model
    m.visible = true
    const point = currentPosition(boat.grid, i, gen, waterClock)
    m.position.set(
      point.x,
      0.09 * Math.sin(time * 1.5 + i) + [0.32, 0.08, 0.085, 0.12, 0.32][f.type],
      point.z,
    )
    const net = nets.find((s) => s.haul.length < 10 && touches(s, m.position))
    if (net && !f.pending) {
      if (live) {
        f.pending = true
        connection.action(
          { type: 'catchNet', i, g: f.generation, x: net.x, z: net.z },
          () => (f.pending = false),
        )
      } else {
        net.haul.push(f.type)
        f.cycle = (f.cycle || 0) + 1
        spawn(f)
        autosave()
      }
      m.visible = false
    }
    if (
      !net &&
      !f.pending &&
      waterClock >= nextFetch &&
      canFetch(friend, point)
    ) {
      nextFetch = waterClock + 10
      if (live) {
        f.pending = true
        connection.action({ type: 'dolphin', i, g: gen }, (ok) => {
          f.pending = false
          if (ok) award([f], '🐬 ')
        })
      } else award([f], '🐬 ')
    }
    m.rotation.x = 0.16 * Math.sin(time * 1.4 + i)
    m.rotation.z = (f.type === 2 ? 1.33 : 0) + 0.14 * Math.cos(time + i)
  }
}
const icons = ['🪝', '🪵', '🧴', '🌿', '⚙️', '🍎', '💧', '🩹', '🔨']
const names = [
  'Hook',
  'Wood',
  'Plastic',
  'Leaves',
  'Scrap',
  'Food',
  'Fresh water',
  'Bandage',
  'Build raft',
]
const labels = ['Health', 'Hunger', 'Thirst', 'Stamina']
$('#stats').innerHTML = ['❤️', '🍗', '💧', '⚡']
  .map(
    (ic, i) =>
      `<div title="${labels[i]}">${ic}<span><i style="background:${['#ff5555', '#ffa62e', '#44d7ff', '#8bdf40'][i]}"></i></span></div>`,
  )
  .join('')
const bars = document.querySelectorAll('#stats i')
function autosave() {
  if (!saveReady) return true
  nextSave = time + 5
  if (live) {
    if (!roomSlot) return true
    return writePlayer(roomSlot, snapshot.world.code, {
      coins,
      bag,
      pets,
      stats,
      armoured,
    })
  }
  const ok = writeSolo(soloSlot, {
    grid: boat.grid,
    stations,
    level,
    coins,
    bag,
    pets,
    stats,
    armoured,
    position: camera.position,
    waterClock,
    raids,
    cycles: floats.map((f) => f.cycle || 0),
    elevation,
    yaw,
    pitch,
  })
  $('#saveNote').textContent = ok
    ? t('GAME {0}', soloSlot) + ' • ' + t('Raft saved')
    : t('Saving unavailable on this browser')
  $('#saveNote').classList.toggle('warning', !ok)
  return ok
}
function restorePlayer(save) {
  if (!save) return
  if (save.stats[0] > 0) stats = save.stats
  coins = save.coins
  pets = restorePets(save.pets)
  bag = save.bag
  armoured = avatar.armour.visible = !!(bag[12] && save.armoured)
  $('#bagButton').classList.toggle('protected', armoured)
}
// One-time recovery for saves made before mobile structures were retired.
function recoverBuilds(builds) {
  if (!builds?.length) return
  const haul = []
  for (const item of builds) {
    const recipe = recipes.find((r) => r.id === item?.id)
    if (!recipe && item.id !== 'refund') continue
    for (const [slot, n] of Object.entries(recipe?.cost || {})) bag[slot] += n
    for (const slot of goods) {
      const n = item.contents?.[slot]
      if (Number.isSafeInteger(n) && n > 0) bag[slot] += n
    }
    if (item.id === 'water') bag[6] += Math.min(3, item.stock || 0)
    if (item.id === 'fire' && item.remaining) bag[10]++
    if (item.id === 'fire' && item.stock) bag[13]++
    if (Array.isArray(item.haul))
      for (const type of item.haul)
        if (Number.isInteger(type) && type >= 0 && type < 5) haul.push({ type })
  }
  if (haul.length) award(haul)
  else inventory()
}
function restoreSolo(save) {
  if (!save) return
  raids = savedRaids(save.raids)
  level = save.level
  restorePlayer(save)
  recoverBuilds([save.carried?.self, save.carried?.shark].filter(Boolean))
  waterClock = Number.isFinite(save.waterClock) ? save.waterClock : 0
  floats.forEach(
    (f, i) =>
      (f.cycle = Number.isSafeInteger(save.cycles?.[i]) ? save.cycles[i] : 0),
  )
  restoreBuildings(save)
  if (save.stats[0] > 0) {
    const y = foundationHeight(stations, save.x, save.z, save.elevation || 0)
    if (boat.grid.covers(save.x, save.z) && !blocked(save.x, save.z, y)) {
      elevation = y
      camera.position.set(save.x, 2.16 + y, save.z)
      yaw = save.yaw
      pitch = save.pitch
    }
  }
  clearSpawn()
  inventory()
  say(t('Raft restored • {0} foundations', boat.grid.tiles.size), 3)
}
function inventory() {
  autosave()
  if (mode === 'bag') showInventory()
  if (mode === 'craft') renderCraft()
  $('#craftLabel').textContent =
    'C • ' +
    t('Craft') +
    '   🪢 ' +
    bag[9] +
    '   🐟 ' +
    bag[10] +
    (bag[11] ? '   F • ' + t('Rod') : '')
  $('#belt').innerHTML = icons
    .map(
      (ic, i) =>
        `<div class="${selected === i ? 'active' : ''}" title="${t(i === 5 && bag[13] ? 'Cooked fish' : i === 0 && selected === -2 ? 'Sword' : i === 0 && fishing ? 'Fishing rod' : names[i])}"><small>${i + 1}</small>${i === 5 && bag[13] ? $('#mealIcon').innerHTML : i === 0 && selected === -2 ? '⚔️' : i === 0 && fishing ? '🎣' : ic}<strong>${i === 5 && bag[13] ? bag[13] : (bag[i] ?? '')}</strong></div>`,
    )
    .join('')
  if (selected === -3) {
    const first = $('#belt').firstElementChild
    first.classList.add('active')
    first.title = t('Bow')
    first.innerHTML = '<small>1</small>🏹<strong>' + bag[17] + '</strong>'
  }
  $('#money').innerHTML =
    '🪙 ' +
    coins +
    ' &nbsp; <span style="color:white">' +
    t('Base Lv. {0}', level) +
    '</span>'
}
function say(msg, duration = 2) {
  $('#message').textContent = msg
  noticeUntil = time + duration
}
function collect() {
  const haul = [...caught]
  caught.clear()
  if (live) {
    const items = haul.map((f) => [floats.indexOf(f), f.generation])
    connection.action({ type: 'loot', items }, (won) => {
      if (!won?.length) return say(t('Someone else took it'))
      award(
        won.map((i) => floats[i]),
        '',
        true,
      )
    })
  } else award(haul, '', true)
}
function award(haul, prefix = '', hook = false) {
  const rewards = [
    [0, 2, 1, 0, 1, 0, 0, 0],
    [0, 2],
    [0, 0, 1, 0, 0, 0, 1],
    [0, 0, 0, 3],
    [0, 2, 1, 1, 2, 0, 0, 1],
  ]
  let gain = 0
  const items = [],
    totals = Array(icons.length).fill(0)
  if (hook) totals[1] += bonusWood(pets, haul.length)
  for (const f of haul) {
    gain += [10, 3, 3, 2, 15][f.type]
    rewards[f.type].forEach((n, i) => (totals[i] += n))
    if (f.model) {
      if (!live) {
        f.cycle = (f.cycle || 0) + 1
        spawn(f)
      }
      f.model.visible = false
    }
  }
  totals.forEach((n, i) => {
    if (n) {
      bag[i] += n
      items.push('+' + n + icons[i])
    }
  })
  coins += gain
  inventory()
  say(
    prefix +
      t('{0} hauled', haul.length) +
      ' • ' +
      items.join('  ') +
      '  +' +
      gain +
      '🪙',
    3,
  )
  tone(740)
}
const gear = fishingGear(camera, scene)
let fishing = false,
  castFish = null,
  placing = null
const stations = []
const cables = []
let elevation = 0,
  ride = null,
  activeChest = null,
  transferring = false
function linkPosts() {
  const posts = stations.filter((s) => s.id === 'zip')
  while (cables.length * 2 + 1 < posts.length) {
    const i = cables.length * 2
    const a = posts[i],
      b = posts[i + 1]
    cables.push({ a, b, ...zipCable(boat.deck, a, b) })
  }
}
function startRide(from) {
  const to = zipPartner(stations, from)
  if (!to) return say(t('Build a second zipline post'))
  const cable = cables.find((c) => c.a === from || c.b === from)
  const { x, z } = camera.position
  ride = {
    from,
    to,
    cable,
    x,
    z,
    age: 0,
    duration: zipDuration(
      Math.hypot(
        from.x - to.x,
        from.z - to.z,
        (deckOf(from) - deckOf(to)) * height,
      ),
    ),
  }
  yaw = Math.atan2(from.x - to.x, from.z - to.z)
  pitch = -0.26
  jump = vy = 0
  tone(760)
}
function rideFrame(dt) {
  const { from, to, cable, x, z, duration } = ride
  ride.age += dt
  const mount = Math.min(1, ride.age / (duration * 0.2))
  const u = T.MathUtils.clamp(ride.age / duration, 0, 1)
  const f = u * u * (3 - 2 * u)
  const p = camera.position
  p.x = T.MathUtils.lerp(x, from.x, mount) + (to.x - from.x) * f
  p.z = T.MathUtils.lerp(z, from.z, mount) + (to.z - from.z) * f
  elevation =
    height * T.MathUtils.lerp(deckOf(from), deckOf(to), f) +
    0.57 *
      Math.min(mount, 1, Math.max(0, (duration - ride.age) / (duration * 0.2)))
  cable.slide(from === cable.a ? f : 1 - f)
  if (ride.age >= duration) {
    ride = null
    tone(520)
  }
}

const spot = new T.Mesh(
  new T.RingGeometry(0.75, 0.81, 48),
  new T.MeshBasicMaterial({
    color: 0x51ffc5,
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
  }),
)
spot.renderOrder = 5
spot.rotation.x = -Math.PI / 2
boat.deck.add(spot)
spot.visible = false

const meter = $('#fishMeter')
const marker = $('#fishMarker')
const zone = $('#fishZone')
const clock = $('#fishClock')
zone.style.width = zoneWidth * 100 + '%'

function clearCast() {
  castFish = null
  meter.hidden = true
  gear.float.visible = gear.line.visible = false
}
function endFishing() {
  fishing = false
  clearCast()
  gear.rod.visible = false
}
function equipRod() {
  if (state !== 'idle') return say(t('Reel in your hook first'))
  if (!bag[11]) return say(t('Press C to craft a fishing rod'))
  const equip = !fishing
  select(0)
  fishing = equip
  inventory()
  if (equip) say(t('Fishing rod • Left click to cast'))
}
function fishClick() {
  if (castFish) {
    if (castFish.frame?.hit) {
      bag[10]++
      inventory()
      say(t('+1 raw fish • Cook it at a campfire'), 3)
      tone(870)
    } else if (castFish.biting) {
      tone(145)
      say(t('Missed the green zone • Cast again'))
    } else say(t('Too soon • Wait for a bite'))
    clearCast()
    return
  }
  const dest = camera.position.clone()
  const dir = new V(-Math.sin(yaw), 0, -Math.cos(yaw))
  dest.addScaledVector(dir, 7)
  while (boat.grid.covers(dest.x, dest.z)) dest.addScaledVector(dir, 1)
  dest.y = 0.14
  castFish = {
    dest,
    origin: (third ? avatar.tip : gear.tip).getWorldPosition(new V()),
    age: 0,
    wait: 3 + Math.random() * 3,
    biting: false,
  }
  say('')
  tone(310)
}
function animateFishing(dt) {
  gear.rod.visible = fishing
  if (mobile) gear.rod.position.x = Math.min(0.43, camera.aspect * 0.39)
  gear.line.visible = gear.float.visible = !!castFish
  if (!fishing) return ''
  gear.rod.rotation.x = -0.96 + 0.025 * Math.sin(time * 2)
  if (!castFish) return t('Left click to fish • 1 for hook')
  const c = castFish
  c.age += dt
  if (!c.biting && c.age >= c.wait) {
    c.biting = true
    c.target = newTarget()
    zone.style.left = c.target * 100 + '%'
    meter.hidden = false
    tone(990)
  }
  if (c.biting) {
    c.frame = fishingFrame(c.age - c.wait, c.target)
    if (!c.frame.remaining) {
      clearCast()
      say(t('Fish escaped • Cast again'))
      tone(145)
      return ''
    }
    marker.style.left = c.frame.position * 100 + '%'
    clock.textContent = Math.ceil(c.frame.remaining * 10) / 10 + ' s'
    meter.classList.toggle('onTarget', c.frame.hit)
  }
  const f = Math.min(1, c.age / 0.65)
  const bob = gear.float.position
  bob.lerpVectors(c.origin, c.dest, f)
  bob.y += Math.sin(Math.PI * f) * 1.9 + 0.07 * Math.sin(time * 2)
  if (c.biting) {
    bob.y -= 0.13 + 0.08 * Math.sin(time * 18)
    gear.rod.rotation.x -= 0.13 + 0.07 * Math.sin(time * 16)
  }
  gear.ripple.visible = f === 1
  const wave = (time * (c.biting ? 2.5 : 0.9)) % 1
  gear.ripple.scale.setScalar(0.18 + wave * (c.biting ? 0.85 : 0.4))
  gear.ripple.position.y = 0.13 - bob.y
  gear.ripple.material.opacity = (1 - wave) * 0.85
  const end = (third ? avatar.tip : gear.tip).getWorldPosition(new V())
  gear.line.position.lerpVectors(end, bob, 0.5)
  gear.line.scale.y = end.distanceTo(bob)
  gear.line.quaternion.setFromUnitVectors(up, end.sub(bob).normalize())
  return c.biting ? '' : t('Waiting for a bite…')
}

const shark = createShark(scene)
let swimming = false,
  armoured = false,
  bagOrigin = 'play'
$('#hatchery').onclick = (event) => {
  const button = event.target.closest('button[data-feed]')
  if (!button || mode !== 'bag') return
  const i = Number(button.dataset.feed)
  if (!feed(pets, i, bag)) return
  tone(pets[i] === 2 ? 990 : 530)
  inventory()
}
function showInventory() {
  $('#hatchery').innerHTML =
    '<strong>🥚 ' +
    t('Island eggs') +
    '</strong>' +
    species
      .map(([icon, name, ability], i) => {
        const n = pets[i]
        const hint =
          n < 0 ? t(['Sun Cay', 'Pearl Bay', 'Coral Key'][i]) : t(ability)
        const action =
          n < 0
            ? '🔒'
            : n === 2
              ? '✨ ' + t('Hatched')
              : '<button data-feed="' +
                i +
                '" ' +
                (bag[5] || bag[13] ? '' : 'disabled') +
                '>' +
                t('Feed') +
                ' ' +
                n +
                '/2</button>'
        return (
          '<div><span>' +
          icon +
          '</span><div>' +
          t(name) +
          '<small>' +
          hint +
          '</small></div>' +
          action +
          '</div>'
        )
      })
      .join('') +
    '<small>' +
    t('Each feed uses 1 food or 1 cooked fish.') +
    '</small>'

  const items = [...names, 'Rope', 'Raw fish', 'Fishing rod']
  const pictures = [...icons, '🪢', '🐟', '🎣']
  $('#supplies').innerHTML = items
    .map(
      (name, i) =>
        `<div><span>${pictures[i]}</span>${t(name)}<strong>${bag[i] ?? 1}</strong></div>`,
    )
    .join('')
  if (bag[16])
    $('#supplies').insertAdjacentHTML(
      'beforeend',
      '<div>🏹 ' + t('Arrows') + '<strong>' + bag[17] + '</strong></div>',
    )
  $('#mealCount').textContent = bag[13]
  $('#armourStatus').textContent = t(
    armoured
      ? 'Equipped • Half bite damage'
      : bag[12]
        ? 'In bag • Half bite damage'
        : 'Craft with 13 scrap',
  )
  $('#equipArmour').textContent = t(
    armoured ? 'Remove' : bag[12] ? 'Equip' : 'Craft',
  )
  $('#equipArmour').disabled = !bag[12] && bag[4] < 13
  $('#bagButton').classList.toggle('protected', armoured)
  avatar.armour.visible = armoured
}
function openBag() {
  if (!['pause', 'play'].includes(mode)) return
  touch.reset()
  bagOrigin = mode
  mode = 'bag'
  keys.clear()
  if (state === 'charging') state = 'idle'
  if (document.pointerLockElement) document.exitPointerLock()
  showInventory()
  $('#inventory').showModal()
}
function closeBag() {
  $('#inventory').close()
  mode = bagOrigin
  if (mode === 'play') lockMouse()
}
$('#bagButton').onclick = $('#pauseBag').onclick = openBag
$('#closeBag').onclick = closeBag
$('#inventory').oncancel = (e) => {
  e.preventDefault()
  closeBag()
}
$('#equipArmour').onclick = () => {
  if (!bag[12]) {
    const recipe = recipes.find((r) => r.id === 'armour')
    if (!spend(bag, recipe)) return
    inventory()
  }
  armoured = !armoured
  autosave()
  connection?.refresh()
  showInventory()
  tone(armoured ? 660 : 350)
}

function blocked(x, z, feet = elevation + jump) {
  return (
    (feet < height - 0.4 &&
      props.some(([a, b, r]) => Math.hypot(x - a, z - b) < r)) ||
    stations.some((s) => obstructed(s, x, z, feet))
  )
}
function enterWater() {
  swimming = true
  elevation = jump = vy = 0
  caught.clear()
  state = 'idle'
  select(0)
  say(t('Shark! Swim back to the raft'))
  tone(120)
}
function freeLanding(nearest, y = 0) {
  const p = camera.position
  let best = null
  for (const tile of boat.grid.tiles.values()) {
    if (Math.hypot(tile.x - p.x, tile.z - p.z) > nearest + 1) continue
    for (const dx of [0, -0.65, 0.65])
      for (const dz of [0, -0.65, 0.65]) {
        const x = tile.x + dx,
          z = tile.z + dz,
          d = Math.hypot(p.x - x, p.z - z)
        if (
          d < nearest &&
          (!y || hasFloor(stations, x, z, standingDeck(y), true)) &&
          !blocked(x, z, y)
        ) {
          nearest = d
          best = { x, z, y }
        }
      }
  }
  return best
}
// A room may have changed since a sailor last used their spawn point.
function clearSpawn() {
  const p = camera.position
  if (swimming || ride || jump || vy || !blocked(p.x, p.z)) return
  const best =
    (elevation && freeLanding(Infinity, elevation)) || freeLanding(Infinity)
  if (!best) return
  elevation = best.y
  camera.position.set(best.x, 2.16 + elevation, best.z)
}
function climb() {
  const p = camera.position
  const best = freeLanding(2.35)
  if (!best) return say(t('Swim closer to the raft'))
  swimming = false
  p.x = best.x
  p.z = best.z
  vy = 1.8
  jump = 0.06
  say(t('Back on board'))
}

let trip
let buildingTab = false
for (const el of document.querySelectorAll('#craftTabs button'))
  el.onclick = () => {
    buildingTab = el.id === 'buildingTab'
    renderCraft()
  }
function recipeDetail(r) {
  if (r.id === 'stairs' && standingDeck(elevation) > 0)
    return t('Face two clear tiles to add stairs and a landing.')
  return t(r.detail)
}
function renderCraft() {
  $('#buildTools').hidden = !buildingTab
  $('#buildingTab').setAttribute('aria-pressed', String(buildingTab))
  $('#craftingTab').setAttribute('aria-pressed', String(!buildingTab))
  const slotNames = [...names, 'Rope', 'Raw fish']
  const slotIcons = [...icons, '🪢', '🐟']
  $('#materials').innerHTML = [1, 2, 3, 4, 9, 10]
    .map(
      (i) =>
        `<span title="${t(slotNames[i])}">${slotIcons[i]} ${bag[i]}</span>`,
    )
    .join('')
  $('#recipes').innerHTML = recipes
    .filter(
      (r) =>
        buildingTab ===
        [
          'beam',
          'stairs',
          'floor',
          'door',
          'window',
          'chest',
          'zip',
          'net',
        ].includes(r.id),
    )
    .map((r) => {
      const owned =
        r.id === 'bow'
          ? bag[16]
          : r.id === 'boat'
            ? bag[15]
            : r.id === 'sword'
              ? bag[14]
              : r.id === 'armour'
                ? bag[12]
                : r.id === 'rod' && bag[11]
      const enabled = canMake(bag, r) || owned
      const cost = Object.entries(r.cost)
        .map(
          ([k, n]) =>
            `<span style="display:inline" class="${bag[k] >= n ? 'cost' : 'short'}">${n} ${t(slotNames[k]).toLowerCase()}</span>`,
        )
        .join(' + ')
      const label =
        r.id === 'boat' && owned
          ? 'Set sail'
          : r.id === 'armour' && owned
            ? 'Inventory'
            : owned
              ? 'Equip'
              : !enabled
                ? 'Need items'
                : !['bow', 'arrows', 'rope', 'rod', 'sword', 'boat'].includes(
                      r.id,
                    )
                  ? 'Place'
                  : 'Craft'
      return `<button data-id="${r.id}" ${enabled ? '' : 'disabled'}><span class="symbol">${r.icon}</span><span>${t(r.name)}<small>${owned ? t('Crafted') : cost}</small><small>${recipeDetail(r)}</small></span><em>${t(label)}</em></button>`
    })
    .join('')
}
function openCraft() {
  if (ride) return
  if (state !== 'idle' || castFish) return say(t('Reel in your line first'))
  cancelPlacement()
  if (selected === -1) select(0)
  keys.clear()
  touch.reset()
  mode = 'craft'
  if (document.pointerLockElement) document.exitPointerLock()
  renderCraft()
  $('#craft').showModal()
  $('#craft').scrollTop = 0
}
function closeCraft() {
  $('#craft').close()
  mode = 'play'
  lockMouse()
}
$('#closeCraft').onclick = closeCraft
$('#craft').oncancel = (e) => {
  e.preventDefault()
  closeCraft()
}
$('#recipes').onclick = (e) => {
  const button = e.target.closest('button')
  if (!button || button.disabled) return
  const r = recipes.find((item) => item.id === button.dataset.id)
  if (r.id === 'bow' || r.id === 'arrows') {
    if (!(r.id === 'bow' && bag[16]) && !spend(bag, r)) return
    closeCraft()
    select(-3)
    return
  }
  if (r.id === 'boat') {
    if (!bag[15] && !spend(bag, r)) return
    inventory()
    $('#craft').close()
    mode = 'voyage'
    $('#hud').hidden = true
    trip ??= expedition(scene, backdrop, renderer, ocean, () => {
      avatar.dress()
      mode = 'play'
      $('#hud').hidden = false
      autosave()
      lockMouse()
    })
    trip.start(armoured, (i) => {
      if (!discover(pets, i)) return ''
      autosave()
      return '🥚 ' + t(species[i][1]) + ' • ' + t('Feed in bag')
    })
    return
  }
  if (r.id === 'sword') {
    if (!bag[14] && !spend(bag, r)) return
    closeCraft()
    select(-2)
    return
  }
  if (r.id === 'armour') {
    if (!bag[12] && !spend(bag, r)) return
    inventory()
    $('#craft').close()
    mode = 'play'
    openBag()
    return
  }
  if (r.id === 'rod' && bag[11]) {
    closeCraft()
    endFishing()
    equipRod()
    return
  }
  if (!canMake(bag, r)) return
  if (r.id === 'rope' || r.id === 'rod') {
    spend(bag, r)
    tone(660)
    inventory()
    if (r.id === 'rope') return renderCraft()
    closeCraft()
    equipRod()
    return
  }
  closeCraft()
  select(-1)
  placing = {
    recipe: r,
    model: building(boat.deck, r.id),
  }
  placementPreview()
  say(recipeDetail(placing.recipe))
}
// The animated door leaf and every attached model share one angle. Keep
// the grid address intact so saves and room commands never drift off grid.
const joints = new Map()
function syncHinges() {
  for (const [piece, door] of joints) {
    door.model.pin.visible = false
    if (!piece.weld || !stations.includes(piece)) {
      delete piece.motion
      positionBuild(piece.model, piece)
      joints.delete(piece)
    }
  }
  for (const piece of stations) {
    const door = hingeFor(stations, piece)
    if (!door) continue
    door.model.pin.visible = true
    joints.set(piece, door)
  }
  moveHinges()
}
function moveHinges() {
  let settled = false
  for (const [piece, door] of joints) {
    const angle = door.model.hinge.rotation.y
    if ((piece.motion ?? piece).rotation === piece.rotation + angle) continue
    piece.motion = angle ? swung(piece, door, angle) : null
    positionBuild(piece.model, piece.motion ?? piece)
    if (angle === 0 || angle === swingAngle) settled = true
  }
  // A swinging chest or window can finish its arc on a player.
  if (settled && mode === 'play') clearSpawn()
}
const firstOutline = new T.Box3Helper(new T.Box3(), 0xffcb39)
firstOutline.visible = false
scene.add(firstOutline)
const outline = new T.Box3Helper(new T.Box3(), 0xff4626)
scene.add(outline)
outline.visible = false
$('#removeMode').onclick = () => {
  closeCraft()
  select(-1)
  placing = { remove: true }
}
$('#weldMode').onclick = () => {
  closeCraft()
  select(-1)
  placing = { weld: true }
  say(t('Select a closed door and a nearby build'), 3)
}
function weldHint() {
  const first = placing.first
  if (first && !stations.includes(first)) {
    placing.first = null
    firstOutline.visible = false
  }
  const target = buildTarget()
  placing.unlink = !!(
    placing.first &&
    target &&
    (placing.first.weld || target.weld)
  )
  if (target?.open || placing.first?.open) return t('Close the door first')
  if (!placing.first)
    return target
      ? t('Select • {0}', buildName(target))
      : t('Aim at a door or build')
  firstOutline.box.setFromObject(placing.first.model.base)
  if (!target)
    return t(
      placing.first.id === 'door'
        ? 'Aim at a nearby build'
        : 'Aim at a closed door',
    )
  const [door, piece] =
    placing.first.id === 'door'
      ? [placing.first, target]
      : [target, placing.first]
  if (!fitsHinge(piece, door))
    return t('Use neighbouring tiles on the same deck')
  if (piece.weld && hingeFor(stations, piece) !== door)
    return t('Unweld from the other door first')
  return t(piece.weld ? 'Unweld • {0}' : 'Weld • {0}', buildName(piece))
}
function buildName(s) {
  return t(recipes.find((r) => r.id === s.id).name)
}
function weldBuild() {
  const target = buildTarget()
  const first = placing.first
  if (!target) return say(weldHint())
  if (target.open || first?.open) {
    select(0)
    return say(t('Close the door first'))
  }
  if (!first || !stations.includes(first)) {
    placing.first = target
    firstOutline.visible = true
    firstOutline.box.setFromObject(target.model.base)
    tone(520)
    return
  }
  const [door, piece] = first.id === 'door' ? [first, target] : [target, first]
  if (!fitsHinge(piece, door))
    return say(t('Use neighbouring tiles on the same deck'))
  if (piece.weld && hingeFor(stations, piece) !== door)
    return say(t('Unweld from the other door first'))
  const attach = !piece.weld
  const done = (ok) => {
    if (!ok) return say(t('Weld unavailable • Check both pieces'))
    tone(attach ? 740 : 340)
    say(t(attach ? 'Welded • Open the door to move it' : 'Weld removed'))
  }
  select(0)
  if (live)
    return connection.action(
      {
        type: 'weld',
        id: piece.id,
        x: piece.x,
        z: piece.z,
        deck: deckOf(piece),
        door: { x: door.x, z: door.z },
        attach,
      },
      done,
    )
  const ok = setWeld(stations, piece, door, attach)
  syncHinges()
  autosave()
  done(ok)
}
function buildTarget() {
  const p = camera.position
  let best = null,
    score = Infinity
  for (const s of stations) {
    if (placing.weld) {
      const first = placing.first
      if (s === first || (s.id !== 'door' && !weldable(s))) continue
      if (first && (first.id === 'door') === (s.id === 'door')) continue
    }
    const pose = s.motion ?? s
    const centre =
      deckOf(s) * height +
      (s.id === 'floor'
        ? height
        : ['stairs', 'beam', 'window', 'door'].includes(s.id)
          ? height / 2
          : 0.6)
    const targets = [{ x: pose.x, z: pose.z, y: centre }]
    if (s.landing)
      targets.push({ ...stairEnd(pose), y: (deckOf(s) + 1) * height })
    for (const target of targets) {
      const dx = target.x - p.x,
        dz = target.z - p.z,
        d = Math.hypot(dx, dz)
      const aim = (-dx * Math.sin(yaw) - dz * Math.cos(yaw)) / (d || 1)
      const dy = target.y - 1.61 - elevation
      if (d > 4.25 || Math.abs(dy) > 4.25 || aim < 0.43) continue
      const rank =
        (1 - aim) * 6 + d * 0.23 + Math.abs(Math.atan2(dy, d) - pitch) * 2
      if (rank < score) {
        score = rank
        best = s
      }
    }
  }
  outline.material.color.setHex(placing.weld ? 0x39ffdf : 0xff4626)
  outline.visible = !!best
  if (best) outline.box.setFromObject(best.model.base)
  return best
}
function rebuildLines() {
  for (const c of cables) c.base.removeFromParent()
  cables.length = 0
  linkPosts()
}
function dismantle() {
  const s = buildTarget()
  if (!s) return
  const { id, x, z } = s
  select(0)
  const done = (ok) =>
    say(
      t(ok ? 'Building removed' : 'Empty it or remove dependent builds first'),
    )
  if (live)
    return connection.action(
      { type: 'remove', id, x, z, deck: deckOf(s) },
      done,
    )
  if (!removeBuild(stations, s)) return done(false)
  s.model.base.removeFromParent()
  syncHinges()
  rebuildLines()
  autosave()
  done(true)
}
function cancelPlacement() {
  outline.visible = false
  firstOutline.visible = false
  placing?.model?.base.removeFromParent()
  placing = null
  spot.visible = false
}
function invalidTarget() {
  const id = placing.recipe.id
  if (id === 'net') return t('Aim at a free outer edge')
  if (id === 'stairs' && standingDeck(elevation) > 0)
    return t('Face two clear tiles to add stairs and a landing.')
  if (id === 'stairs') return t('Place stairs beside a raised tile')
  if (id === 'floor') return t('Aim above the raft or beside a floor tile')
  return t('Face a free tile • Right click to cancel')
}
function positionBuild(model, piece) {
  model.base.position.set(piece.x, 0.55 + deckOf(piece) * height, piece.z)
  model.base.rotation.y = piece.rotation
  model.setLanding?.(piece.landing)
}
function placementPreview() {
  const p = camera.position
  const id = placing.recipe.id
  const currentDeck = standingDeck(elevation)
  // A floor extends the deck underfoot. Beams and stairs go up from it.
  const deck =
    id === 'floor'
      ? Math.max(0, currentDeck - 1)
      : id === 'net'
        ? 0
        : currentDeck
  let best = null,
    score = Infinity
  for (const { x, z } of boat.grid.tiles.values()) {
    const dx = x - p.x,
      dz = z - p.z,
      d = Math.hypot(dx, dz)
    const ahead = -dx * Math.sin(yaw) - dz * Math.cos(yaw)
    if (
      d < (id === 'stairs' && deck ? 0.96 : 1.12) ||
      d > 4.25 ||
      ahead / d < 0.43
    )
      continue
    if (!deck && props.some(([a, b, r]) => Math.hypot(x - a, z - b) < r + 0.5))
      continue
    const rotation =
      id === 'door' || id === 'window'
        ? (Math.round(yaw / (Math.PI / 2)) * Math.PI) / 2
        : ['beam', 'floor', 'zip'].includes(id)
          ? 0
          : Math.atan2(p.x - x, p.z - z)
    const tile =
      id === 'stairs'
        ? planStairs(stations, boat.grid, x, z, yaw, deck)
        : { id, x, z, deck, upper: deck > 0, rotation }
    if (!tile) continue
    if (id === 'net') {
      tile.rotation = [0, Math.PI / 2, Math.PI, -Math.PI / 2]
        .sort((a, b) => Math.cos(a - yaw) - Math.cos(b - yaw))
        .find((rotation) => {
          const c = netCentre({ x, z, rotation })
          return !boat.grid.covers(c.x, c.z) && !reserved(stations, c)
        })
    }
    if (id !== 'stairs' && !canPlace(stations, tile)) continue
    const rank = (1 - ahead / d) * 4 + Math.abs(d - 2.4)
    if (rank < score) {
      score = rank
      best = tile
    }
  }
  const base = placing.model.base
  base.visible = spot.visible = !!best
  if (best) {
    positionBuild(placing.model, best)
    // From the foot of the flight, the landing can hide a flat marker.
    spot.material.depthTest = id !== 'stairs'
    const marker = id === 'stairs' ? stairEnd(best) : best
    const markDeck = deckOf(best) + Number(id === 'stairs' || id === 'floor')
    spot.position.set(marker.x, 0.57 + markDeck * height, marker.z)
    placing.model.animate(time, { stock: 0, elapsed: 0, remaining: 0 })
  }
  return best
}
function placeStation() {
  if (placing.weld) return weldBuild()
  if (placing.remove) return dismantle()
  const tile = placementPreview()
  if (!tile) return say(invalidTarget())
  const { recipe, model } = placing
  if (!spend(bag, recipe)) return say(t('Need more materials'))
  function built() {
    tone(410)
    say(
      recipe.id === 'stairs'
        ? t('Stairs to floor {0} built', deckOf(tile) + 2)
        : t('{0} built', t(recipe.name)),
    )
  }
  if (live) {
    connection.action({ type: 'place', ...tile }, (ok) =>
      ok ? built() : refund(recipe.cost),
    )
    select(0)
    return
  }
  stations.push({
    ...tile,
    ...(tile.id === 'net' ? { haul: [] } : {}),
    model,
    elapsed: 0,
    stock: 0,
    remaining: 0,
    ...(tile.id === 'door'
      ? { open: false }
      : tile.id === 'chest'
        ? { contents: {} }
        : {}),
  })
  linkPosts()
  placing = null
  select(0)
  built()
}

function showChest() {
  const itemNames = [...names, 'Rope', 'Raw fish', null, null, 'Cooked fish']
  const pics = [...icons, '🪢', '🐟', null, null, '🍗']
  $('#chestItems').innerHTML = goods
    .map((i) => {
      const n = activeChest.contents[i] || 0
      const button = (sign, count, label) =>
        '<button data-item="' +
        i +
        '" data-sign="' +
        sign +
        '" ' +
        (!count || transferring ? 'disabled' : '') +
        '>' +
        t(label) +
        ' <b>' +
        count +
        '</b></button>'
      return (
        '<div><span>' +
        pics[i] +
        ' ' +
        t(itemNames[i]) +
        '</span>' +
        button(1, bag[i], 'Store') +
        button(-1, n, 'Take') +
        '</div>'
      )
    })
    .join('')
}
function openChest(s) {
  activeChest = s
  s.viewing = true
  keys.clear()
  touch.reset()
  mode = 'chest'
  if (document.pointerLockElement) document.exitPointerLock()
  showChest()
  $('#storage').showModal()
}
function closeChest() {
  activeChest.viewing = false
  activeChest = null
  $('#storage').close()
  mode = 'play'
  lockMouse()
}
$('#closeChest').onclick = closeChest
$('#storage').oncancel = (e) => {
  e.preventDefault()
  closeChest()
}
$('#chestItems').onclick = (e) => {
  const btn = e.target.closest('button')
  if (!btn || btn.disabled || !activeChest || transferring) return
  const s = activeChest,
    item = Number(btn.dataset.item)
  const store = Number(btn.dataset.sign) > 0
  const stock = store ? bag[item] : s.contents[item]
  if (!goods.includes(item) || !stock) return
  const delta = (store ? 1 : -1) * ($('#stack').checked ? stock : 1)
  if (store) bag[item] -= delta
  const finish = (ok) => {
    transferring = false
    if (store && !ok) bag[item] += delta
    if (!store && ok) bag[item] -= delta
    if (!ok) say(t('Supplies changed • Try again'))
    inventory()
    if (activeChest) showChest()
    tone(ok ? 490 : 125)
  }
  if (!live) return finish(changeChest(s, item, delta))
  transferring = true
  showChest()
  connection.action(
    { type: 'transfer', x: s.x, z: s.z, deck: deckOf(s), item, delta },
    finish,
  )
}
function nearby() {
  if (ride) return null
  const p = camera.position
  let best = null,
    score = Infinity
  for (const s of stations) {
    if (
      floorPiece(s) ||
      s.id === 'window' ||
      s.id === 'stairs' ||
      deckOf(s) !== standingDeck(elevation)
    )
      continue
    const pose = s.motion ?? s
    const dx = pose.x - p.x,
      dz = pose.z - p.z,
      dist = Math.hypot(dx, dz)
    const aim =
      dist < 0.25 ? 1 : (-dx * Math.sin(yaw) - dz * Math.cos(yaw)) / dist
    if (dist > 4.25 || aim < 0.42) continue
    const rank = 0.64 * dist + 3 * (1 - aim)
    if (rank < score) {
      score = rank
      best = s
    }
  }
  return best
}
function buildingHint(s) {
  if (s.id === 'net')
    return t(
      s.haul.length ? 'E • Empty net ({0}/10)' : 'Net empty',
      s.haul.length,
    )
  if (s.id === 'door') return t(s.open ? 'E • Close door' : 'E • Open door')
  if (s.id === 'chest') return t('E • Open chest')
  if (s.id === 'zip')
    return t(
      zipPartner(stations, s)
        ? 'E • Ride zipline'
        : 'Build a second zipline post',
    )
  return stationHint(s, bag)
}
function useStation() {
  if (
    mode !== 'play' ||
    state !== 'idle' ||
    placing ||
    castFish ||
    ride ||
    swimming
  )
    return
  const s = nearby()
  if (!s) return say(t('Face a nearby object'))
  if (s.id === 'net') {
    const empty = (items) =>
      items?.length
        ? award(items.map((type) => ({ type })))
        : say(t('Net empty'))
    if (live)
      return connection.action({ type: 'emptyNet', x: s.x, z: s.z }, empty)
    return empty(s.haul.splice(0))
  }
  if (s.id === 'chest') return openChest(s)
  if (s.id === 'zip') return startRide(s)
  if (s.id === 'door') {
    const { x, z } = s
    if (live)
      connection.action(
        { type: 'door', x, z, deck: deckOf(s), open: !s.open },
        (ok) => {
          if (!ok) say(t('Face a nearby object'))
        },
      )
    else {
      s.open = !s.open
      autosave()
    }
    tone(s.open ? 390 : 280)
    return
  }
  if (live) {
    const { x, z } = s
    if (s.stock)
      connection.action({ type: 'take', x, z, deck: deckOf(s) }, (n) => {
        if (!n) return say(t('Someone else took it'))
        if (s.id === 'water') {
          bag[6] += n
          say(t('+{0} fresh water • Drink with slot 7', n))
          inventory()
        } else receiveMeal(n)
      })
    else if (s.id === 'fire' && !s.remaining && bag[10]) {
      bag[10]--
      inventory()
      connection.action({ type: 'cook', x, z, deck: deckOf(s) }, (ok) => {
        if (!ok) refund({ 10: 1 })
        else say(t('Fish on the fire'))
      })
    } else say(stationHint(s, bag))
    return
  }
  say(interact(s, bag))
  inventory()
  tone(455)
}
function receiveMeal(n = 1) {
  bag[13] += n
  inventory()
  say(t('Cooked fish added • Eat with slot 6'), 3)
  tone(710)
}
function refund(cost) {
  for (const [i, n] of Object.entries(cost)) bag[i] += n
  inventory()
  say(t('Spot unavailable • Supplies returned'))
}
function survival(dt) {
  for (const s of stations) {
    if (!live) {
      advanceStation(s, dt)
      if (s.id === 'fire' && s.stock) {
        s.stock = 0
        receiveMeal()
      }
    }
    s.model.animate(time, s, raids, dt)
  }
  moveHinges()
  let hint = animateFishing(dt)
  if (placing?.weld) hint = weldHint()
  else if (placing?.remove) {
    const s = buildTarget()
    hint = s
      ? t(
          'Remove {0} • Click to confirm',
          t(recipes.find((r) => r.id === s.id).name),
        )
      : t('Aim at a building')
  } else if (placing)
    hint = placementPreview()
      ? t(
          '{0} • Left click to place • Right click to cancel',
          placing.recipe.id === 'stairs'
            ? t('Stairs to floor {0}', standingDeck(elevation) + 2)
            : t(placing.recipe.name),
        )
      : invalidTarget()
  else if (!castFish && state === 'idle' && selected !== 8) {
    const station = nearby()
    if (station) hint = buildingHint(station)
  }
  if (!hint && raids.foes.length) hint = t('Face a zombie • R to defend')
  if (ride) hint = t('Riding zipline')
  if (swimming) hint = t('Swim with WASD • Space near raft to climb')
  const label = $('#action')
  if (label.textContent !== hint) label.textContent = hint
}

function affordable() {
  return bag[1] >= 5 && bag[2] >= 3
}

function showBuild() {
  const active = selected === 8
  hammer.visible = active
  $('#build').hidden = !active
  if (!active) {
    boat.preview(null)
    return
  }
  const tile = boat.grid.target(camera.position, yaw)
  const canPay = affordable() && !(tile && reserved(stations, tile))
  boat.preview(tile, canPay)
  const panel = $('#build')
  panel.classList.toggle('ready', !!tile && canPay)
  const hint = !tile
    ? t('Move closer to an edge')
    : canPay
      ? t('Left click to build')
      : t('Collect more supplies')
  const label = t('{0} foundations', boat.grid.tiles.size)
  if ($('#tileCount').textContent !== label) $('#tileCount').textContent = label
  if ($('#buildHint').textContent !== hint) $('#buildHint').textContent = hint
  const strike = Math.sin(Math.PI * swing)
  hammer.position.set(
    Math.min(0.61, camera.aspect * 0.43),
    -0.29 - 0.1 * strike,
    -0.89,
  )
  hammer.rotation.x = -0.12 - strike * 0.95
}
function expand() {
  const tile = boat.grid.target(camera.position, yaw)
  if (tile && reserved(stations, tile)) return say(t('Remove the net first'))
  if (!tile) return say(t('Move closer and face an open edge'))
  if (!affordable()) return say(t('Each foundation needs 5 wood and 3 plastic'))
  if (live) {
    bag[1] -= 5
    bag[2] -= 3
    swing = 1
    inventory()
    connection.action({ type: 'build', ...tile }, (ok) => {
      if (!ok) return refund({ 1: 5, 2: 3 })
      tone(160)
      say(t('Foundation built • {0} tiles', boat.grid.tiles.size))
    })
    return
  }
  if (!boat.build(tile)) return
  bag[1] -= 5
  bag[2] -= 3
  swing = 1
  tone(160)
  inventory()
  showBuild()
  say(t('Foundation built • {0} tiles', boat.grid.tiles.size), 1.6)
}
function upgrade() {
  if (bag[1] < 10 || bag[2] < 5 || bag[3] < 5 || bag[4] < 3 || coins < 20)
    return say(t('Need 10 🪵  5 🧴  5 🌿  3 ⚙️  20 🪙'), 4)
  bag[1] -= 10
  bag[2] -= 5
  bag[3] -= 5
  bag[4] -= 3
  coins -= 20
  if (live) {
    inventory()
    connection.action({ type: 'upgrade', level }, (ok) => {
      if (!ok) {
        coins += 20
        refund({ 1: 10, 2: 5, 3: 5, 4: 3 })
      } else
        say(t('Base level {0} • Longer hook range and slower hunger', level))
    })
    return
  }
  level++
  say(t('Base level {0} • Longer hook range and slower hunger', level))
  tone(880)
  inventory()
}
function use() {
  if (selected === 8) return expand()
  if (selected >= 5) {
    const index = [1, 2, 0][selected - 5]
    const slot = selected === 5 && bag[13] ? 13 : selected
    if (!bag[slot]) return say(t('Out of {0}', t(names[selected])))
    if (stats[index] >= 99) return say(t('{0} is full', t(labels[index])))
    bag[slot]--
    stats[index] = Math.min(100, stats[index] + 40)
    tone(480)
    say(t('{0} used', t(slot === 13 ? 'Cooked fish' : names[selected])))
  } else say(t('{0} • Select 9 to build or upgrade', t(names[selected])))
  inventory()
}
function select(i) {
  if (state !== 'idle' || (swimming && i === 8)) return
  cancelPlacement()
  endFishing()
  bow.visible = i === -3
  sword.visible = i === -2
  selected = i
  inventory()
  showBuild()
  if (i === -3) return say('🏹 ' + t('Arrows') + ' × ' + bag[17])
  if (i === -2) return say(t('Sword • Left click to swing'))
  if (i === -1) return
  if (i === 8) return say(t('Face the edge where you want to build'), 2)
  say(
    t(i === 5 && bag[13] ? 'Cooked fish' : names[i]) +
      ' • ' +
      (i >= 5
        ? t('Left click to use')
        : i
          ? t('Base material')
          : t('Hold left click to cast')),
  )
}
function reset() {
  raids = freshRaids()
  raidDamage = paidShares = nextSwing = 0
  yaw = Math.PI
  pitch = -0.215
  ride = null
  elevation = vy = jump = 0
  for (const c of cables) c.base.removeFromParent()
  cables.length = 0
  stats = [100, 83, 78, 100]
  const startingStock = 10
  pets = restorePets()
  bag = Array(14).fill(startingStock)
  bag[13] = 0
  bag[12] = 0
  swimming = armoured = avatar.armour.visible = false
  shark.reset()
  $('#bagButton').classList.remove('protected')
  bag[5] = bag[6] = 5 // Food and fresh water
  bag[0] = bag[8] = null // Hook and hammer are permanent tools.
  bag[11] = 0 // The fishing rod is crafted.
  coins = startingStock
  level = 1
  dash.reset()
  shot = null
  arrow.root.visible = bow.visible = false
  sword.visible = false
  selected = 0
  camera.position.set(0, 2.16, 1.65)
  state = 'idle'
  cancelPlacement()
  endFishing()
  for (const s of stations) s.model.base.removeFromParent()
  stations.length = 0
  joints.clear()
  boat.reset()
  swing = 0
  showBuild()
  caught.clear()
  nextFetch = 0
  waterClock = 0
  floats.forEach((f) => (f.cycle = 0))
  floats.forEach(spawn)
  // Give the opening cast a clear path through a plank, bottle and barrel.
  inventory()
  say(t('Hold left click to charge • Release to cast'), 7)
}
function handPoint() {
  if (third) return avatar.grip.getWorldPosition(new V())
  return camera.localToWorld(new V(0.43, -0.37, -0.76))
}
function cast() {
  from.copy(handPoint())
  const dir = new V(-Math.sin(yaw), 0, -Math.cos(yaw))
  const distance = 4 + charge * (17 + 2 * (level - 1))
  target.copy(camera.position).addScaledVector(dir, distance)
  target.y = 0.1
  flight = 0
  reeling = false
  state = 'flying'
  tone(285)
}
// A cast travels in an arc, then waits in the water for a right click.
function line(dt) {
  hand.visible =
    !swimming &&
    !fishing &&
    selected === 0 &&
    (state === 'idle' || state === 'charging')
  hand.scale.setScalar(mobile && camera.aspect < 0.9 ? 0.56 : 0.79)
  hand.position.set(
    mobile ? Math.min(0.51, camera.aspect * 0.47) : 0.51,
    -0.33 +
      (state === 'charging' ? charge * 0.15 : 0) +
      0.012 * Math.sin(time * 2),
    -0.84,
  )
  hook.visible = cord.visible = state !== 'idle' && state !== 'charging'
  $('#power').hidden = state !== 'charging'
  if (state === 'charging') {
    charge = Math.min(1, charge + dt * 0.85)
    $('#power i').style.width = charge * 100 + '%'
  }
  if (!hook.visible) return
  let pos = hook.position
  if (state === 'flying') {
    flight = Math.min(1, flight + dt * 1.45)
    pos.lerpVectors(from, target, flight)
    pos.y += Math.sin(Math.PI * flight) * 2
    if (flight === 1) {
      state = 'water'
      tone(145)
      say(t('Right click to reel through supplies'), 6)
    }
  } else {
    path.start.copy(pos)
    if (reeling) {
      const delta = handPoint().sub(pos)
      if (Math.hypot(delta.x, delta.z) < 0.65) {
        if (caught.size) collect()
        else say(t('Empty hook • Cast past items and reel through them'))
        state = 'idle'
        hook.visible = cord.visible = false
        return
      }
      pos.addScaledVector(delta, Math.min(1, (dt * 11) / delta.length()))
    }
    const overDeck = boat.grid.covers(pos.x, pos.z)
    pos.y = overDeck ? Math.max(1.05, pos.y) : 0.14 + 0.09 * Math.sin(time * 2)
    // Sweep the entire distance travelled, even at low frame rates.
    path.end.copy(pos)
    const before = caught.size
    if (!overDeck) {
      for (const f of floats) {
        if (caught.has(f) || f.pending || !f.model.visible) continue
        if (path.start.equals(pos)) nearest.copy(pos)
        else path.closestPointToPoint(f.model.position, true, nearest)
        if (nearest.distanceToSquared(f.model.position) <= 1.65 ** 2)
          caught.add(f)
      }
    }
    if (caught.size > before) tone(480 + Math.min(8, caught.size) * 55)
    if (caught.size) {
      const label =
        t('{0} hooked', caught.size) +
        (reeling ? '' : ' • ' + t('Right click to reel in'))
      if ($('#message').textContent !== label) say(label, Infinity)
      // Trail the haul behind the hook in staggered rows.
      const outward = pos.clone().sub(handPoint())
      outward.y = 0
      outward.normalize()
      let i = 0
      for (const f of caught) {
        const side = i === 0 ? 0 : i % 2 ? -0.78 : 0.78
        const offset = Math.ceil(i / 2) * 1.25
        f.model.position.copy(pos).addScaledVector(outward, offset)
        f.model.position.x += side * outward.z
        f.model.position.z -= side * outward.x
        f.model.position.y += 0.19
        i++
      }
    }
  }
  const end = handPoint(),
    delta = end.clone().sub(pos)
  cord.position.lerpVectors(pos, end, 0.5)
  cord.scale.y = delta.length()
  cord.quaternion.setFromUnitVectors(up, delta.normalize())
}
function bite(loss, crew = false) {
  if (!crew) loss = sharkLoss(pets, loss)
  stats[0] = Math.max(0, stats[0] - loss)
  say(
    t(
      crew === 'zombie'
        ? 'Zombie raid • −{0} HP'
        : crew
          ? 'Friendly fire • −{0} HP'
          : 'Shark bite • −{0} HP',
      loss,
    ),
    2.4,
  )
  tone(86)
  $('#damage').animate([{ opacity: 1 }, { opacity: 0 }], { duration: 650 })
}
// Walk off any edge. In water, collide with the hull until climbing aboard.
function move(dt) {
  const x =
      Number(keys.has('KeyD')) - Number(keys.has('KeyA')) + touch.motion.x,
    z = Number(keys.has('KeyS')) - Number(keys.has('KeyW')) + touch.motion.z
  const sprint =
    (x || z) &&
    (keys.has('ShiftLeft') || keys.has('ShiftRight') || touch.motion.sprint) &&
    stats[3] > 1
  const change = new V(x, 0, z)
    .clampLength(0, 1)
    .applyAxisAngle(up, yaw)
    .multiplyScalar(dt * (sprint ? sprintSpeed : 3))
  const p = camera.position
  dash.step(dt, change)
  if (swimming) change.multiplyScalar(0.62)
  if (ride) rideFrame(dt)
  else {
    // Keep steps short enough to follow the ramp and collide with thin doors
    // even when sprinting on devices that drop frames.
    const steps = Math.max(1, Math.ceil(change.length() / 0.15))
    for (let n = 0; n < steps; n++) {
      for (const axis of ['x', 'z']) {
        const old = p[axis]
        p[axis] += change[axis] / steps
        if (swimming ? boat.grid.covers(p.x, p.z) : blocked(p.x, p.z))
          p[axis] = old
      }
      if (swimming) continue
      const feet = elevation + jump
      const floor = foundationHeight(stations, p.x, p.z, feet)
      if (floor !== elevation) {
        // Snap down individual treads, but fall naturally off a high edge.
        jump =
          !jump && vy <= 0 && Math.abs(elevation - floor) < 0.4
            ? 0
            : feet - floor
        elevation = floor
      }
      vy -= (15 * dt) / steps
      jump += (vy * dt) / steps
      if (elevation > 0 || boat.grid.covers(p.x, p.z)) {
        if (jump <= 0) jump = vy = 0
        if (
          jump > 0.62 &&
          hasFloor(stations, p.x, p.z, standingDeck(elevation) + 1, true)
        ) {
          jump = 0.62
          vy = Math.min(vy, 0)
        }
      } else if (jump <= -1.47) enterWater()
    }
  }
  p.y = swimming
    ? 0.69 + 0.062 * Math.sin(time * 3)
    : 2.16 + elevation + jump + boat.deck.position.y
  if (live) shark.follow(snapshot.world.shark, dt, time, boat.grid)
  else if (shark.update(dt, time, p, swimming, boat.grid)) {
    const loss = biteDamage(armoured)
    bite(loss)
  }
  camera.rotation.set(pitch, yaw, 0, 'YXZ')
  if (third)
    avatar.animate({
      position: p,
      yaw,
      pitch,
      time,
      dt,
      jump,
      swimming,
      walking: !!(x || z),
      sprinting: sprint,
      tool:
        selected === -3
          ? 'bow'
          : selected === -2
            ? 'sword'
            : swimming
              ? ''
              : fishing
                ? 'rod'
                : selected === 8
                  ? 'hammer'
                  : selected === 0 && ['idle', 'charging'].includes(state)
                    ? 'hook'
                    : '',
      swing: Math.sin(Math.PI * swing),
      charge: state === 'charging' ? charge : 0,
      bite: castFish?.biting,
    })
  stats[3] = T.MathUtils.clamp(
    stats[3] + dt * (sprint ? -19 : recovery(pets)),
    0,
    100,
  )
  stats[1] = Math.max(0, stats[1] - (dt * 0.17) / (1 + 0.1 * (level - 1)))
  stats[2] = Math.max(0, stats[2] - dt * (sprint ? 0.46 : 0.245))
  if (!stats[1] || !stats[2]) stats[0] = Math.max(0, stats[0] - dt * 3)
  bars.forEach((b, i) => {
    const percent = Math.round(stats[i]) + '%'
    if (b.style.width !== percent) b.style.width = percent
  })
}
function soloSailor() {
  const { x, y, z } = camera.position
  return {
    x,
    y,
    z,
    yaw,
    hp: stats[0],
    swimming,
    armour: armoured,
    pitch,
    tool: selected === -3 ? 'bow' : selected === -2 ? 'sword' : '',
  }
}
function update(dt, activeSeconds) {
  move(dt)
  if (!live && stats[0] > 0) {
    const sailor = soloSailor()
    const count = raids.number
    advanceRaids(raids, activeSeconds, [sailor], { grid: boat.grid, stations })
    if (sailor.raidWins) {
      coins += grantRaidLoot(bag, rewardShares(sailor))
      inventory()
    }
    if (sailor.raidDamage) bite(sailor.raidDamage, 'zombie')
    if (sailor.raidDamage || count !== raids.number) autosave()
  }
  drift(dt)
  line(dt)
  survival(dt)
  arrow.play(shot, dt)
  if (mobile) refreshTouch()
  swing = Math.max(0, swing - 3.5 * dt)
  if (selected === -2) {
    const f = Math.sin(Math.PI * swing)
    sword.position.set(
      Math.min(0.31, camera.aspect * 0.23) - f * 0.28,
      -0.35,
      -0.79,
    )
    sword.rotation.set(-0.53 - f * 0.8, 0, -0.26 + f * 0.98)
  }
  if (selected === 8) showBuild()
  if (time > noticeUntil)
    $('#message').textContent =
      stats[2] < 20
        ? t('Thirsty • Select 7 and left click')
        : stats[1] < 20
          ? t('Hungry • Select 6 and left click')
          : ''
  if (saveReady && time >= nextSave) autosave()
  if (stats[0] <= 0) pause(true)
}
let audio,
  setMusicVolume,
  previousMusic = preferences.music || defaults.music
function syncMusic() {
  const playing = preferences.sound && preferences.music > 0 && mode === 'play'
  if (playing) setMusicVolume ??= makeMusic(audio)
  setMusicVolume?.(playing ? preferences.music / 100 : 0)
}
function tone(hz) {
  if (!preferences.sound || !preferences.effects || !audio) return
  const o = audio.createOscillator(),
    g = audio.createGain()
  o.frequency.value = hz
  g.gain.setValueAtTime((0.09 * preferences.effects) / 80, audio.currentTime)
  g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + 0.24)
  o.connect(g).connect(audio.destination)
  o.start()
  o.stop(audio.currentTime + 0.25)
}
function syncSpeaker() {
  const sound = preferences.sound
  $('#audio').setAttribute('aria-pressed', String(sound))
  $('#waves').setAttribute(
    'd',
    sound ? 'M16 9Q19 12 16 15M19 5Q26 12 19 19' : 'M16 9L22 15M22 9L16 15',
  )
  syncMusic()
}
syncSpeaker()
$('#audio').onclick = () => {
  preferences.sound = !preferences.sound
  audio ??= new AudioContext()
  saveSettings(preferences)
  syncSpeaker()
  tone(510)
}

const optionsPanel = $('#settings')
const fields = optionsPanel.querySelectorAll('[name]')
function showPreferences() {
  for (const field of fields) {
    const value = preferences[field.name]
    if (field.type === 'checkbox') field.checked = value
    else field.value = value
    if (field.type === 'range') {
      const display = field.parentNode.querySelector('output')
      display.value = value + field.dataset.unit
      field.setAttribute('aria-valuetext', display.value)
    }
  }
  $('#preferences').classList.toggle('muted', !preferences.sound)
}
function applyPreferences(graphics) {
  voice.volume()
  $('#settingsWarning').hidden = saveSettings(preferences)
  showPreferences()
  syncSpeaker()
  if (graphics) {
    scale = 1
    slow = 0
    resize()
    if (mode !== 'menu') drawWorld()
  }
}
for (const field of fields) {
  field.oninput = () => {
    const key = field.name
    preferences[key] =
      field.type === 'checkbox'
        ? field.checked
        : field.type === 'range'
          ? field.valueAsNumber
          : field.value
    if (key === 'music' && preferences.music > 0)
      previousMusic = preferences.music
    applyPreferences(key === 'quality' || key === 'fov')
  }
  if (field.name === 'effects' || field.name === 'sound')
    field.onchange = () => {
      if (preferences.sound && preferences.effects) {
        audio ??= new AudioContext()
        audio.resume()
        tone(510)
      }
    }
}
$('#openSettings').onclick = () => {
  showPreferences()
  optionsPanel.showModal()
  optionsPanel.scrollTop = 0
}
$('#resetSettings').onclick = () => {
  Object.assign(preferences, defaults)
  previousMusic = defaults.music
  applyPreferences(true)
}
$('#closeSettings').onclick = () => optionsPanel.close()
$('#full').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch {
    $('#full').textContent = '×'
    $('#full').title = t('Fullscreen unavailable in this browser')
  }
}
function renderControls() {
  const controlRows = mobile
    ? [
        ['Move', 'Left stick'],
        ['Look', 'Swipe the sea'],
        ['Sprint', 'Push past the rim'],
        ['Jump / climb', 'Jump'],
        ['Cast', 'Hold Cast, then release'],
        ['Reel in', 'Tap Reel in'],
        ['Select slot', 'Tap an item'],
        ['Build foundation', 'Hammer, then Build'],
        ['Upgrade base', 'Hammer, then Upgrade'],
        ['Craft / equip rod', 'Hammer icon / rod icon'],
        ['Fishing rod', 'Tap Catch in green'],
        ['Defend against zombies', 'Defend'],
        ['Use buildings', 'Action button'],
        ['Inventory', 'Bag icon'],
        ['Switch view', 'Camera icon'],
        ['Pause', 'Ⅱ'],
      ]
    : [
        ['Move', 'W A S D'],
        ['Look', 'Mouse'],
        ['Jump / Sprint', 'Space / Shift'],
        ['Charge hook', 'Hold left click'],
        ['Cast', 'Release left click'],
        ['Reel in', 'Right click'],
        ['Select slot', '1–9 or wheel'],
        ['Use selected item', 'Left click'],
        ['Build foundation', '9 + left click'],
        ['Upgrade base', '9 + right click'],
        ['Craft / equip rod', 'C / F'],
        ['Fish / stop line in green', 'Left click'],
        ['Sword', 'G'],
        ['Bow', 'T'],
        ['Dash', 'Q'],
        ['Join voice', 'K'],
        ['Defend against zombies', 'R'],
        ['Use buildings', 'E'],
        ['Inventory', 'B / I'],
        ['Climb onto raft', 'Space'],
        ['Switch view', 'V'],
        ['Toggle music', 'M'],
        ['Pause', 'Esc'],
      ]
  $('section').innerHTML = controlRows
    .map(([a, b]) => '<div>' + t(a) + '<b>' + t(b) + '</b></div>')
    .join('')
}
$('#controls').onclick = () => {
  $('dialog').showModal()
  $('dialog').scrollTop = 0
}
$('#back').onclick = () => $('dialog').close()
function translateMenu() {
  document.documentElement.lang = language
  for (const el of document.querySelectorAll('[data-text]'))
    el.textContent = t(el.dataset.text)
  $('#bagButton').ariaLabel = t('Inventory') + (mobile ? '' : ' (B)')
  if (mobile) {
    for (const [selector, key] of Object.entries({
      '#mobilePause': 'Pause',
      '#mobileJump': 'Jump',
      '#mobileCraft': 'Craft',
      '#mobileView': 'Switch view',
      '#mobileRod': 'Fishing rod',
      '#stick': 'Move',
    }))
      $(selector).ariaLabel = t(key)
  }
  $('#audio').ariaLabel = t('Toggle sound')
  $('#openSettings').ariaLabel = $('#openSettings').title = t('Settings')
  $('#full').ariaLabel = t('Toggle fullscreen')
  if ($('#full').title)
    $('#full').title = t('Fullscreen unavailable in this browser')
  $('#saveNote').hidden = live || mode === 'menu'
  $('#start span').textContent = t(
    mode === 'dead' ? 'Respawn' : mode === 'pause' ? 'Resume' : 'Single Player',
  )
  if (mode === 'pause' || mode === 'dead')
    $('.brand').innerHTML =
      '<h2>' + t(mode === 'dead' ? 'Game Over' : 'Paused') + '</h2>'
  bars.forEach((el, i) => (el.closest('div').title = t(labels[i])))
  for (const el of document.querySelectorAll('[data-lang]'))
    el.setAttribute('aria-pressed', String(el.dataset.lang === language))
  renderControls()
  if (bag) {
    inventory()
    say('')
    $('#action').textContent = ''
  }
}
$('#languages').onclick = () => $('#languageMenu').showModal()
$('#languageMenu').onclick = (e) => {
  if (e.target.dataset.lang) {
    setLanguage(e.target.dataset.lang)
    translateMenu()
    $('#languageMenu').close()
  }
}
$('#languageBack').onclick = () => $('#languageMenu').close()
translateMenu()

function pause(dead = false) {
  if (mode !== 'play') return
  touch.reset()
  mode = dead ? 'dead' : 'pause'
  syncMusic()
  keys.clear()
  if (state === 'charging') state = 'idle'
  if (document.pointerLockElement) document.exitPointerLock()
  $('#multiplayer').hidden = true
  $('#leaveRoom').hidden = false
  $('#leaveRoom').dataset.text = live ? 'Leave room' : 'Return to menu'
  $('#roomInfo').hidden = $('#pauseInvite').hidden = !live
  $('#pauseBag').hidden = dead
  $('#menu').hidden = $('nav').hidden = false
  $('#hud').hidden = true
  translateMenu()
  document.body.classList.add('paused')
}
function renderSlots(multi) {
  const container = $(multi ? '#roomSlots' : '#soloSlots')
  container.replaceChildren()
  if (!multi) $('#slotStatus').textContent = t('Choose a game')
  for (const slot of slots) {
    const save = multi ? readRoom(slot) : readSolo(slot)
    const button = document.createElement('button')
    button.dataset.slot = slot
    button.className = save ? 'occupied' : 'vacant'
    if (multi && !save && !$('#roomSlots .vacant')) button.id = 'createRoom'
    const symbol = document.createElement('span')
    symbol.className = 'slotSymbol'
    symbol.textContent = save ? '⚓' : '+'
    const label = document.createElement('span')
    label.textContent = t('GAME {0}', slot)
    const details = document.createElement('small')
    details.textContent = save
      ? (multi ? save.code : t('Base Lv. {0}', save.level)) +
        ' • ' +
        t('{0} foundations', multi ? save.size : 16 + save.tiles.length)
      : t(multi ? 'Create room' : 'New game')
    label.append(details)
    const arrow = document.createElement('span')
    arrow.textContent = '›'
    button.append(symbol, label, arrow)
    button.onclick = () => {
      if (multi) {
        $('#roomCode').value = save?.code || ''
        enterRoom(save ? 'join' : 'create', slot)
      } else {
        soloSlot = slot
        $('#games').close()
        beginPlay()
      }
    }
    if (save) {
      const row = document.createElement('div')
      row.className = 'savedRow'
      const remove = document.createElement('button')
      remove.className = 'deleteSolo'
      remove.dataset.deleteSlot = slot
      remove.setAttribute('aria-label', t('Delete GAME {0}', slot))
      remove.innerHTML =
        '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M3 6h18M9 6V3h6v3M5 6l1.5 15h11L19 6M10 10v7m4-7v7"/></svg>'
      remove.append(t('Delete'))
      remove.onclick = () => confirmRemoval(slot, save, multi)
      row.append(button, remove)
      container.append(row)
    } else container.append(button)
  }
}
function confirmRemoval(slot, save, multi) {
  const dialog = $('#deleteGame'),
    confirm = $('#confirmDelete')
  $('#deleteTitle').textContent = t('Delete GAME {0}?', slot)
  const warning = $('#deleteWarning')
  warning.textContent = multi
    ? t(
        'Remove room {0} and your supplies from this browser? Your friends keep the shared raft. You can rejoin with the code.',
        save.code,
      )
    : t(warning.dataset.text)
  $('#deleteError').hidden = true
  confirm.disabled = false
  confirm.onclick = () => {
    if (!dialog.open) return
    const status = multi ? deleteRoomSave(slot, save) : deleteSolo(slot, save)
    if (status === 'failed') {
      $('#deleteError').textContent = t(
        'Could not delete the save. Please try again.',
      )
      $('#deleteError').hidden = false
      return
    }
    dialog.close()
    renderSlots(multi)
    $(multi ? '#roomError' : '#slotStatus').textContent =
      status === 'deleted'
        ? t('GAME {0} deleted', slot)
        : t('Save changed. Check the slot and try again.')
    $(multi ? '#roomSlots' : '#soloSlots')
      .querySelector('[data-slot="' + slot + '"]')
      .focus()
  }
  dialog.showModal()
  $('#cancelDelete').focus()
}
$('#cancelDelete').onclick = () => $('#deleteGame').close()
window.addEventListener('storage', (event) => {
  if (!live && saveReady && removedSolo(event, soloSlot)) {
    saveReady = false
    $('#saveNote').textContent = t(
      'Save deleted in another tab. Autosave is off.',
    )
    $('#saveNote').classList.add('warning')
  }
})
$('#closeGames').onclick = () => $('#games').close()
$('#start').onclick = () => {
  if (mode === 'menu' && !live) {
    renderSlots(false)
    $('#games').showModal()
    return
  }
  beginPlay()
}
function beginPlay() {
  if (live && mode === 'dead') {
    stats = [100, 83, 78, 100]
    swimming = false
    state = 'idle'
    caught.clear()
    select(0)
    jump = vy = 0
    respawn()
    clearSpawn()
  } else if (mode !== 'pause') {
    saveReady = false
    reset()
    if (live) {
      respawn()
      restorePlayer(readPlayer(roomSlot, snapshot.world.code))
      applyWorld(snapshot)
      inventory()
    } else {
      restoreSolo(readSolo(soloSlot))
    }
    saveReady = true
    if (
      live &&
      (current().load ||
        snapshot.world.shark.load ||
        snapshot.world.stations.some(retired))
    )
      connection.action({ type: 'recoverBuilds' }, recoverBuilds)
    autosave()
  }
  mode = 'play'
  if (mobile) refreshTouch()
  connection?.refresh()
  resize()
  $('#menu').hidden = $('footer').hidden = $('nav').hidden = true
  $('#raid').hidden = false
  $('#hud').hidden = false
  document.body.classList.remove('paused')
  lockMouse()
  audio ??= new AudioContext()
  audio.resume()
  syncMusic()
  tone(595)
}
function lockMouse() {
  if (mobile) return
  canvas
    .requestPointerLock?.()
    ?.catch(() =>
      say(t('Mouse capture unavailable • Move mouse over game to look')),
    )
}
document.onpointerlockchange = () => {
  if (document.pointerLockElement && mode !== 'play' && !match)
    document.exitPointerLock()
  if (!mobile && !document.pointerLockElement) pause()
}
window.onblur = () => pause()
window.onkeydown = (e) => {
  if (
    ['pause', 'menu'].includes(mode) &&
    document.querySelector('dialog[open]')
  )
    return
  if (!e.repeat && ['KeyB', 'KeyI'].includes(e.code)) {
    if (mode === 'bag') return closeBag()
    if (mode === 'play' || mode === 'pause') return openBag()
  }
  if (mode === 'chest' && e.code === 'KeyE' && !e.repeat) return closeChest()
  if (mode === 'voyage' && e.code === 'Escape') return trip.leave()
  if (mode === 'craft' && e.code === 'KeyC' && !e.repeat) return closeCraft()
  if (mode !== 'play') return
  if (e.code === 'Escape') return pause()
  keys.add(e.code)
  if (e.repeat) return
  if (e.code === 'KeyV') return toggleView()
  if (swimming) {
    if (e.code === 'Space') return climb()
    if (['KeyC', 'KeyF', 'KeyE', 'Digit9'].includes(e.code))
      return say(t('Climb onto the raft first'))
  }
  if (e.code === 'KeyR' && raids.foes.length) return repel()
  if (e.code === 'KeyC') return openCraft()
  if (e.code === 'KeyQ') return tryDash()
  if (e.code === 'KeyT' && bag[16]) return select(selected === -3 ? 0 : -3)
  if (e.code === 'KeyG' && bag[14]) return select(selected === -2 ? 0 : -2)
  if (e.code === 'KeyF') return equipRod()
  if (e.code === 'KeyE') return useStation()
  if (e.code === 'KeyM') {
    if (preferences.music > 0) {
      previousMusic = preferences.music
      preferences.music = 0
    } else preferences.music = previousMusic
    saveSettings(preferences)
    syncMusic()
    say(
      !preferences.sound
        ? t('Sound muted • Enable sound in the pause menu')
        : preferences.music
          ? t('Music on')
          : t('Music off'),
    )
  }
  if (e.code === 'Space') jumpOrClimb()
  if (/^Digit[1-9]$/.test(e.code)) select(+e.code.at(-1) - 1)
}
window.onkeyup = (e) => keys.delete(e.code)
canvas.onwheel = (e) => {
  if (mode === 'play') select((selected + Math.sign(e.deltaY) + 9) % 9)
}
window.onmousemove = (e) => {
  if (mode !== 'play' || mobile) return
  const view = turnCamera(
    preferences,
    yaw,
    pitch,
    e.movementX,
    e.movementY,
    0.0024,
  )
  yaw = view.yaw
  pitch = view.pitch
}
window.oncontextmenu = (e) => e.preventDefault()
canvas.onmousedown = (e) => {
  if (!mobile) useTool(e.button)
}
function tryDash() {
  if (mode !== 'play' || ride || swimming || stats[3] < 20) return
  const x = Number(keys.has('KeyD')) - Number(keys.has('KeyA')) + touch.motion.x
  const z = Number(keys.has('KeyS')) - Number(keys.has('KeyW')) + touch.motion.z
  if (dash.start(x, z, yaw)) {
    stats[3] -= 20
    tone(410)
  }
}
$('#dash').onclick = tryDash
function fireArrow() {
  if (time < nextSwing) return
  if (!bag[17]) return say(t('Craft arrows'))
  nextSwing = time + 0.75
  bag[17]--
  swing = 1
  tone(490)
  const p = soloSailor()
  const loss = shootArrow(live ? null : raids, p, live ? [] : [p], time)
  shot = p.arrow
  const hit = (n) => {
    if (n) say(t('Hit • −{0} HP', n), 0.75)
  }
  if (live) connection.action({ type: 'shoot' }, hit)
  else {
    hit(loss)
    if (p.raidWins) coins += grantRaidLoot(bag, rewardShares(p))
  }
  inventory()
}
function repel() {
  if (mode === 'play' && !swimming && !ride && raids.foes.length)
    strike('defend')
}
$('#defend').onclick = repel
function strike(type) {
  if (time < nextSwing) return
  nextSwing = time + 0.75
  swing = 1
  tone(250)
  function feedback(loss) {
    if (loss) say(t('Hit • −{0} HP', loss), 0.72)
    else if (type === 'defend' && raids.foes.length)
      say(t('Face a zombie and get closer'), 0.8)
  }
  if (live) return connection.action({ type }, feedback)
  if (type !== 'defend') return say(t('Friendly fire needs a crew'))
  const sailor = soloSailor()
  const loss = defendRaid(raids, sailor, [sailor])
  feedback(loss)
  if (sailor.raidWins) {
    coins += grantRaidLoot(bag, rewardShares(sailor))
    inventory()
  } else if (loss) autosave()
}
function useTool(button) {
  if (mode !== 'play' || ride) return
  if (swimming && (selected < 5 || selected > 7))
    return say(t('Climb onto the raft first'))
  if (placing) {
    if (button === 0) placeStation()
    else if (button === 2) select(0)
    return
  }
  if (fishing) {
    if (button === 0) fishClick()
    else if (button === 2) select(0)
    return
  }
  if (button === 2) {
    if (selected === 8) return upgrade()
    reeling = true
    return
  }
  if (button !== 0 || state !== 'idle') return
  if (selected === -3) return fireArrow()
  if (selected === -2) return strike(raids.foes.length ? 'defend' : 'swing')
  if (selected) return use()
  state = 'charging'
  charge = 0
  say('')
}
window.onmouseup = (e) => {
  if (mobile) return
  if (mode === 'play' && state === 'charging' && e.button === 0) cast()
}

// Joining and launching are separate so the browser can capture the mouse on Set sail.
const online = $('#online')
function current() {
  return snapshot.crew.find((p) => p.id === snapshot.id)
}
function respawn() {
  const slot = live ? current().slot : 0
  const [x, z] = [
    [0, 1.65],
    [-1.65, 2.3],
    [1.65, 1.65],
    [0, -0.25],
  ][slot]
  ride = null
  elevation = 0
  camera.position.set(x, 2.16, z)
  yaw = Math.PI
  pitch = -0.215
}
function pose() {
  if (match) return match.pose()
  const p = live ? camera.position : current()
  return {
    x: p.x,
    y: p.y,
    z: p.z,
    yaw: live ? yaw : Math.PI,
    pitch: live ? pitch : 0,
    name: $('#nameTag').textContent,
    look: appearance(),
    petMask: live ? petMask(pets) : 0,
    hp: live ? stats[0] : 100,
    armour: armoured,
    swimming,
    away: mode !== 'play',
    charge: state === 'charging' ? charge : 0,
    swing: Math.sin(Math.PI * swing),
    tool:
      selected === -3
        ? 'bow'
        : selected === -2
          ? 'sword'
          : swimming
            ? ''
            : fishing
              ? 'rod'
              : selected === 8
                ? 'hammer'
                : selected === 0
                  ? 'hook'
                  : '',
    line: castFish
      ? gear.float.position.toArray()
      : hook.visible
        ? hook.position.toArray()
        : null,
  }
}
function restoreBuildings(world) {
  for (const tile of world.tiles)
    if (!boat.grid.covers(tile.x, tile.z)) boat.build(tile)
  const key = (s) =>
    [s.id, s.x, s.z, deckOf(s), s.rotation, !!s.landing].join(',')
  const previous = new Map(stations.map((s) => [key(s), s]))
  const updated = []
  for (const remote of world.stations) {
    const k = key(remote)
    let s = previous.get(k)
    previous.delete(k)
    if (!s) {
      const model = building(boat.deck, remote.id)
      positionBuild(model, remote)
      if (model.hinge && remote.open) model.hinge.rotation.y = swingAngle
      s = { model }
    }
    updated.push(s)
    const changed =
      s === activeChest &&
      JSON.stringify(s.contents) !== JSON.stringify(remote.contents)
    if (!remote.weld) delete s.weld
    Object.assign(s, remote)
    if (changed) showChest()
  }
  for (const s of previous.values()) {
    if (s === activeChest) closeChest()
    s.model.base.removeFromParent()
  }
  stations.splice(0, stations.length, ...updated)
  syncHinges()
  if (previous.size) rebuildLines()
  else linkPosts()
}
function applyWorld(data) {
  const { world, crew, id } = data
  if (!live) return
  remotes.sync(crew, id)
  restoreBuildings(world)
  clearSpawn()
  const revision = world.code + '-' + world.tiles.length + '-' + world.level
  if (revision !== lastRoom) {
    roomSlot =
      roomSlot && readRoom(roomSlot)?.code === world.code
        ? rememberRoom(world, roomSlot)
        : null
    lastRoom = revision
  }
  if (level !== world.level) {
    level = world.level
    inventory()
  }
  const p = current()
  if (world.raids) raids = world.raids
  if ((p.raidDamage || 0) > raidDamage && mode !== 'dead')
    bite(p.raidDamage - raidDamage, 'zombie')
  raidDamage = p.raidDamage || 0
  const shares = rewardShares(p)
  if (shares > paidShares) {
    coins += grantRaidLoot(bag, shares - paidShares)
    inventory()
  }
  paidShares = shares
  if (p.damage > damage && mode !== 'dead') bite(p.damage - damage)
  damage = p.damage
  if ((p.friendly || 0) > friendly && mode !== 'dead')
    bite(p.friendly - friendly, true)
  friendly = p.friendly || 0
  if (p.meals > meals) receiveMeal(p.meals - meals)
  meals = p.meals
}
function roomText() {
  if (!snapshot) return
  const code = snapshot.world.code
  const count = snapshot.crew.length + ' / 4'
  const text =
    signal === 'ok'
      ? t('Room') + ' ' + code + '  •  ' + count
      : t(
          signal === 'expired'
            ? 'Room closed • Return to menu'
            : 'Reconnecting…',
        )
  $('#crewBadge').textContent = $('#roomInfo').textContent = text
  $('#crewCount').textContent =
    signal === 'ok' ? t('Crew') + '  ' + count : text
  const battle = snapshot.world.battle
  $('#sail').textContent = t(battle ? 'Ready' : 'Set sail')
  $('#lobbyHint').textContent = t(
    battle
      ? 'Invite everyone, then press Ready. Win 3 rounds to become champion.'
      : 'Friends can join while you play',
  )
  if (battle && signal === 'ok')
    $('#crewCount').textContent =
      t('Battle Mode') +
      ' • ' +
      count +
      ' • ' +
      t('Ready') +
      ' ' +
      snapshot.crew.filter((p) => p.ready).length
  $('#sail').disabled = signal !== 'ok' || !!(battle && current().ready)
  if (match && signal !== 'ok') {
    $('#battleNetwork').textContent = text
  } else $('#battleNetwork').textContent = ''
  $('#copyInvite').disabled = $('#pauseInvite').disabled = signal === 'expired'
}
function startBattle() {
  voice.play()
  mode = 'battle'
  online.close()
  for (const el of ['#menu', 'footer', 'nav', '#touchDeck']) $(el).hidden = true
  for (const obj of scene.children) if (!backdrop.has(obj)) obj.visible = false
  resize()
  renderer.shadowMap.autoUpdate = preferences.quality === 'high'
  renderer.shadowMap.needsUpdate = true
  match = arena({
    speaking: voice.speaking,
    scene,
    renderer,
    ocean,
    preferences,
    mobile,
    connection,
    get: () => snapshot,
    lock: lockMouse,
    tone,
  })
}
function takeSnapshot(data) {
  snapshot = data
  received = performance.now()
  roomText()
  if (data.world.battle) {
    if (!match && data.world.battle.start) startBattle()
    return
  }
  applyWorld(data)
}
function statusChanged(status) {
  if (status === 'expired') voice.close()
  if (status === 'reconnecting') voice.suspend()
  if (status === 'ok' && signal === 'reconnecting') voice.reconnect()
  signal = status
  roomText()
  if (status === 'expired') {
    if (mode === 'play') pause()
    $('#start').disabled = true
  }
}
async function enterRoom(op, slot = null, battle = false) {
  const code = $('#roomCode').value.toUpperCase().replace(/\s/g, '')
  const message = $('#roomError')
  if (op === 'join' && !/^[A-Z2-9]{6}$/.test(code)) {
    message.textContent = t('Enter the six-character code')
    return
  }
  message.textContent = t('Connecting…')
  for (const b of online.querySelectorAll('button')) b.disabled = true
  try {
    const locker = slots.map(readRoom).find((r) => r?.code === code)?.locker
    const data = await send({ op, code, persistent: !battle, locker, battle })
    if (data.error === 'setup' || data.error === 'offline') {
      message.textContent = t(
        data.error === 'setup'
          ? 'Multiplayer database is not configured'
          : 'Room service unavailable',
      )
      return
    }
    if (data.error) {
      message.textContent = t(
        data.error === 'started'
          ? 'Battle already started'
          : data.error === 'full'
            ? 'Room full • Four sailors aboard'
            : data.error === 'missing'
              ? 'Room not found • Check the code'
              : 'Connection failed • Try again',
      )
      return
    }
    signal = 'ok'
    roomSlot = data.world.battle
      ? null
      : rememberRoom(data.world, slot, data.locker)
    if (!roomSlot) message.textContent = t('Save this code to rejoin later')
    takeSnapshot(data)
    voice.lobby()
    connection = connect(data, pose, takeSnapshot, statusChanged, voice)
    if (roomSlot || data.world.battle) message.textContent = ''
    $('#copyCode').textContent = data.world.code
    $('#roomForm').hidden = true
    $('#lobby').hidden = false
    $('#backRoom').textContent = t('Leave room')
    $('#copyHint').textContent = t('Click to copy')
    online.scrollTop = 0
  } catch {
    message.textContent = t(
      window.navigator.onLine === false
        ? 'Multiplayer needs an internet connection'
        : 'Connection failed • Try again',
    )
  } finally {
    for (const b of online.querySelectorAll('button')) b.disabled = false
    if (connection) $('#sail').focus({ preventScroll: true })
    else if (message.textContent) message.scrollIntoView?.({ block: 'nearest' })
  }
}
function openMultiplayer() {
  renderSlots(true)
  $('#roomForm').hidden = false
  $('#lobby').hidden = true
  $('#roomCode').value = ''
  $('#roomError').textContent = ''
  $('#backRoom').textContent = t('Back')
  online.showModal()
  online.scrollTop = 0
}
$('#multiplayer').onclick = openMultiplayer
$('#joinForm').onsubmit = (e) => {
  e.preventDefault()
  if (!$('#joinRoom').disabled) enterRoom('join')
}
$('#roomCode').oninput = (e) => {
  e.target.value = e.target.value.toUpperCase().replace(/\s/g, '').slice(0, 6)
}
$('#createBattle').onclick = () => enterRoom('create', null, true)
$('#sail').onclick = () => {
  if (snapshot.world.battle) {
    audio ??= new AudioContext()
    audio.resume()
    $('#sail').disabled = true
    connection.action({ type: 'ready' }, () => roomText())
    return
  }
  voice.play()
  live = true
  $('#crewBadge').hidden = false
  online.close()
  $('#start').click()
}
$('#backRoom').onclick = () => {
  connection?.leave()
  connection = null
  snapshot = null
  $('#start').disabled = false
  online.close()
}
online.oncancel = (e) => {
  e.preventDefault()
  $('#backRoom').click()
}
$('#leaveRoom').onclick = async () => {
  if (live) {
    $('#leaveRoom').disabled = true
    $('#leaveRoom').textContent = t('Saving…')
    if (!(await connection.flush())) {
      $('#leaveRoom').disabled = false
      $('#leaveRoom').textContent = t('Try leaving again')
      return
    }
    autosave()
    await connection.leave()
  } else if (!autosave() && !window.confirm(t('Unable to save. Leave anyway?')))
    return
  location.reload()
}
window.addEventListener('pagehide', () => {
  autosave()
  connection?.leave()
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    voice.mute()
    if (mobile) pause()
    autosave()
  }
})
$('#copyCode').onclick = $('#roomInfo').onclick = async () => {
  try {
    await navigator.clipboard.writeText(snapshot.world.code)
    $('#copyHint').textContent = $('#roomInfo').textContent = t('Copied!')
  } catch {
    const selection = window.getSelection()
    selection.selectAllChildren(online.open ? $('#copyCode') : $('#roomInfo'))
  }
}

const manualInvite = $('#manualInvite')
const inviteURL = $('#inviteURL')
$('#closeInvite').onclick = () => manualInvite.close()
inviteURL.onclick = () => inviteURL.select()
for (const button of document.querySelectorAll('.invite')) {
  let resetLabel
  const label = button.querySelector('span')
  button.onclick = async () => {
    if (!connection || !snapshot || signal === 'expired') return
    const room = connection
    const link = inviteLink(window.location.href, snapshot.world.code)
    try {
      await window.navigator.clipboard.writeText(link)
      if (connection !== room) return
      clearTimeout(resetLabel)
      label.textContent = t('Link copied!')
      resetLabel = setTimeout(() => {
        label.textContent = t('Copy Invite Link')
      }, 2200)
    } catch {
      if (connection !== room || button.closest('[hidden]')) return
      inviteURL.value = link
      manualInvite.showModal()
      inviteURL.focus()
      inviteURL.select()
    }
  }
}

function jumpOrClimb() {
  if (mode !== 'play') return
  if (swimming) return climb()
  if (!ride && !jump && stats[3] >= 12) {
    vy = 6
    stats[3] -= 12
  }
}
function cancelCharge() {
  if (state === 'charging') {
    state = 'idle'
    charge = 0
  }
}
function pressPrimary() {
  if (swimming && (selected < 5 || selected > 7)) return climb()
  if (state === 'water' || state === 'flying') {
    reeling = true
    return
  }
  if (castFish && !castFish.biting) return
  useTool(0)
}
const touch = mobile
  ? touchInput({
      canvas,
      playing: () => mode === 'play',
      look(dx, dy) {
        const speed = 2.9 / Math.max(320, Math.min(innerHeight, innerWidth))
        const view = turnCamera(preferences, yaw, pitch, dx, dy * 0.8, speed)
        yaw = view.yaw
        pitch = view.pitch
      },
      primary: pressPrimary,
      release() {
        if (state === 'charging') cast()
      },
      cancel: cancelCharge,
    })
  : { motion: { x: 0, z: 0, sprint: false }, reset() {} }

function touchLabel(selector, key) {
  const el = $(selector)
  if (!key) {
    if (!el.hidden) el.hidden = true
    return
  }
  if (el.hidden) el.hidden = false
  const text = t(key)
  if (el.textContent !== text) el.textContent = text
}
function refreshTouch() {
  $('#dash').disabled = !dash.ready || stats[3] < 20 || swimming || !!ride
  touchLabel(
    '#primary',
    placing?.remove
      ? 'Remove'
      : selected === -3
        ? 'Shoot'
        : selected === -2
          ? 'Swing'
          : actionLabel({
              state,
              selected,
              placing,
              fishing,
              castFish,
              swimming,
              reeling,
            }),
  )
  touchLabel(
    '#mobileJump',
    swimming ? (selected >= 5 && selected <= 7 ? 'Climb' : null) : 'Jump',
  )
  touchLabel(
    '#alternate',
    placing || fishing ? 'Cancel' : selected === 8 ? 'Upgrade' : null,
  )
  const s =
    !swimming &&
    !placing &&
    !castFish &&
    state === 'idle' &&
    selected !== 8 &&
    nearby()
  touchLabel(
    '#stationAction',
    s
      ? s.id === 'net'
        ? s.haul.length
          ? 'Collect'
          : null
        : s.id === 'door'
          ? s.open
            ? 'Close'
            : 'Open'
          : s.id === 'chest'
            ? 'Open'
            : s.id === 'zip'
              ? zipPartner(stations, s)
                ? 'Ride'
                : null
              : s.stock
                ? 'Collect'
                : s.id === 'fire' && !s.remaining
                  ? 'Cook'
                  : null
      : null,
  )
  const rod = $('#mobileRod')
  if (rod.hidden === !!bag[11]) rod.hidden = !bag[11]
  rod.classList.toggle('chosen', fishing)
  $('#primary').classList.toggle('charging', state === 'charging')
  $('#primary').classList.toggle('catchNow', !!castFish?.frame?.hit)
}
if (mobile) {
  $('#mobilePause').onclick = () => pause()
  $('#mobileView').onclick = toggleView
  // Secondary fingers may have no compatibility click while the stick is held.
  $('#mobileJump').onpointerdown = (e) => {
    e.preventDefault()
    jumpOrClimb()
  }
  $('#mobileJump').onclick = (e) => {
    if (e.detail === 0) jumpOrClimb()
  }
  $('#mobileCraft').onclick = () =>
    swimming ? say(t('Climb onto the raft first')) : openCraft()
  $('#mobileRod').onclick = () =>
    swimming ? say(t('Climb onto the raft first')) : equipRod()
  $('#alternate').onclick = () => useTool(2)
  $('#stationAction').onclick = () => useStation()
  $('#belt').onclick = (e) => {
    if (mode !== 'play') return
    const slot = e.target.closest('#belt > div')
    if (slot) select([...$('#belt').children].indexOf(slot))
  }
  $('#fishMeter').onpointerdown = (e) => {
    e.preventDefault()
    if (mode === 'play' && castFish?.biting) fishClick()
  }
}

// Consume an invitation only once. Leaving the room reloads the main menu.
const invitation = readInvite(window.location.href)
if (invitation) {
  window.history.replaceState(window.history.state, '', invitation.cleanURL)
  openMultiplayer()
  if (invitation.code) {
    $('#roomCode').value = invitation.code
    enterRoom('join')
  } else {
    $('#roomError').textContent = t('Invalid invite link • Ask for a new link')
    $('#roomError').scrollIntoView?.({ block: 'nearest' })
  }
}
