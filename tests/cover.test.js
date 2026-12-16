import test from 'node:test'
import assert from 'node:assert/strict'
import { Color, Euler, Group, Matrix4, Raycaster, Vector3 } from 'three'
import { buildStructure, createCoverRig, describePlacement } from 'konstruktjs'

const axis = [{ x: 2, z: -1 }, { x: 8.4, z: 3.8 }]
const field = (x, z) => .18 * x - .079 * z + .04 * Math.cos(2.4 * z)
const vec = ({ x, y, z }) => new Vector3(x, y, z)
const site = new Matrix4().makeRotationFromEuler(new Euler(.24, .3, -.7)).setPosition(3, -9, 21)
const build = (options = {}, points = axis) => {
  const model = buildStructure('pool', points, { cover: 'slatted', ...options }, field)
  model.group.applyMatrix4(site)
  return model
}

function compare(rig, reference) {
  const { cover } = reference.plan
  assert.equal(cover.progress, rig.progress)
  assert.equal(cover.radius, rig.radius)
  assert.ok(vec(cover.tip).distanceTo(rig.tip) < 1e-10)
  const live = rig.group.getObjectByName('cover')
  const baked = reference.group.getObjectByName('cover')
  assert.ok(live.isInstancedMesh)
  assert.equal(live.count, cover.count)
  assert.equal(live.count * live.geometry.index.count, baked.geometry.index.count)
  live.updateWorldMatrix(true, false)
  baked.updateWorldMatrix(true, false)
  const a = live.geometry.attributes, b = baked.geometry.attributes
  const tint = new Color(), p = new Vector3(), q = new Vector3(), m = new Matrix4()
  for (let i = 0; i < live.count; i++) {
    live.getMatrixAt(i, m)
    m.premultiply(live.matrixWorld)
    live.getColorAt(i, tint)
    for (let j = 0; j < a.position.count; j++) {
      const k = i * a.position.count + j
      p.fromBufferAttribute(a.position, j).applyMatrix4(m)
      q.fromBufferAttribute(b.position, k).applyMatrix4(baked.matrixWorld)
      assert.ok(p.distanceTo(q) < 3e-6)
      p.fromBufferAttribute(a.normal, j).transformDirection(m)
      q.fromBufferAttribute(b.normal, k).transformDirection(baked.matrixWorld)
      assert.ok(p.distanceTo(q) < 1e-6)
      assert.ok(Math.abs(a.uv.getX(j) - b.uv.getX(k)) < 1e-6)
      assert.ok(Math.abs(a.uv.getY(j) - b.uv.getY(k)) < 1e-6)
      assert.equal(tint.r, b.color.getX(k))
      assert.equal(tint.g, b.color.getY(k))
      assert.equal(tint.b, b.color.getZ(k))
    }
  }
}

test('A moving roll matches freshly baked positions, normals, UVs and colors at every pose', () => {
  const remote = axis.map(({ x, z }) => ({ x: x + 90000, z: z - 80000 }))
  for (const [detail, points] of [['low', axis], ['full', [...axis].reverse()], ['full', remote]]) {
    const source = build({ detail, progress: .37 }, points)
    const rig = createCoverRig(source)
    const { cover } = describePlacement(source.plan, site)
    assert.ok(vec(cover.tip).distanceTo(vec(rig.tip).applyMatrix4(site)) < 1e-8)
    assert.ok(vec(cover.drum).distanceTo(vec(source.plan.cover.drum).applyMatrix4(site)) < 1e-8)
    assert.ok(vec(cover.direction).distanceTo(vec(source.plan.cover.direction).transformDirection(site)) < 1e-8)
    compare(rig, source)
    for (const progress of [1, .7, 0, .05]) {
      const baked = build({ detail, progress }, points)
      rig.setProgress(progress)
      compare(rig, baked)
      baked.dispose()
    }
    rig.dispose()
    source.dispose()
  }
})

