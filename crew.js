import * as T from 'three'
import { player } from './avatar'
import { species } from './pets.js'
import { makeHook, arrowView, petPod } from './models'
import { t } from './language'
const up = new T.Vector3(0, 1, 0)
export function remotePlayers(scene, hud, speaking) {
  const sailors = new Map()
  function create(p) {
    const actor = player(scene)
    const tag = document.createElement('div')
    tag.className = 'sailorTag'
    tag.dir = 'auto'
    hud.append(tag)
    const cable = new T.Mesh(
      new T.CylinderGeometry(0.016, 0.016, 1, 6),
      new T.MeshBasicMaterial({ color: 0x71472b }),
    )
    const hook = makeHook(scene)
    hook.visible = cable.visible = false
    scene.add(cable)
    return {
      arrow: arrowView(scene),
      pod: new T.Group(),
      actor,
      tag,
      cable,
      hook,
      pos: new T.Vector3(p.x, p.y, p.z),
      yaw: p.yaw,
    }
  }
  function remove({ actor, cable, hook, tag, pod, arrow }) {
    tag.remove()
    for (const root of [actor.root, cable, hook, pod, arrow.root]) {
      root.removeFromParent()
      root.traverse((m) => {
        m.geometry?.dispose()
        m.material?.dispose()
      })
    }
  }
  return {
    sync(crew, id) {
      for (const [key, s] of sailors)
        if (!crew.some((p) => p.id === key)) {
          remove(s)
          sailors.delete(key)
        }
      for (const p of crew) {
        if (p.id === id) continue
        if (!sailors.has(p.id)) sailors.set(p.id, create(p))
        const s = sailors.get(p.id)
        s.actor.dress(p.look)
        s.actor.armour.visible = !!p.armour
        s.p = p
        if (p.petMask && !s.animatePets) {
          scene.add(s.pod)
          s.animatePets = petPod(s.pod)
        }
        s.pod.visible = !!p.petMask
        const icons = species
          .map(([icon], i) => (p.petMask & (1 << i) ? icon : ''))
          .join('')
        s.tag.textContent =
          (p.name || t('Sailor {0}', p.slot + 1)) +
          (icons ? ' ' + icons : '') +
          (p.away ? '  ⏸' : '')
      }
    },
    swimPets(grid, clock, path) {
      for (const { p, animatePets } of sailors.values())
        if (p.petMask) animatePets(p.petMask, grid, clock, path, p.slot)
    },
    draw(dt, time, eye) {
      eye.updateMatrixWorld()
      for (const { p, actor, tag, pos, hook, cable } of sailors.values()) {
        const target = new T.Vector3(p.x, p.y, p.z)
        const moving = target.distanceTo(pos) > 0.1
        const step = 1 - Math.exp(-dt * 10)
        pos.lerp(target, step)
        const s = sailors.get(p.id)
        s.arrow.play(p.arrow, dt)
        const delta = p.yaw - s.yaw
        s.yaw += step * Math.atan2(Math.sin(delta), Math.cos(delta))
        actor.root.visible = p.hp > 0 && eye.position.distanceTo(pos) > 0.54
        actor.animate({
          position: pos,
          yaw: s.yaw,
          pitch: p.pitch,
          dt,
          time,
          jump: pos.y - 2.22,
          walking: moving,
          swimming: p.swimming,
          tool: p.line && p.tool !== 'rod' ? '' : p.tool,
          charge: p.charge || 0,
          swing: p.swing || 0,
        })
        const anchor = pos.clone()
        anchor.y += 0.54
        anchor.project(eye)
        tag.hidden =
          !actor.root.visible ||
          Math.abs(anchor.z) > 1 ||
          Math.abs(anchor.x) > 1 ||
          Math.abs(anchor.y) > 1
        tag.classList.toggle('speaking', !tag.hidden && speaking(p.id))
        tag.style.left = (anchor.x + 1) * 50 + '%'
        tag.style.top = (1 - anchor.y) * 50 + '%'
        cable.visible = !!p.line && actor.root.visible
        hook.visible = cable.visible && p.tool !== 'rod'
        if (cable.visible) {
          const end = (
            p.tool === 'rod' ? actor.tip : actor.grip
          ).getWorldPosition(new T.Vector3())
          hook.position.fromArray(p.line)
          cable.position.lerpVectors(hook.position, end, 0.5)
          cable.scale.y = hook.position.distanceTo(end)
          cable.quaternion.setFromUnitVectors(
            up,
            end.sub(hook.position).normalize(),
          )
        }
      }
    },
  }
}
