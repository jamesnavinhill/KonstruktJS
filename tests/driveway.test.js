import assert from 'node:assert/strict'
import test from 'node:test'
import { Raycaster, Vector3 } from 'three'
import { createWalkSurface } from '../src/terrain/walk.js'
import { buildDriveway } from '../src/paths/driveway.js'

const straight = [{ x: -3, z: 0 }, { x: 3, z: 0 }]
const curve = Array.from({ length: 41 }, (_, i) => {
  const x = -4 + i * .2
  return { x, z: .62 * Math.sin(x * .42) }
})
const terrain = (x, z) => .025 * x + .018 * z + .005 * Math.sin(1.7 * x + z)
const near = (a, b, epsilon = 1e-5) => assert.ok(Math.abs(a - b) <= epsilon, `${a} != ${b}`)
const dispose = model => {
  for (const mesh of model.group.children) {
    mesh.geometry.dispose()
    for (const material of [mesh.material].flat()) material.dispose()
  }
}

test('paired slabs have real transverse joints, open centre ground, connectors, and walkable tops', () => {
  const full = buildDriveway('driveway', straight)
  const low = buildDriveway('driveway', straight, { detail: 'low' })
  try {
    const plan = full.plan
    assert.equal(full.group.children.length, 1)
    assert.equal(full.group.children[0].material.name, 'stone')
    assert.deepEqual(new Set(plan.parts.map(p => p.role)), new Set(['driveway-slab']))
    assert.equal(plan.parts.length, 10)
    assert.deepEqual(new Set(plan.parts.map(p => p.track)), new Set(['left', 'right']))
    assert.ok(plan.parts.every(p => p.triangleCount > 0 && p.bounds.min.y < p.bounds.max.y))
    assert.deepEqual(plan.parts.map(p => p.id), low.plan.parts.map(p => p.id))
    assert.ok(low.group.children[0].geometry.index.count < full.group.children[0].geometry.index.count)
    assert.equal(plan.connectors.length, 4)
    assert.deepEqual(plan.connectors.map(c => c.id), ['left-start', 'right-start', 'left-end', 'right-end'])
    assert.equal(plan.driveway.trackWidth, .62)
    assert.equal(plan.driveway.trackSpacing, 1.42)
    assert.ok(plan.driveway.sections.length > 10)
    near(plan.driveway.sections[0].left.z, -.71)
    near(plan.driveway.sections[0].right.z, .71)
    near(plan.connectors[0].direction.x, -1)
    near(plan.connectors[2].direction.x, 1)

    for (const sign of [-1, 1]) {
      const slabs = plan.parts.filter(p => p.side === sign).sort((a, b) => a.slabIndex - b.slabIndex)
      for (let i = 1; i < slabs.length; i++) near(slabs[i].stationStart - slabs[i - 1].stationEnd, plan.driveway.jointGap)
    }
    const walk = createWalkSurface()
    walk.add('driveway', plan)
    assert.equal(walk.sample(0, 0).id, null)
    assert.equal(walk.sample(0, 1.35).id, null)
    const surface = plan.surfaces[Math.floor(plan.surfaces.length / 2)]
    const center = surface.points.reduce((sum, p) => ({
      x: sum.x + p.x / 3, y: sum.y + p.y / 3, z: sum.z + p.z / 3
    }), { x: 0, y: 0, z: 0 })
    const hit = walk.sample(center.x, center.z)
    assert.equal(hit.id, 'driveway')
    assert.equal(hit.role, 'slab')
    assert.equal(hit.partId, surface.id)
    near(hit.floorY, center.y)
    full.group.updateMatrixWorld(true)
    const ray = new Raycaster(new Vector3(center.x, center.y + 2, center.z), new Vector3(0, -1, 0))
    const actual = ray.intersectObject(full.group, true)[0]
    assert.ok(actual)
    near(actual.point.y, hit.floorY)
  } finally {
    dispose(full)
    dispose(low)
  }
})

