import * as T from 'three'

export function biteDamage(armoured) {
  return armoured ? 10 : 20
}

// The nose points along local +Z. A flexible tail and dorsal fin stay visible at the surface.
export function createShark(scene) {
  const root = new T.Group()
  scene.add(root)
  const slate = 0x32546a,
    ivory = 0xd2e3e2
  function part(parent, geometry, color, x, y, z) {
    const m = new T.Mesh(
      geometry,
      new T.MeshStandardMaterial({ color, side: T.DoubleSide }),
    )
    m.position.set(x, y, z)
    m.castShadow = true
    parent.add(m)
    return m
  }
  function oval(p, c, x, y, z, w, h, d) {
    const m = part(p, new T.SphereGeometry(1, 24, 14), c, x, y, z)
    m.scale.set(w, h, d)
    return m
  }
  function fin(p, pts, x, y, z, colour = slate) {
    const geo = new T.BufferGeometry()
    const v = []
    for (const i of [0, 1, 3, 1, 2, 3, 2, 0, 3, 2, 1, 0]) v.push(...pts[i])
    geo.setAttribute('position', new T.Float32BufferAttribute(v, 3))
    geo.computeVertexNormals()
    return part(p, geo, colour, x, y, z)
  }
  oval(root, slate, 0, 0, 0, 0.56, 0.49, 1.76)
  oval(root, ivory, 0, -0.18, 0.06, 0.514, 0.35, 1.58)
  fin(
    root,
    [
      [-0.11, 0, 0.44],
      [0, 0.97, -0.38],
      [0.11, 0, 0.44],
      [0, 0, -0.34],
    ],
    0,
    0.32,
    0,
  )
  for (const s of [-1, 1]) {
    fin(
      root,
      [
        [0, 0, 0.6],
        [s * 1.23, -0.04, -0.6],
        [0, 0, -0.26],
        [0, 0.18, 0],
      ],
      0.29 * s,
      -0.08,
      0.02,
    )
    oval(root, 0x07101a, 0.337 * s, 0.119, 1.31, 0.066, 0.073, 0.081)
    oval(root, 0xffffff, 0.362 * s, 0.148, 1.355, 0.02, 0.02, 0.02)
    for (let i = 0; i < 3; i++)
      oval(
        root,
        0x182f40,
        (0.5 + i * 0.015) * s,
        0.002,
        0.76 - 0.12 * i,
        0.019,
        0.147,
        0.019,
      ).rotation.x = 0.25
  }
  const mouth = oval(root, 0x381626, 0, -0.125, 1.46, 0.297, 0.061, 0.264)
  for (let i = -3; i <= 3; i++)
    part(
      root,
      new T.ConeGeometry(0.04, 0.115, 5),
      ivory,
      i * 0.071,
      -0.1,
      1.714 - 0.009 * i * i,
    ).rotation.x = Math.PI
  const tail = new T.Group()
  root.add(tail)
  tail.position.z = -1.12
  oval(tail, slate, 0, 0, -0.44, 0.24, 0.23, 0.82)
  for (const s of [-1, 1])
    fin(
      tail,
      [
        [0, 0, 0.42],
        [0, s * 0.77, -0.53],
        [-0.075, 0, -0.12],
        [0.075, 0, -0.12],
      ],
      0,
      0,
      -1.04,
    )
  const ring = part(root, new T.RingGeometry(0.94, 1, 48), 0xc9faff, 0, 0, 0)
  ring.rotation.x = -Math.PI / 2
  ring.material.transparent = true
  const p = root.position
  let cooldown = 0,
    heading = 0,
    angle = 0,
    submerged = 0
  function reset() {
    angle = -0.52
    heading = angle + Math.PI / 2
    cooldown = 0
    submerged = 0
    p.set(Math.sin(angle) * 8, -0.165, Math.cos(angle) * 8)
    root.visible = true
  }
  root.visible = false
  function update(dt, time, player, swimming, grid) {
    cooldown = Math.max(0, cooldown - dt)
    submerged = swimming ? submerged + dt : 0
    let x = player.x,
      z = player.z,
      speed = 4.7
    if (!swimming) {
      angle += dt * 0.31
      let radius = 8
      while (grid.covers(Math.sin(angle) * radius, Math.cos(angle) * radius))
        radius += 2
      x = Math.sin(angle) * radius
      z = Math.cos(angle) * radius
      speed = 3.8
    } else if (cooldown > 2.2) {
      // Swim past the player between attacks.
      x = p.x + Math.sin(heading) * 4
      z = p.z + Math.cos(heading) * 4
      speed = 3.5
    }
    const turn = Math.atan2(x - p.x, z - p.z) - heading
    heading += T.MathUtils.clamp(
      Math.atan2(Math.sin(turn), Math.cos(turn)),
      -dt * 4,
      dt * 4,
    )
    const step = Math.min(speed * dt, Math.hypot(x - p.x, z - p.z))
    p.x += Math.sin(heading) * step
    p.z += Math.cos(heading) * step
    const distance = Math.hypot(player.x - p.x, player.z - p.z)
    const close = swimming && cooldown === 0 && distance < 3
    const dive = grid.covers(p.x, p.z) && !close
    const depth = dive ? -1.65 : close ? 0.19 : -0.165
    p.y = T.MathUtils.damp(p.y, depth + 0.045 * Math.sin(time * 4), 9, dt)
    root.rotation.y = heading
    tail.rotation.y = Math.sin(time * (swimming ? 10 : 5)) * 0.42
    mouth.scale.y = close ? 0.135 : 0.061
    ring.position.y = 0.06 - p.y
    ring.scale.set(0.68, 1.68, 1)
    ring.material.opacity = dive ? 0 : 0.3 + 0.12 * Math.sin(time * 6)
    if (close && distance < 1.85 && submerged >= 1.3) {
      cooldown = 3.5
      return true
    }
    return false
  }
  function follow(q, dt, time, grid) {
    const step = 1 - Math.exp(-dt * 9)
    p.x += (q.x - p.x) * step
    p.z += (q.z - p.z) * step
    const dive = grid.covers(p.x, p.z)
    p.y = T.MathUtils.damp(
      p.y,
      (dive ? -1.65 : q.close ? 0.19 : -0.165) + 0.045 * Math.sin(time * 4),
      9,
      dt,
    )
    const turn = q.heading - heading
    heading += step * Math.atan2(Math.sin(turn), Math.cos(turn))
    root.rotation.y = heading
    tail.rotation.y = Math.sin(time * 7) * 0.42
    mouth.scale.y = q.close ? 0.135 : 0.061
    ring.position.y = 0.06 - p.y
    ring.scale.set(0.68, 1.68, 1)
    ring.material.opacity = dive ? 0 : 0.34
  }
  return { reset, update, follow }
}
