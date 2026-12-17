import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { buildShoreRamp } from '../src/crossings/shore-ramp.js'

const line = [{ x: 0, z: 0 }, { x: 4, z: 0 }]
const close = (a, b, epsilon = 1e-6) => assert.ok(Math.abs(a - b) <= epsilon, `${a} != ${b}`)
const parts = (plan, role) => plan.parts.filter(part => part.role === role)

function inspect(model) {
  const { group, plan } = model
  assert.ok(group.children.length > 0 && group.children.length <= 3)
  assert.equal(new Set(plan.parts.map(part => part.id)).size, plan.parts.length)
  assert.equal(plan.surfaces.length, parts(plan, 'deck-plank').length)
  for (const surface of plan.surfaces) {
    assert.equal(surface.role, 'deck')
    assert.ok(plan.parts.some(part => part.id === surface.id && part.role === 'deck-plank'))
    for (const point of surface.points) assert.ok([point.x, point.y, point.z].every(Number.isFinite))
  }
  for (const mesh of group.children) {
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
      const face = b.clone().cross(c)
      assert.ok(face.lengthSq() > 1e-18)
      for (let j = 0; j < 3; j++) {
        n.fromBufferAttribute(normal, index[i + j])
        assert.ok(Math.abs(n.lengthSq() - 1) < 1e-5)
        assert.ok(face.dot(n) > 0, `normal opposes a face in ${mesh.name}`)
      }
    }
  }
  return model
}

test('a rotated ramp keeps exact connector planes and matching cross-plank surfaces', () => {
  const points = [{ x: 2, z: -3 }, { x: -1, z: 5 }]
  const { plan } = inspect(buildShoreRamp('shoreRamp', points, { railing: 'none' }, () => 0))
  const run = Math.hypot(-3, 8), dx = -3 / run, dz = 8 / run
  close(plan.length, run)
  close(plan.connectors[0].position.x, points[0].x)
  close(plan.connectors[0].position.z, points[0].z)
  close(plan.connectors[0].direction.x, -dx)
  close(plan.connectors[0].direction.z, -dz)
  close(plan.connectors[1].position.x, points[1].x)
  close(plan.connectors[1].position.z, points[1].z)
  close(plan.connectors[1].direction.x, dx)
  close(plan.connectors[1].direction.z, dz)
  close(plan.connectors[0].position.y, 0.035)
  close(plan.connectors[1].position.y, 0.035 + Math.min(0.45, run * 0.2))
  for (let i = 1; i < plan.surfaces.length; i++) {
    const previous = plan.surfaces[i - 1].points
    const current = plan.surfaces[i].points
    assert.deepEqual(previous[1], current[0])
    assert.deepEqual(previous[2], current[3])
  }
  assert.equal(parts(plan, 'stringer').length, 2)
  assert.equal(parts(plan, 'shore-sill').length, 1)
  assert.equal(parts(plan, 'end-seat').length, 1)
})

test('default end elevation clears both signed terrain slopes and honors the grade limit', () => {
  for (const heightAt of [x => 0.18 * x, x => -0.14 * x, () => 0]) {
    const { plan } = buildShoreRamp('shoreRamp', [{ x: 0, z: 0 }, { x: 1, z: 0 }],
      { railing: 'none' }, heightAt)
    close(plan.profile.grade, 0.2)
    close(plan.profile.startY, heightAt(0, 0) + 0.035)
    assert.ok(plan.profile.endY >= heightAt(1, 0) + 0.035 - 1e-6)
  }
  const terrain = (x, z) => 0.18 * x + 0.01 * z
  const { plan } = buildShoreRamp('shoreRamp', line, { railing: 'none' }, terrain)
  close(plan.profile.startY, 0.035 + 0.008)
  close(plan.profile.endY, 0.72 + 0.008 + 0.035)
  close(plan.profile.grade, 0.18)
})

