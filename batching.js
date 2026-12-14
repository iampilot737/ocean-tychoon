import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Collapse a rigid branch into a mesh per texture. Preserve local coordinates
// so the parent can still bob, rotate or move independently of the scene.
export function batchStatic(
  root,
  moving = [],
  { flat = true, shadow = true, palette = [] } = {},
) {
  const batches = new Map()
  function collect(node, transform) {
    if (moving.includes(node) || !node.visible) return
    node.updateMatrix()
    const local = transform.clone().multiply(node.matrix)
    if (node.isMesh) {
      const m = node.material
      // Keep editable avatar colours as materials. Changing an outfit then
      // only updates a colour uniform, with no geometry rebuild.
      const editable = palette.includes(m)
      const key = editable ? m : m.map || m.side
      if (!batches.has(key))
        batches.set(key, {
          parts: [],
          mat: editable
            ? m
            : new T.MeshStandardMaterial({
                map: m.map,
                side: m.side,
                flatShading: flat,
                vertexColors: true,
              }),
        })
      const g = node.geometry.clone().applyMatrix4(local)
      const count = g.attributes.position.count
      if (!g.index) g.setIndex(Array.from({ length: count }, (_, i) => i))
      if (!editable) {
        const color = new Float32Array(count * 3)
        for (let i = 0; i < count; i++) m.color.toArray(color, i * 3)
        g.setAttribute('color', new T.BufferAttribute(color, 3))
      }
      batches.get(key).parts.push(g)
    }
    for (const child of node.children) collect(child, local)
  }
  const origin = new T.Matrix4()
  for (const child of root.children) collect(child, origin)
  for (const child of [...root.children])
    if (!moving.includes(child)) root.remove(child)
  for (const { parts, mat } of batches.values()) {
    const mesh = new T.Mesh(mergeGeometries(parts), mat)
    mesh.castShadow = mesh.receiveShadow = shadow
    root.add(mesh)
  }
  return root
}

// Append foundations in small groups for frustum culling on large rafts.
// Only the newly added instances need uploading as the raft grows.
export function instancePool(parent, geometry, material, size, shadow = true) {
  let batch
  const transform = new T.Matrix4()
  return (x, y, z, w = 1, h = 1, d = 1) => {
    if (!batch || batch.count === size) {
      batch = new T.InstancedMesh(geometry, material, size)
      batch.castShadow = shadow
      batch.receiveShadow = true
      batch.count = 0
      parent.add(batch)
    }
    transform.makeScale(w, h, d).setPosition(x, y, z)
    batch.setMatrixAt(batch.count++, transform)
    batch.instanceMatrix.needsUpdate = true
    batch.boundingSphere = null
  }
}
