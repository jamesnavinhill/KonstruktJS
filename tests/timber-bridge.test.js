import assert from 'node:assert/strict'
import test from 'node:test'
import { Raycaster, Vector3 } from 'three'
import { buildTimberBridge } from '../src/crossings/timber-bridge.js'
import { readSite } from '../src/terrain/site.js'
import { createWalkSurface } from '../src/terrain/walk.js'

const span = [{ x: -3, z: 0 }, { x: 3, z: 0 }]
const near = (a, b, epsilon = 1e-5) => assert.ok(Math.abs(a - b) <= epsilon, `${a} != ${b}`)
const dispose = model => {
  for (const mesh of model.group.children) {
    mesh.geometry.dispose()
    for (const material of [mesh.material].flat()) material.dispose()
  }
}

function inspect(model) {
  assert.ok(model.group.children.length >= 1 && model.group.children.length <= 3)
  assert.equal(new Set(model.plan.parts.map(p => p.id)).size, model.plan.parts.length)
  for (const part of model.plan.parts) {
    assert.ok(part.bounds.min.x <= part.bounds.max.x)
    assert.ok(part.bounds.min.y <= part.bounds.max.y)
    assert.ok(part.bounds.min.z <= part.bounds.max.z)
    assert.ok(part.triangleCount > 0)
  }
  for (const mesh of model.group.children) {
    const { position, normal, color, uv } = mesh.geometry.attributes
    for (const attribute of [position, normal, color, uv]) {
      assert.equal(attribute.count, position.count)
      assert.ok(attribute.array.every(Number.isFinite))
    }
    const index = mesh.geometry.index.array
    const a = new Vector3(), b = new Vector3(), c = new Vector3(), n = new Vector3()
    for (let i = 0; i < index.length; i += 3) {
      a.fromBufferAttribute(position, index[i])
      b.fromBufferAttribute(position, index[i + 1]).sub(a)
      c.fromBufferAttribute(position, index[i + 2]).sub(a)
      b.cross(c)
      assert.ok(b.lengthSq() > 1e-16)
      for (let j = 0; j < 3; j++) {
        n.fromBufferAttribute(normal, index[i + j])
        assert.ok(Math.abs(n.length() - 1) < 1e-5)
        assert.ok(b.dot(n) > 0)
      }
    }
  }
}

test('the covered default has walkable deck, real arcade framing, roof and two end sockets', () => {
  const full = buildTimberBridge('timberBridge', span)
  const low = buildTimberBridge('timberBridge', span, { detail: 'low' })
  try {
    inspect(full)
    inspect(low)
    const roles = new Set(full.plan.parts.map(p => p.role))
    for (const role of ['abutment', 'deck-plank', 'stringer', 'cross-bearer', 'portal-post',
      'arcade-rib', 'roof-panel', 'roof-course', 'ridge-cap', 'rafter', 'guard-post', 'handrail'])
      assert.ok(roles.has(role), `missing ${role}`)
    assert.equal(full.plan.connectors.length, 2)
    assert.equal(full.plan.footings.length, 4)
    assert.deepEqual(low.plan.connectors, full.plan.connectors)
    assert.deepEqual(low.plan.footings, full.plan.footings)
    assert.deepEqual(low.plan.surfaces, full.plan.surfaces)
    assert.deepEqual(low.plan.timberBridge.sections, full.plan.timberBridge.sections)
    assert.deepEqual(low.plan.timberBridge.deckLine, full.plan.timberBridge.deckLine)
    assert.ok(full.plan.surfaces.slice(1).every(s => s.joint === true && Number.isFinite(s.a) && Number.isFinite(s.b)))
    const fullTriangles = full.group.children.reduce((sum, mesh) => sum + mesh.geometry.index.count / 3, 0)
    const lowTriangles = low.group.children.reduce((sum, mesh) => sum + mesh.geometry.index.count / 3, 0)
    assert.ok(fullTriangles > lowTriangles)
    assert.ok(full.plan.surfaces.length > 20)
    assert.ok(full.plan.surfaces.every(s => s.role === 'deck' && s.points.length === 4))
    const walk = createWalkSurface()
    walk.add('covered', full.plan)
    const surface = full.plan.surfaces[Math.floor(full.plan.surfaces.length / 2)]
    const center = surface.points.reduce((p, q) => ({
      x: p.x + q.x / 4, y: p.y + q.y / 4, z: p.z + q.z / 4
    }), { x: 0, y: 0, z: 0 })
    const hit = walk.sample(center.x, center.z)
    assert.equal(hit.id, 'covered')
    assert.equal(hit.role, 'deck')
    near(hit.floorY, center.y)
    full.group.updateMatrixWorld(true)
    const ray = new Raycaster(new Vector3(center.x, center.y + 2, center.z), new Vector3(0, -1, 0))
    const actual = ray.intersectObject(full.group, true)[0]
    assert.ok(actual)
    near(actual.point.y, hit.floorY)
  } finally { dispose(full); dispose(low) }
})

