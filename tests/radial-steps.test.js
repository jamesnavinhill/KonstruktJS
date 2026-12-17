import test from 'node:test'
import assert from 'node:assert/strict'
import { Raycaster, Vector3 } from 'three'
import { createWalkSurface } from 'konstruktjs'
import { buildRadialSteps } from '../src/stonecraft/radial-steps.js'

const near = (a, b, epsilon = 1e-5) => assert.ok(Math.abs(a - b) <= epsilon, `${a} differs from ${b}`)
const vertices = model => model.group.children.reduce((sum, mesh) => sum + mesh.geometry.getAttribute('position').count, 0)
const line = direction => [{ x: 0, z: 0 }, direction]

function verifyTopSurfaces(model, step = 37, terrain = () => 0) {
  const walk = createWalkSurface(terrain)
  walk.add('radial', model.plan)
  model.group.updateMatrixWorld(true)
  const picks = model.plan.surfaces.filter((_, i) => i % step === 0)
  assert.ok(picks.length > 0)
  for (const surface of picks) {
    const x = surface.points.reduce((sum, p) => sum + p.x, 0) / surface.points.length
    const z = surface.points.reduce((sum, p) => sum + p.z, 0) / surface.points.length
    const floor = walk.sample(x, z)
    const ray = new Raycaster(new Vector3(x, floor.floorY + 10, z), new Vector3(0, -1, 0))
    const actual = ray.intersectObject(model.group, true)[0]
    assert.ok(actual, `no mesh face over ${surface.role} at ${x}, ${z}`)
    near(actual.point.y, floor.floorY)
    assert.ok(actual.face.normal.y > .99, `down-facing top face ${surface.role}`)
    assert.equal(floor.source, 'structure')
  }
}

test('fan stair provides a measured upper landing, descending radial treads and an entry landing', () => {
  for (const direction of [{ x: 6, z: 5 }, { x: -5, z: 6 }]) {
    const model = buildRadialSteps('radialSteps', line(direction), { mode: 'fan' })
    try {
      assert.equal(model.plan.radialSteps.mode, 'fan')
      assert.equal(model.plan.connectors.length, 2)
      assert.deepEqual(model.plan.connectors.map(c => c.id), ['landing', 'entry'])
      assert.ok(model.plan.parts.some(p => p.role === 'tread'))
      assert.ok(model.plan.parts.some(p => p.role === 'riser'))
      assert.ok(model.plan.surfaces.some(s => s.role === 'landing'))
      assert.ok(model.plan.surfaces.some(s => s.role === 'tread'))
      near(model.plan.connectors[0].position.y, model.plan.radialSteps.topY)
      near(model.plan.connectors[1].position.y, model.plan.radialSteps.baseY)
      near(model.plan.radialSteps.riser * model.plan.radialSteps.steps, model.plan.radialSteps.rise)
      assert.ok(model.plan.radialSteps.openingWidth > 2.2)
      verifyTopSurfaces(model)
    } finally {
      for (const child of model.group.children) {
        child.geometry.dispose()
        child.material.dispose()
      }
    }
  }
})

test('amphitheater has a flat center floor, rising concentric ranks and an open stepped entry', () => {
  const model = buildRadialSteps('radialSteps', line({ x: -7, z: 3 }), { mode: 'amphitheater' })
  try {
    assert.equal(model.plan.radialSteps.mode, 'amphitheater')
    assert.ok(model.plan.parts.some(p => p.role === 'floor'))
    assert.ok(model.plan.parts.some(p => p.role === 'tier'))
    assert.ok(model.plan.parts.some(p => p.role === 'entry-tread'))
    assert.ok(model.plan.parts.some(p => p.role === 'landing'))
    assert.ok(model.plan.parts.some(p => p.role === 'riser'))
    assert.deepEqual(model.plan.surfaces.map(s => s.role).filter(role => !['floor', 'tread', 'landing'].includes(role)), [])
    const tiers = model.plan.parts.filter(p => p.role === 'tier')
    assert.equal(tiers.length, model.plan.radialSteps.steps)
    for (let i = 1; i < tiers.length; i++) assert.ok(tiers[i].topY > tiers[i - 1].topY)
    near(tiers.at(-1).topY, model.plan.radialSteps.topY)
    near(tiers[0].stationEnd - tiers[0].stationStart, (360 - model.plan.radialSteps.openingAngle) * Math.PI / 180)
    assert.ok(model.plan.parts.filter(p => p.role === 'entry-tread')
      .every(p => p.radiusStart >= model.plan.radialSteps.outerRadius - 1e-8))
    const walkway = model.plan.parts.find(p => p.role === 'landing' && p.sector === 'floor-walk')
    assert.ok(walkway)
    near(walkway.topY, model.plan.radialSteps.baseY)
    assert.ok(model.plan.radialSteps.entrySteps >= 1)
    assert.ok(model.plan.radialSteps.entryY < model.plan.radialSteps.baseY)
    near(model.plan.radialSteps.baseY - model.plan.radialSteps.entryY, model.plan.radialSteps.entryRise)
    assert.ok(model.plan.connectors.find(c => c.id === 'entry').width > 1.8)
    verifyTopSurfaces(model)
  } finally {
    for (const child of model.group.children) {
      child.geometry.dispose()
      child.material.dispose()
    }
  }
})

