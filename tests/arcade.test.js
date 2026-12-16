import test from 'node:test'
import assert from 'node:assert/strict'
import { Euler, Matrix4, Raycaster, Vector3 } from 'three'
import { buildStructure, describePlacement } from 'konstruktjs'

const axis = [{ x: -4.275, z: 0 }, { x: 4.275, z: 0 }]
const field = (x, z) => .114 * x + .087 * z
const vec = ({ x, y, z }) => new Vector3(x, y, z)
const close = (u, v, margin = 1e-6) => assert.ok(Math.abs(u - v) < margin, u + ' versus ' + v)
const up = new Vector3(0, 1, 0)
const down = new Vector3(0, -1, 0)

// Probe from inside the reveal to avoid intersections on the far side of
// an enclosed arcade. The arch is a faceted approximation of a circular cut.
function openings(model) {
  const mesh = model.group.getObjectByName('stone')
  const { plan } = model
  for (const a of plan.arches) {
    const n = vec(a.direction)
    close(vec(a.from).distanceTo(vec(a.to)), a.width)
    close(n.dot(vec(a.from).sub(vec(a.to))), 0)
    close(vec(a.position).distanceTo(vec(a.from).lerp(vec(a.to), .5)), 0)
    assert.ok(a.crownY > a.springY && a.springY > a.sillY)
    for (const t of [.04, .27, .5, .76, .96]) {
      const p = vec(a.from).lerp(vec(a.to), t)
      p.y = (a.springY + a.sillY) / 2
      for (const sign of [-1, 1]) {
        const out = new Raycaster(p, n.clone().multiplyScalar(sign), 0, a.depth / 2 + .14)
        assert.equal(out.intersectObject(mesh).length, 0)
      }
      const x = Math.abs(t - .5) * a.width + a.centerOffset
      const height = a.centerY + Math.sqrt(a.radius * a.radius - x * x)
      const [hit] = new Raycaster(p, up).intersectObject(mesh)
      assert.ok(hit && hit.face.normal.y < 0)
      close(hit.point.y, height, .019)
      const [floor] = new Raycaster(p, down).intersectObject(mesh)
      if (plan.sill) close(floor.point.y, a.sillY)
      else assert.equal(floor, undefined)
    }
  }
}

test('Round and pointed arcades keep every opening clear and carry arch metadata onto a tilted site', () => {
  const matrix = new Matrix4().makeRotationFromEuler(new Euler(.37, -.32, .58)).setPosition(5, 11, -7)
  for (const shape of ['round', 'pointed']) {
    const model = buildStructure('arcade', axis, { shape }, field)
    const { plan } = model
    const site = describePlacement(plan, matrix)
    assert.equal(plan.arches.length, 3)
    assert.equal(site.openings.length, plan.arches.length)
    assert.equal(plan.parts.filter(p => p.role === 'keystone').length, plan.arches.length)
    assert.ok(new Set(plan.crowns.map(c => c.from.y)).size > 1)
    for (const [i, a] of plan.arches.entries()) {
      const out = site.openings[i]
      assert.equal(a.shape, shape)
      assert.equal(a.centerOffset === 0, shape === 'round')
      close(a.radius - a.centerOffset, a.width / 2)
      for (const key of ['position', 'from', 'to'])
        close(vec(out[key]).distanceTo(vec(a[key]).applyMatrix4(matrix)), 0)
      close(vec(out.direction).distanceTo(vec(a.direction).transformDirection(matrix)), 0)
      close(vec(out.crown).distanceTo(vec(a.position).setY(a.crownY).applyMatrix4(matrix)), 0)
    }
    openings(model)
    model.dispose()
  }
})

test('Pier toes step below the wall bed and spring tables lap beneath the arch imposts', () => {
  const model = buildStructure('arcade', axis, {}, field)
  const { plan } = model
  for (const part of plan.parts.filter(p => p.role === 'pier-base')) {
    const adjacent = [plan.sections[part.pier - 1], plan.sections[part.pier]].filter(Boolean)
    assert.ok(part.bounds.min.y <= Math.min(...adjacent.map(s => s.baseY)) - .0349, part.id)
  }
  for (const part of plan.parts.filter(p => p.role === 'pier-capital')) {
    const adjacent = [plan.sections[part.pier - 1], plan.sections[part.pier]].filter(Boolean)
    close(part.bounds.max.y, Math.min(...adjacent.map(s => s.fieldTopY)) + .012)
  }
  for (const part of plan.parts.filter(p => p.role === 'spring-table')) {
    const adjacent = plan.arches.filter(a => a.section === part.pier - 1 || a.section === part.pier)
    close(part.bounds.max.y, Math.min(...adjacent.map(a => a.springY)) - .012)
  }
  model.dispose()
})

test('Closed curves share the last pier and meet on both edges of a level coping run', () => {
  const path = Array.from({ length: 49 }, (_, i) =>
    ({ x: 3.5 * Math.cos(i * Math.PI / 24), z: 3.5 * Math.sin(i * Math.PI / 24) }))
  const model = buildStructure('arcade', path, { bay: 2.4 })
  const { plan } = model
  assert.ok(plan.closed)
  assert.equal(plan.parts.filter(p => p.role === 'pier-base').length, plan.arches.length)
  for (const [i, cap] of plan.crowns.entries()) {
    assert.deepEqual(cap.to, plan.crowns[(i + 1) % plan.crowns.length].from)
    assert.equal(cap.from.y, cap.to.y)
  }
  openings(model)
  model.dispose()
})

test('A pierced remnant loses the coping but keeps the sill, jambs and entire wedge ring', () => {
  const points = [{ x: -1.6, z: -.3 }, { x: 1.6, z: .3 }]
  const options = { condition: 'ruin', shape: 'pointed', finish: 'rubble', sill: .72, seed: 39 }
  const model = buildStructure('arcade', points, options, field)
  const low = buildStructure('arcade', points, { ...options, detail: 'low' }, field)
  const { plan } = model
  assert.equal(plan.arches.length, 1)
  assert.equal(plan.crowns.length, 0)
  assert.ok(!plan.parts.some(p => p.role === 'coping'))
  for (const role of ['window-sill', 'jamb', 'keystone', 'voussoir', 'broken-crest'])
    assert.ok(plan.parts.some(p => p.role === role))
  assert.ok(new Set(plan.parts.filter(p => p.role === 'broken-crest').map(p => p.topY)).size > 3)
  assert.deepEqual(plan.arches, low.plan.arches)
  assert.deepEqual(plan.parts.map(p => p.id), low.plan.parts.map(p => p.id))
  assert.ok(low.stats.triangles < model.stats.triangles / 2)
  for (const current of [model, low]) {
    openings(current)
    current.dispose()
  }
})

test('Long stepped runs remain batched on a broad curve and invalid choices are rejected', () => {
  const path = Array.from({ length: 65 }, (_, i) => {
    const x = 1.46 * (i - 32)
    return { x, z: 4.7 * Math.cos(x * .042) }
  })
  const m = buildStructure('arcade', path, { height: 4.8, bay: 1.55, detail: 'low', condition: 'ruin' }, field)
  assert.equal(m.stats.batches, 1)
  assert.ok(m.plan.arches.length > 55)
  assert.ok(m.stats.triangles < 300000)
  m.dispose()
  assert.throws(() => buildStructure('arcade', axis, { shape: 'unknown' }), /pointed/)
  assert.throws(() => buildStructure('arcade', axis, { condition: 'unknown' }), /ruin/)
  assert.throws(() => buildStructure('arcade', [{ x: 0, z: 0 }, { x: 1, z: 0 }]), /1.35/)
})