test('the exposed truss has two terrain-seated bents, while the simple deck can add stairs', () => {
  const truss = buildTimberBridge('timberBridge', span, { style: 'truss' })
  const deck = buildTimberBridge('timberBridge', span, { style: 'deck', stairs: true })
  try {
    const trussRoles = truss.plan.parts.map(p => p.role)
    assert.equal(trussRoles.filter(r => r === 'truss-diagonal').length, 16)
    assert.equal(trussRoles.filter(r => r === 'trestle-leg').length, 4)
    assert.equal(trussRoles.filter(r => r === 'trestle-footing').length, 4)
    assert.equal(truss.plan.footings.length, 8)
    assert.equal(truss.plan.connectors.length, 2)
    assert.ok(deck.plan.parts.some(p => p.role === 'stair-tread'))
    assert.equal(deck.plan.timberBridge.stairs, true)
    assert.equal(deck.plan.timberBridge.stairApproaches.length, 2)
    assert.ok(deck.plan.surfaces.some(s => s.role === 'tread'))
    const walk = createWalkSurface()
    walk.add('deck', deck.plan)
    for (const surface of deck.plan.surfaces.filter(s => s.role === 'tread')) {
      const p = surface.points.reduce((a, b) => ({
        x: a.x + b.x / 4, y: a.y + b.y / 4, z: a.z + b.z / 4
      }), { x: 0, y: 0, z: 0 })
      assert.equal(walk.sample(p.x, p.z).role, 'tread')
    }
  } finally { dispose(truss); dispose(deck) }
})

test('water clearance lifts the complete deck while abutment and trestle feet follow surveyed ground', () => {
  const site = readSite({
    heightAt: x => Math.abs(x) < 1.8 ? -.8 : .04 * Math.sin(x),
    waterAt: x => Math.abs(x) < 1.8 ? .08 : null
  })
  const full = buildTimberBridge('timberBridge', span, { style: 'truss' }, site.ground, site)
  const low = buildTimberBridge('timberBridge', span, { style: 'truss', detail: 'low' }, site.ground, site)
  try {
    assert.ok(full.plan.clearance.lift > .1)
    assert.deepEqual(low.plan.clearance, full.plan.clearance)
    assert.deepEqual(low.plan.connectors, full.plan.connectors)
    assert.deepEqual(low.plan.footings, full.plan.footings)
    assert.deepEqual(low.plan.surfaces, full.plan.surfaces)
    for (const foot of full.plan.footings)
      near(foot.position.y, site.soil(foot.position.x, foot.position.z))
    const walk = createWalkSurface({
      heightAt: site.soil, waterAt: site.water
    })
    walk.add('bridge', full.plan)
    const hit = walk.sample(0, 0)
    assert.equal(hit.id, 'bridge')
    assert.equal(hit.mode, 'walk')
    assert.ok(hit.floorY > .5)
  } finally { dispose(full); dispose(low) }
})

test('wide plank gaps stay walkable and the tilted endpoint boards meet their sockets', () => {
  const wideGap = buildTimberBridge('timberBridge', span,
    { style: 'deck', gap: .06, deckRise: 1, railing: 'none' })
  const grade = buildTimberBridge('timberBridge', span,
    { style: 'deck', deckRise: .28, camber: 0, railing: 'none' }, (x, z) => .12 * x + .04 * z)
  try {
    const walk = createWalkSurface()
    walk.add('wide-gap', wideGap.plan)
    const boards = wideGap.plan.surfaces.filter(s => s.role === 'deck').sort((a, b) => a.a - b.a)
    for (let i = 1; i < boards.length; i++) {
      const gapCenter = (boards[i - 1].b + boards[i].a) / 2
      const hit = walk.sample(span[0].x + gapCenter, 0)
      assert.equal(hit.id, 'wide-gap')
      assert.equal(hit.role, 'deck')
      const expected = (boards[i - 1].points[1].y + boards[i - 1].points[2].y
        + boards[i].points[0].y + boards[i].points[3].y) / 4
      near(hit.floorY, expected)
    }
    const first = grade.plan.surfaces[0].points
    const last = grade.plan.surfaces.at(-1).points
    const startSocket = grade.plan.connectors.find(c => c.id === 'start')
    const endSocket = grade.plan.connectors.find(c => c.id === 'end')
    near((first[0].y + first[3].y) / 2, startSocket.position.y, 1e-4)
    near((last[1].y + last[2].y) / 2, endSocket.position.y, 1e-4)
  } finally { dispose(wideGap); dispose(grade) }
})

test('span length, turn, grade, terrain, and exposed option bounds are guarded', () => {
  assert.throws(() => buildTimberBridge('timberBridge', [{ x: 0, z: 0 }, { x: 1, z: 0 }]), /1.8/)
  assert.throws(() => buildTimberBridge('timberBridge', [
    { x: -3, z: 0 }, { x: 3, z: 0 }, { x: -3, z: .1 }
  ]), RangeError)
  assert.throws(() => buildTimberBridge('timberBridge', span, {}, x => .6 * x), /maxGrade/)
  assert.throws(() => buildTimberBridge('timberBridge', span, {}, () => NaN), /heightAt/)
  for (const options of [
    { style: 'masonry' }, { width: .5 }, { deckRise: 0 }, { plankWidth: .08 },
    { gap: .002 }, { bay: .4 }, { railing: 'left-side' }, { roof: 1 },
    { stairs: 1 }, { supportBents: 2.5 }, { freeboard: -1 }, { headroom: 8 }
  ]) assert.throws(() => buildTimberBridge('timberBridge', span, options))
})

test('the 80 m low-detail covered span stays within a compact geometry budget', () => {
  const model = buildTimberBridge('timberBridge', [{ x: -40, z: 0 }, { x: 40, z: 0 }], { detail: 'low' })
  try {
    const triangles = model.group.children.reduce((sum, mesh) => sum + mesh.geometry.index.count / 3, 0)
    assert.ok(triangles < 50000, `${triangles} triangles`)
    assert.ok(model.plan.parts.length < 1700)
  } finally { dispose(model) }
})
