import test from 'node:test'
import assert from 'node:assert/strict'
import { BoxGeometry, Mesh, Raycaster, Vector3 } from 'three'
import { buildVault } from '../src/crossings/vault.js'
import { createTerrainMesh } from '../src/terrain/mesh.js'

const V = p => new Vector3(p.x, p.y, p.z)
const points = [{ x: 1182, z: -306 }, { x: 1188, z: -302 }]
const build = (options = {}, heightAt = () => 0, site) => buildVault('vault', points, options, heightAt, site)

function dispose(result) {
  for (const mesh of result.group.children) {
    mesh.geometry.dispose()
    mesh.material.dispose()
  }
}

function hit(group, origin, direction) {
  group.updateMatrixWorld(true)
  return new Raycaster(origin, direction).intersectObjects(group.children)[0]
}

test('passage has measured spring, crown, floor and a clear barrel along a rotated axis', () => {
  const ground = (x, z) => .04 * x - .018 * z
  const m = build({ springHeight: 1.72, rise: .94, width: 4.1 }, ground)
  try {
    const d = m.plan.vault, passage = d.passages[0]
    assert.ok(Math.abs(passage.clearSpan - (Math.hypot(6, 4) - .88)) < 1e-10)
    assert.equal(passage.clearHeight, 2.66)
    assert.equal(m.plan.surfaces.filter(s => s.role === 'floor').length, 1)
    assert.equal(d.gates.length, 0)
    assert.ok(d.cover.length > 10)
    assert.ok(d.soffit.length > 10)
    assert.ok([d.center, d.xAxis, d.zAxis, ...passage.portals].every(p => [p.x, p.y, p.z].every(Number.isFinite)))
    assert.ok(m.plan.footings.length >= 8)
    assert.ok(m.plan.footings.every(f => f.embed >= .079 && f.embed <= .141))

    const start = m.plan.connectors.find(c => c.id.endsWith('-start'))
    const end = m.plan.connectors.find(c => c.id.endsWith('-end'))
    const travel = V(end.position).sub(V(start.position)).setY(0).normalize()
    const acrossAxis = V(d.xAxis).normalize()
    assert.ok(travel.dot(V(end.direction)) > .999999)
    assert.ok(travel.dot(V(start.direction)) < -.999999)

    const center = V(start.position).lerp(V(end.position), .5)
    const upward = hit(m.group, center.clone().setY(d.floorY + .15), new Vector3(0, 1, 0))
    assert.ok(upward)
    assert.ok(Math.abs(upward.point.y - d.crownY) < .012)
    const downward = hit(m.group, center.clone().setY(d.floorY + .25), new Vector3(0, -1, 0))
    assert.ok(downward)
    assert.ok(Math.abs(downward.point.y - d.floorY) < 1e-5)
    const across = hit(m.group, center.clone().setY(d.floorY + .8), acrossAxis.clone().negate())
    assert.ok(across)
    assert.ok(Math.abs(across.point.distanceTo(center.clone().setY(d.floorY + .8)) - passage.clearSpan / 2) < .03)

    const outside = V(d.center).addScaledVector(acrossAxis, -d.span / 2 - .15).setY(d.floorY + .8)
    const wall = hit(m.group, outside, acrossAxis)
    assert.ok(wall)
    assert.ok(wall.face.normal.dot(acrossAxis.clone().negate()) > .99)
    const portal = V(passage.portals[0])
    const archFacePoint = portal.clone().setY(passage.crownY + .13)
    const portalHit = hit(m.group, archFacePoint.addScaledVector(V(d.zAxis), -.06), V(d.zAxis))
    assert.ok(portalHit)
    assert.ok(portalHit.face.normal.dot(V(d.zAxis).negate()) > .99)

    for (const cover of d.cover) assert.equal(cover.points.length, 4)
    for (const panel of d.soffit) assert.equal(panel.length, 4)
  } finally { dispose(m) }
})

