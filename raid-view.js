import { zombieActor, zombieBoat } from './models'
import {
  period,
  duration,
  skiffPosition,
  seat,
  zombieHP,
  raidPrize,
  isBossRaid,
} from './raids.js'
import { t } from './language.js'

function countdown(seconds) {
  const n = Math.ceil(Math.max(0, seconds - 1e-7))
  return Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0')
}
function label(el, value) {
  if (el.textContent !== value) el.textContent = value
}

export function raidView(scene, mobile, tone) {
  const panel = document.querySelector('#raid')
  const title = document.querySelector('#raidTitle')
  const clock = document.querySelector('#raidClock')
  const number = document.querySelector('#raidNumber')
  const meter = document.querySelector('#bossMeter')
  const fill = meter.querySelector('i')
  const health = meter.querySelector('strong')
  const pointer = document.querySelector('#bearing')
  const defend = document.querySelector('#defend')
  const actors = []
  let skiff,
    phase = '',
    lastTime = 0
  function hide() {
    if (skiff) skiff.boat.visible = false
    for (const a of actors) if (a) a.root.visible = false
  }
  return function draw(r, eye, player, yaw, time, bob, modeReady, rewarded) {
    const fighting = r.foes.length > 0
    const boss = r.foes[0]?.boss ? r.foes[0] : null
    const incoming = !r.result && !fighting
    const bossRaid = incoming ? isBossRaid(r.number + 1) : !!r.bossRaid
    const status =
      r.result ||
      (boss ? 'boss' : fighting ? 'attack' : r.dock ? 'warning' : 'calm')
    label(number, r.result ? '' : '#' + (r.number + Number(incoming)))
    if (panel.classList.contains('bossRaid') !== bossRaid)
      panel.classList.toggle('bossRaid', bossRaid)
    if (meter.hidden === !!boss) meter.hidden = !boss
    if (boss) {
      const hp = boss.hp + ' / ' + boss.maxHp
      if (health.textContent !== hp) {
        label(health, hp)
        fill.style.transform = 'scaleX(' + boss.hp / boss.maxHp + ')'
      }
    }
    if (phase !== status) {
      phase = status
      panel.dataset.phase = status
      document
        .querySelector('#hud')
        .classList.toggle('raiding', status !== 'calm')
      if (status === 'warning') tone(235)
      if (fighting) tone(boss ? 85 : 144)
      if (status === 'won') tone(900)
      if (!r.dock) hide()
    }
    if (defend.hidden !== (!mobile || !fighting))
      defend.hidden = !mobile || !fighting
    if (!defend.hidden && defend.disabled === modeReady)
      defend.disabled = !modeReady
    label(
      clock,
      r.result ? '' : countdown((fighting ? duration : period) - r.clock),
    )
    label(
      title,
      r.result === 'won'
        ? rewarded
          ? t('Victory • +{0} of each resource', raidPrize(bossRaid))
          : t('Raft defended')
        : r.result === 'escaped'
          ? t('Zombies withdrew')
          : boss
            ? t('Zombie boss')
            : fighting
              ? t('Zombies • {0}', r.foes.length)
              : r.dock
                ? t(bossRaid ? 'Boss approaching' : 'Zombies approaching')
                : t(bossRaid ? 'Next boss raid' : 'Next raid'),
    )
    if (pointer.hidden !== (!r.dock || !!r.result))
      pointer.hidden = !r.dock || !!r.result
    if (!r.dock) return

    skiff ??= zombieBoat(scene)
    const { dx, dz } = r.dock
    const ship = skiffPosition(r)
    const step = 1 - Math.exp(-Math.max(0, time - lastTime) * 15)
    lastTime = time
    const boat = skiff.boat
    const first = !boat.visible
    boat.visible = true
    boat.rotation.y = Math.atan2(dx, dz)
    boat.position.x += (ship.x - boat.position.x) * (first ? 1 : step)
    boat.position.z += (ship.z - boat.position.z) * (first ? 1 : step)
    skiff.animate(time)
    let nearest = ship,
      best = Infinity
    // The warning brings the boat and lookout into view before boarding.
    const list =
      status === 'warning'
        ? [
            {
              id: 0,
              boss: bossRaid,
              ...seat(r.dock, 0),
              hp: 0,
              yaw: boat.rotation.y,
            },
          ]
        : r.foes
    for (const a of actors) if (a) a.present = false
    for (const f of list) {
      const a = (actors[f.boss ? 5 : f.id] ??= zombieActor(scene, f.id, f.boss))
      a.present = true
      const onBoat = !f.aboard && !f.leap
      const x = f.x + (onBoat ? boat.position.x - r.dock.x : 0)
      const z = f.z + (onBoat ? boat.position.z - r.dock.z : 0)
      const y = 0.55 + f.h + (onBoat ? boat.position.y : bob)
      const pos = a.root.position
      if (!a.root.visible || onBoat) pos.set(x, y, z)
      else {
        pos.x += (x - pos.x) * step
        pos.y += (y - pos.y) * step
        pos.z += (z - pos.z) * step
      }
      a.root.visible = true
      const turn = f.yaw - a.root.rotation.y
      a.root.rotation.y +=
        Math.atan2(Math.sin(turn), Math.cos(turn)) * (onBoat ? 1 : step)
      a.animate(
        time,
        eye,
        f.hp / (f.maxHp ?? zombieHP),
        f.wind > r.clock,
        f.flash > r.clock,
        !!f.leap,
      )
      const d = Math.hypot(x - player.x, z - player.z)
      if (d < best) {
        nearest = pos
        best = d
      }
    }
    for (const a of actors) if (a && !a.present) a.root.visible = false
    const angle = yaw - Math.atan2(player.x - nearest.x, player.z - nearest.z)
    pointer.style.transform = 'rotate(' + angle + 'rad)'
  }
}