test('low detail preserves semantic members and surveyed surfaces while reducing mesh work', () => {
  for (const mode of ['fan', 'amphitheater']) {
    const options = { mode, openingAngle: mode === 'fan' ? 135 : 65, seed: 42 }
    const full = buildRadialSteps('radialSteps', line({ x: 8, z: -6 }), { ...options, detail: 'full' })
    const low = buildRadialSteps('radialSteps', line({ x: 8, z: -6 }), { ...options, detail: 'low' })
    try {
      assert.deepEqual(low.plan.parts.map(p => p.id), full.plan.parts.map(p => p.id))
      assert.deepEqual(low.plan.connectors, full.plan.connectors)
      assert.deepEqual(low.plan.radialSteps, full.plan.radialSteps)
      assert.ok(vertices(low) < vertices(full))
      verifyTopSurfaces(low, 53)
    } finally {
      for (const model of [full, low]) for (const child of model.group.children) {
        child.geometry.dispose()
        child.material.dispose()
      }
    }
  }
})

test('sloped ground contacts stay surveyed below every horizontal tread and floor', () => {
  const heightAt = (x, z) => .055 * x - .035 * z + .018 * Math.sin(x * .7 + z)
  for (const mode of ['fan', 'amphitheater']) {
    const model = buildRadialSteps('radialSteps', line({ x: -8, z: 6 }), { mode, detail: 'full' }, heightAt)
    try {
      assert.ok(model.plan.footings.length > 50)
      for (const { position, embed } of model.plan.footings) {
        near(position.y, heightAt(position.x, position.z), 1e-7)
        near(embed, .025, 1e-8)
      }
      for (const surface of model.plan.surfaces) for (const p of surface.points)
        assert.ok(p.y >= heightAt(p.x, p.z) + .025 - 1e-5)
      verifyTopSurfaces(model, 71, heightAt)
    } finally {
      for (const child of model.group.children) {
        child.geometry.dispose()
        child.material.dispose()
      }
    }
  }
})

test('terrain solids and unsupported options fail before returning an assembly', () => {
  const points = line({ x: 5, z: 4 })
  assert.throws(() => buildRadialSteps('fan', points), /radialSteps/)
  assert.throws(() => buildRadialSteps('radialSteps', points, { mode: 'spiral' }), /fan or amphitheater/)
  assert.throws(() => buildRadialSteps('radialSteps', [{ x: 0, z: 0 }, { x: 0, z: 0 }]), /direction handle/)
  assert.throws(() => buildRadialSteps('radialSteps', points, { mode: 'fan', steps: 2 }), /steps/)
  assert.throws(() => buildRadialSteps('radialSteps', points, { mode: 'amphitheater', openingAngle: 191 }), /openingAngle/)
  assert.throws(() => buildRadialSteps('radialSteps', points, { radius: 8 }), /radius/)
  assert.throws(() => buildRadialSteps('radialSteps', points, { detail: 'medium' }), /low or full/)
  assert.throws(() => buildRadialSteps('radialSteps', points, { wood: true }), /Choose only/)
  assert.throws(() => buildRadialSteps('radialSteps', points, {}, () => NaN), /finite local height/)
  assert.throws(() => buildRadialSteps('radialSteps', points, {}, () => 0,
    { meshes: [{ lift: () => 1 }] }), /rock intersects/)
})