test('supports bear on surveyed ground, and posts and rails stay clear of both end planes', () => {
  const { plan } = buildShoreRamp('shoreRamp', line, {}, (x, z) => -0.55 + 0.02 * x + 0.03 * z)
  assert.ok(parts(plan, 'pile').length > 0)
  assert.equal(plan.footings.length, parts(plan, 'pile').length)
  const byId = new Map(plan.parts.map(part => [part.id, part]))
  for (const footing of plan.footings) {
    const pile = byId.get(footing.id)
    close(footing.position.y, -0.55 + 0.02 * footing.position.x + 0.03 * footing.position.z)
    close(pile.from.y, footing.position.y - footing.embed)
    const seat = plan.parts.find(part => ['shore-sill', 'end-seat', 'support-seat'].includes(part.role)
      && Math.abs(part.station - pile.station) < 1e-8)
    assert.ok(seat)
    close(pile.to.y, seat.from.y - 0.035)
  }
  assert.ok(parts(plan, 'guard-post').every(post => post.station > 0.07 && post.station < plan.length - 0.07))
  assert.ok(parts(plan, 'handrail').every(rail => rail.stationStart > 0.07 && rail.stationEnd < plan.length - 0.07))
  assert.ok(parts(plan, 'baluster').every(part => part.station > 0 && part.station < plan.length))
  assert.ok(parts(plan, 'lower-rail').length > 0)
  const low = buildShoreRamp('shoreRamp', line, { detail: 'low' }, () => -0.55)
  assert.equal(parts(low.plan, 'baluster').length, 0)
  assert.ok(parts(low.plan, 'handrail').length > 0)
})

test('terrain coverage and water masks reject only wet shore starts or actual overtopping', () => {
  const belowDeck = buildShoreRamp('shoreRamp', line, { railing: 'none' }, () => 0,
    { waterAt: x => x > 0.5 ? -0.2 : null })
  assert.equal(belowDeck.plan.connectors.length, 2)
  assert.throws(() => buildShoreRamp('shoreRamp', line, { railing: 'none' }, () => 0,
    { waterAt: x => x > 1 ? 0.25 : null }), /overtop/)
  assert.throws(() => buildShoreRamp('shoreRamp', line, { railing: 'none' }, () => 0,
    { waterAt: () => 0.1 }), /dry ground/)
  assert.throws(() => buildShoreRamp('shoreRamp', line, { railing: 'none' }, x => x > 1 ? 0.5 : 0), /ground covers/)
})

test('far placements compile relative to a local origin', () => {
  const { group } = inspect(buildShoreRamp('shoreRamp',
    [{ x: 90000, z: -80000 }, { x: 90004, z: -80000 }], { railing: 'none' }, () => 2))
  assert.ok(group.children[0].position.x > 89000)
  assert.ok(group.children[0].position.z < -79000)
  for (const mesh of group.children) {
    const position = mesh.geometry.attributes.position
    assert.ok(Math.max(...position.array.map(Math.abs)) < 256)
  }
})

test('invalid paths, dimensions, grades, endpoints, and explicit elevations are rejected', () => {
  assert.throws(() => buildShoreRamp('other', line), /kind/)
  assert.throws(() => buildShoreRamp('shoreRamp', line, null), /options/)
  assert.throws(() => buildShoreRamp('shoreRamp', line.slice(0, 1)), /two end centres/)
  assert.throws(() => buildShoreRamp('shoreRamp', [{ x: 0, z: 0 }, { x: 0.9, z: 0 }]), /1 to 12/)
  assert.throws(() => buildShoreRamp('shoreRamp', [{ x: 0, z: 0 }, { x: 13, z: 0 }]), /1 to 12/)
  assert.throws(() => buildShoreRamp('shoreRamp', line, { width: 3.1 }), /width/)
  assert.throws(() => buildShoreRamp('shoreRamp', line, { maxGrade: 0 }), /maxGrade/)
  assert.throws(() => buildShoreRamp('shoreRamp', line, { railing: 'one-side' }), /railing/)
  assert.throws(() => buildShoreRamp('shoreRamp', line, { startY: 0, endY: 2 }, () => 0), /maxGrade/)
  assert.throws(() => buildShoreRamp('shoreRamp', line, { startY: 1, endY: 0 }, () => 0), /maxGrade/)
  assert.throws(() => buildShoreRamp('shoreRamp', line, { startY: 100, endY: 100 }, () => 0), /30 m/)
})
