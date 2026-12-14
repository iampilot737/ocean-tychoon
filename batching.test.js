import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { batchStatic, instancePool } from './batching.js'

test('batching preserves transforms and colours without freezing moving parts or editable outfits', () => {
  const root = new T.Group(),
    pose = new T.Group(),
    branch = new T.Group()
  root.position.x = 10
  root.add(pose, branch)
  branch.position.z = 2
  const geom = new T.BoxGeometry()
  const shirt = new T.MeshStandardMaterial({ color: 0x112244 })
  for (const mat of [
    shirt,
    shirt,
    new T.MeshStandardMaterial({ color: 0xff0000 }),
    new T.MeshStandardMaterial({ color: 0x00ff00 }),
  ]) {
    const part = new T.Mesh(geom, mat)
    part.position.x = branch.children.length
    branch.add(part)
  }
  const bounds = new T.Box3().setFromObject(root)
  batchStatic(root, [pose], { palette: [shirt] })
  assert.equal(root.children.length, 3)
  assert.ok(bounds.equals(new T.Box3().setFromObject(root)))
  assert.equal(pose.parent, root)
  shirt.color.set(0x9900bb)
  assert.equal(
    root.children.find((m) => m.material === shirt).material.color.getHex(),
    0x9900bb,
  )
  const colors = root.children.find((m) => m.material?.vertexColors).geometry
    .attributes.color
  assert.equal(colors.getX(0), 1)
  assert.equal(colors.getY(colors.count - 1), 1)
})
test('added foundations expand the visible bounds and each chunk holds only its own instances', () => {
  const parent = new T.Group()
  const add = instancePool(
    parent,
    new T.BoxGeometry(),
    new T.MeshStandardMaterial(),
    2,
  )
  add(0, 0, 0)
  const [first] = parent.children
  first.computeBoundingSphere()
  add(9, 0, 0)
  assert.equal(first.boundingSphere, null)
  first.computeBoundingSphere()
  assert.ok(first.boundingSphere.containsPoint(new T.Vector3(9, 0, 0)))
  add(13, 0, 0)
  assert.deepEqual(
    parent.children.map((c) => c.count),
    [2, 1],
  )
})