test('terrain is surveyed at both slab edges and full/low curved paths stay deterministic', () => {
  const full = buildDriveway('driveway', curve, { seed: 43 }, terrain)
  const repeat = buildDriveway('driveway', curve, { seed: 43 }, terrain)
  const low = buildDriveway('driveway', curve, { seed: 43, detail: 'low' }, terrain)
  try {
    assert.deepEqual(repeat.plan.parts, full.plan.parts)
    assert.deepEqual(repeat.plan.driveway.sections, full.plan.driveway.sections)
    assert.deepEqual(full.plan.connectors, low.plan.connectors)
    assert.deepEqual(full.plan.surfaces, low.plan.surfaces)
    assert.deepEqual(full.plan.parts.map(p => p.id), low.plan.parts.map(p => p.id))
    assert.ok(low.group.children[0].geometry.index.count < full.group.children[0].geometry.index.count)
    assert.ok(full.plan.surfaces.every(surface => surface.points.every(p => p.y >= terrain(p.x, p.z) + full.plan.driveway.clearance - 1e-6)))
    const walk = createWalkSurface(terrain)
    walk.add('curve', full.plan)
    for (let i = 4; i < full.plan.surfaces.length; i += 29) {
      const triangle = full.plan.surfaces[i].points
      const x = triangle.reduce((sum, p) => sum + p.x / 3, 0)
      const z = triangle.reduce((sum, p) => sum + p.z / 3, 0)
      assert.equal(walk.sample(x, z).id, 'curve')
    }
  } finally {
    dispose(full)
    dispose(repeat)
    dispose(low)
  }
})

test('fixed elevations work on a grade and steep ground or turns fail early', () => {
  const pinned = buildDriveway('driveway', straight, { startY: .06, endY: .15 })
  try {
    for (const connector of pinned.plan.connectors)
      near(connector.position.y, connector.id.endsWith('start') ? .06 : .15)
  } finally { dispose(pinned) }
  const slopedCurve = buildDriveway('driveway', [
    { x: -3, z: .4 }, { x: 0, z: -.4 }, { x: 3, z: .4 }
  ], {}, x => .18 * x)
  try {
    assert.ok(slopedCurve.plan.driveway.sections.length > 10)
    for (let i = 1; i < slopedCurve.plan.driveway.sections.length; i++) {
      const a = slopedCurve.plan.driveway.sections[i - 1]
      const b = slopedCurve.plan.driveway.sections[i]
      for (const side of ['left', 'right'])
        assert.ok(Math.abs(b[side].y - a[side].y) <= slopedCurve.plan.driveway.maxGrade * (b.station - a.station) + 1e-6)
    }
  } finally { dispose(slopedCurve) }
  assert.throws(() => buildDriveway('driveway', straight, {}, x => .45 * x), /maxGrade/)
  assert.throws(() => buildDriveway('driveway', straight, {}, (_x, z) => .4 * z), /maxCrossSlope/)
  assert.throws(() => buildDriveway('driveway', [
    { x: -3, z: 0 }, { x: 3, z: 0 }, { x: 2.8, z: .12 }, { x: -2.8, z: .12 }
  ]), RangeError)
  const loop = Array.from({ length: 25 }, (_, i) => ({ x: 3 * Math.cos(i * Math.PI / 12), z: 3 * Math.sin(i * Math.PI / 12) }))
  assert.throws(() => buildDriveway('driveway', loop), /open ends/)
  assert.throws(() => buildDriveway('driveway', straight, {}, () => NaN), /heightAt/)
})

test('driveway dimensions and quality settings reject implausible values', () => {
  assert.throws(() => buildDriveway('road', straight), /kind/)
  for (const options of [
    { trackWidth: .2 }, { trackWidth: 1.1 }, { trackSpacing: 1.05 },
    { trackWidth: .9, trackSpacing: 1.05 }, { slabLength: .2 }, { jointGap: .001 },
    { thickness: .4 }, { clearance: .1 }, { maxGrade: .01 }, { maxCrossSlope: .3 },
    { detail: 'medium' }, { startY: NaN }
  ]) assert.throws(() => buildDriveway('driveway', straight, options))
})