test('Mounts bear on the coping and the roll clears the rim across the pool size range', () => {
  const down = new Vector3(0, -1, 0), m = new Matrix4()
  for (const [length, width, detail] of [[4, 2, 'low'], [25, 10, 'full']]) {
    const points = [-1, 1].map(s => ({ x: s * length / 2, z: 0 }))
    const model = buildStructure('pool', points, { cover: 'slatted', width, detail, copingWidth: .25 })
    const { cover, parts, pool } = model.plan
    assert.ok(model.stats.batches <= 5 && cover.count <= 400)
    assert.equal(parts.filter(p => p.material === 'cover').length, cover.count)
    const feet = parts.filter(p => p.role === 'cover-foot')
    assert.equal(feet.length, 2)
    const stone = model.group.getObjectByName('stone')
    for (const foot of feet) {
      const { min, max } = foot.bounds
      assert.ok(min.y < pool.rimY && max.y > pool.rimY)
      for (const x of [min.x, max.x]) {
        const probe = new Vector3(x, max.y, (min.z + max.z) / 2)
        const [hit] = new Raycaster(probe, down).intersectObject(stone)
        assert.ok(hit && Math.abs(hit.point.y - pool.rimY) < 1e-6)
      }
    }
    const rig = createCoverRig(model)
    const mesh = rig.group.getObjectByName('cover')
    const start = vec(rig.tip)
    let last = Infinity
    for (let step = 0; step <= 40; step++) {
      rig.setProgress(step / 40)
      assert.ok(rig.radius < last && rig.radius > cover.coreRadius)
      last = rig.radius
      let prev
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, m)
        const center = new Vector3().setFromMatrixPosition(m)
        if (center.x > length / 2 - cover.pitch / 2) assert.ok(center.y > pool.rimY + cover.pitch / 2)
        if (prev) {
          const d = center.distanceTo(prev)
          assert.ok(d > .97 * cover.pitch && d < cover.pitch + 2e-6)
        }
        prev = center
      }
    }
    assert.ok(start.x > length / 2 - .25 && rig.tip.x < -length / 2 + .02)
    assert.ok(vec(rig.tip).sub(start).normalize().distanceTo(cover.direction) < 1e-8)
    assert.ok(cover.width < width && cover.width > width - .05)
    rig.dispose()
    model.dispose()
  }
})

test('Scrubbing only updates instance transforms and disposal leaves the source usable', () => {
  const model = build({ progress: .4 })
  const snapshot = structuredClone(model.plan.cover)
  const rig = createCoverRig(model)
  const scene = new Group().add(rig.group)
  const slats = rig.group.getObjectByName('cover')
  const geometry = slats.geometry, matrices = slats.instanceMatrix
  const saved = matrices.array.slice(), version = matrices.version
  let owned = 0, borrowed = 0
  for (const mesh of model.group.children) {
    mesh.geometry.addEventListener('dispose', () => borrowed++)
    mesh.material.addEventListener('dispose', () => borrowed++)
    assert.equal(rig.group.getObjectByName(mesh.name).material, mesh.material)
  }
  slats.addEventListener('dispose', () => owned++)
  geometry.addEventListener('dispose', () => owned++)
  rig.setProgress(.4)
  assert.equal(matrices.version, version)
  for (let i = 0; i <= 100; i++) rig.setProgress(i / 100)
  rig.setProgress(.4)
  assert.equal(geometry, slats.geometry)
  assert.equal(matrices, slats.instanceMatrix)
  assert.deepEqual(matrices.array, saved)
  assert.deepEqual(model.plan.cover, snapshot)
  for (const value of [-.01, 1.01, Infinity, NaN, '0', null]) {
    assert.throws(() => rig.setProgress(value), /progress/)
    assert.throws(() => build({ progress: value }))
  }
  assert.equal(rig.progress, .4)
  rig.dispose()
  rig.dispose()
  assert.equal(scene.children.length, 0)
  assert.equal(owned, 2)
  assert.equal(borrowed, 0)
  assert.throws(() => rig.setProgress(.5), /disposed/)
  model.group.getObjectByName('cover').material.vertexColors = false
  const plain = createCoverRig(model)
  assert.equal(plain.group.getObjectByName('cover').instanceColor, null)
  plain.dispose()
  model.dispose()
  const empty = buildStructure('pool', axis)
  assert.equal(empty.plan.cover, undefined)
  assert.throws(() => createCoverRig(empty), /slatted/)
  assert.throws(() => build({ cover: 'unknown' }), /cover/)
  empty.dispose()
})
