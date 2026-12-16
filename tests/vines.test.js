import test from 'node:test'
import assert from 'node:assert/strict'
import { Matrix4, Vector3 } from 'three'
import { describePlacement } from '../src/placement.js'
import { build } from '../src/homestead/vines.js'

const line = [{ x: -3.2, z: 0 }, { x: 3.2, z: 0 }]
const arc = Array.from({ length: 81 }, (_, i) => ({
  x: i / 10 - 4, z: 1.05 * Math.sin(i / 80 * Math.PI) + .008 * (i % 3)
}))
const ground = (x, z) => .08 * x + .15 * z
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-5, a + ' differs from ' + b)
const length = v => Math.hypot(v.x, v.y, v.z)

function inspect({ plan, group }) {
  const members = new Map(plan.parts.map(p => [p.id, p]))
  assert.equal(members.size, plan.parts.length)
  assert.ok(group.children.length > 0 && group.children.length <= 3)
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), n = new Vector3()
  let triangles = 0
  for (const { material, geometry } of group.children) {
    const { position, normal, uv, color } = geometry.attributes
    for (const attr of [position, normal, uv, color]) {
      assert.equal(attr.count, position.count)
      assert.ok(attr.array.every(Number.isFinite))
    }
    const ids = geometry.index.array
    for (let j = 0; j < ids.length; j += 3) {
      const i = ids[j], k = ids[j + 1], l = ids[j + 2]
      a.fromBufferAttribute(position, i)
      b.fromBufferAttribute(position, k).sub(a)
      c.fromBufferAttribute(position, l).sub(a)
      b.cross(c)
      for (let t = j; t < j + 3; t++) {
        n.fromBufferAttribute(normal, ids[t])
        if (b.dot(n) <= 1e-10 || Math.abs(n.lengthSq() - 1) > 1e-5) assert.fail('Invalid face')
      }
      const area = (uv.getX(k) - uv.getX(i)) * (uv.getY(l) - uv.getY(i))
        - (uv.getY(k) - uv.getY(i)) * (uv.getX(l) - uv.getX(i))
      assert.ok(Math.abs(area) > 1e-11)
    }
    triangles += ids.length / 3
    geometry.dispose()
    material.dispose()
  }
  for (const g of plan.guides) {
    const wire = members.get(g.id)
    near(wire.diameter, 2 * g.radius)
    assert.deepEqual(wire.from, g.points[0])
    assert.deepEqual(wire.to, g.points.at(-1))
  }
  for (const f of plan.fasteners) {
    const guide = plan.guides.find(g => g.id === f.guideId)
    assert.deepEqual(f.position, guide.points[f.sampleIndex])
    near(length(f.direction), 1)
    assert.ok(members.has(f.hostId) && members.has(f.stemId))
    const eye = members.get(f.partId)
    assert.equal(eye.role, 'wire-eye')
    for (const axis of ['x', 'y', 'z']) {
      assert.ok(f.position[axis] >= eye.bounds.min[axis] && f.position[axis] <= eye.bounds.max[axis])
    }
  }
  return { plan, triangles }
}

test('wall plates anchor on the specified façade and hold the guides on the selected side', () => {
  for (const side of ['left', 'right']) {
    const { plan } = inspect(build('wireTrellis', line, { mount: 'wall', side, standOff: .19, rows: 4 }, ground))
    assert.equal(plan.guides.length, 4)
    assert.equal(plan.footings.length, 0)
    assert.equal(plan.wallAnchors.length, 2 * plan.fasteners.length)
    const sign = side === 'left' ? -1 : 1
    for (const q of plan.wallAnchors) {
      near(q.position.z, 0)
      near(q.direction.z, sign)
      assert.ok(plan.parts.some(p => p.id === q.plate && p.role === 'wall-plate'))
    }
    for (const f of plan.fasteners) {
      near(f.position.z, sign * .19)
      near(f.mountPoint.z, 0)
    }
  }
})

test('the arbor reserves a separate, clear portal inside the actual timber and hardware', () => {
  const width = 3.25, height = 2.8
  const { plan } = inspect(build('vineArbor', line, { width, height, rows: 7 }, ground))
  assert.equal(plan.guides.filter(g => g.location === 'canopy').length, 7)
  assert.equal(plan.footings.length, plan.passages.length * 2)
  for (const p of plan.passages) {
    const [a, b, c, d] = p.points
    near(b.z - a.z, width)
    near(c.y - b.y, height)
    near(d.y - a.y, height)
    near(p.direction.x, 1)
    for (const part of plan.parts) {
      const { min, max } = part.bounds
      if (min.x > a.x || max.x < a.x) continue
      assert.ok(min.z >= b.z || max.z <= a.z || min.y >= c.y || max.y <= a.y,
        part.id + ' obstructs ' + p.id)
    }
  }
  for (const f of plan.footings) near(f.position.y, ground(f.position.x, f.position.z))
})

test('full and low versions share growth curves, fasteners and passage IDs on a slope', () => {
  for (const kind of ['wireTrellis', 'vineArbor']) {
    const full = inspect(build(kind, arc, {}, ground))
    const low = inspect(build(kind, arc, { detail: 'low' }, ground))
    assert.ok(low.triangles < full.triangles * .5)
    for (const key of ['guides', 'passages', 'fasteners', 'footings', 'anchors']) {
      assert.deepEqual(low.plan[key], full.plan[key])
    }
    const world = describePlacement(low.plan, new Matrix4().makeRotationY(.8).setPosition(14, 2, -7))
    for (const f of world.fasteners) {
      assert.deepEqual(f.position, world.guides.find(g => g.id === f.guideId).points[f.sampleIndex])
    }
  }
})

test('closed wires share the first eye and reverse turns fail before meshing', () => {
  const ring = Array.from({ length: 41 }, (_, i) => ({
    x: 3 * Math.cos(i * Math.PI / 20), z: 3 * Math.sin(i * Math.PI / 20)
  }))
  const { plan } = inspect(build('wireTrellis', ring, { rows: 3, sag: 0 }))
  assert.ok(plan.closed)
  for (const guide of plan.guides) assert.deepEqual(guide.points[0], guide.points.at(-1))
  assert.equal(plan.fasteners.length, plan.footings.length * 3)
  assert.throws(() => build('wireTrellis', [...line, { x: -3.2, z: .1 }]), RangeError)
  assert.throws(() => build('vineArbor', line, {}, () => Infinity), /heightAt/)
})