test('sluice has two open channels, full pier cover and liftable plank gates', () => {
  const closed = build({ mode: 'sluice', width: 4.4, gateLift: 0 })
  const raised = build({ mode: 'sluice', width: 4.4, gateLift: .4, detail: 'low' })
  try {
    const a = closed.plan.vault, b = raised.plan.vault
    assert.equal(a.passages.length, 2)
    assert.equal(a.gates.length, 2)
    assert.equal(closed.plan.surfaces.filter(s => s.role === 'channel-floor').length, 2)
    assert.equal(closed.plan.surfaces.filter(s => s.role === 'deck').length, 1)
    assert.equal(a.cover.length, 1)
    assert.ok(a.soffit.length > 30)
    assert.equal(closed.plan.parts.filter(p => p.role === 'pier').length, 9)
    assert.equal(closed.plan.parts.filter(p => p.role === 'pier-core').length, 3)
    assert.equal(closed.plan.parts.filter(p => p.role === 'pier-cap').length, 3)
    assert.ok(closed.plan.parts.some(p => p.role === 'brick-spandrel'))
    assert.ok(closed.plan.parts.filter(p => p.role === 'brick-spandrel').every(p => Math.abs(p.depth - a.width) < 1e-8))
    assert.equal(closed.plan.parts.some(p => p.role === 'impost'), false)
    assert.ok(closed.plan.parts.some(p => p.role === 'parapet'))
    assert.ok(closed.plan.parts.some(p => p.role === 'parapet-cap'))
    assert.ok(closed.plan.parts.some(p => p.role === 'wing-wall'))
    for (const gate of a.gates) {
      assert.equal(gate.bottomY, a.floorY)
      assert.ok(gate.planks.length >= 7)
      assert.ok(gate.blockingPlane.every(p => Math.abs(p.y - a.floorY) < 1e-8))
      const passage = a.passages.find(p => p.id === gate.openingId)
      const axis = V(a.zAxis)
      const across = V(a.xAxis)
      const origin = V(passage.center).addScaledVector(axis, -a.width / 2 - .1)
        .addScaledVector(across, .04).setY(a.floorY + .5)
      const gateHit = hit(closed.group, origin, axis)
      assert.ok(gateHit && gateHit.object.name === 'wood')
    }
    for (const gate of b.gates) {
      assert.equal(gate.bottomY, b.floorY + .4)
      assert.equal(gate.blockingPlane[0].y, gate.bottomY)
      const passage = b.passages.find(p => p.id === gate.openingId)
      const axis = V(b.zAxis)
      const across = V(b.xAxis)
      const belowGate = V(passage.center).addScaledVector(axis, -b.width / 2 - .1)
        .addScaledVector(across, .04).setY(b.floorY + .3)
      assert.equal(hit(raised.group, belowGate, axis), undefined)
      const throughGate = belowGate.clone().setY(b.floorY + .5)
      const gateHit = hit(raised.group, throughGate, axis)
      assert.ok(gateHit && gateHit.object.name === 'wood')
    }
  } finally { dispose(closed); dispose(raised) }
})

test('low detail trims arch and stone courses while keeping the same route connectors', () => {
  const full = build({ mode: 'sluice', detail: 'full', seed: 12 })
  const low = build({ mode: 'sluice', detail: 'low', seed: 12 })
  try {
    const vertexCount = m => m.group.children.reduce((sum, mesh) => sum + mesh.geometry.getAttribute('position').count, 0)
    assert.ok(vertexCount(low) < vertexCount(full))
    assert.deepEqual(low.plan.connectors.map(c => c.id), full.plan.connectors.map(c => c.id))
    assert.deepEqual(low.plan.vault.passages.map(p => p.id), full.plan.vault.passages.map(p => p.id))
  } finally { dispose(full); dispose(low) }
})

test('survey rejects impossible openings and terrain solids inside the bore', () => {
  assert.throws(() => buildVault('bridge', points, {}), /vault generator/)
  assert.throws(() => build({ mode: 'tunnel' }), /passage or sluice/)
  assert.throws(() => build({ mode: 'passage', gateLift: .2 }), /only in sluice/)
  assert.throws(() => build({ mode: 'sluice', gateLift: .9 }), /between/)
  assert.throws(() => buildVault('vault', [{ x: 0, z: 0 }, { x: 2, z: 0 }]), /2.8 to 12/)
  assert.throws(() => build({ mode: 'sluice', wallThickness: .5, centerPierWidth: .56 }), /twice as wide/)
  const noParapet = build({ mode: 'sluice', parapetHeight: 0, gateLift: .6 })
  try {
    assert.equal(noParapet.plan.parts.some(p => p.role.startsWith('parapet')), false)
  } finally { dispose(noParapet) }

  const rock = new Mesh(new BoxGeometry(.16, .24, .2))
  rock.position.set(1185, 1.1, -304)
  const terrain = { meshes: [createTerrainMesh(rock)] }
  try { assert.throws(() => build({}, () => 0, terrain), /terrain solid enters/) }
  finally { rock.geometry.dispose(); rock.material.dispose() }
})
