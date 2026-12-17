import test from 'node:test'
import assert from 'node:assert/strict'
import { DoubleSide, Vector3 } from 'three'
import { buildGreenhouse } from '../src/workshop/greenhouse.js'

const axis = [{ x: -3.2, z: 1.4 }, { x: 4.1, z: 4.0 }]
const terrain = (x, z) => .062 * x + .036 * z + .018 * Math.sin(x * 1.3 + z)
const close = (a, b, epsilon = 1e-5) => assert.ok(Math.abs(a - b) <= epsilon, `${a} differs from ${b}`)

function dispose(model) {
  for (const mesh of model.group.children) {
    mesh.geometry.dispose()
    mesh.material.dispose()
  }
}

function audit(model) {
  const { group, plan } = model
  assert.ok(group.children.length > 0)
  assert.equal(new Set(plan.parts.map(part => part.id)).size, plan.parts.length)
  for (const part of plan.parts) {
    assert.ok(part.id && part.role && part.material, 'semantic part fields')
    assert.ok(part.triangleCount > 0, part.id + ' emitted triangles')
    assert.ok(Number.isFinite(part.bounds.min.x) && part.bounds.min.x <= part.bounds.max.x, part.id)
    assert.ok(Number.isFinite(part.bounds.min.y) && part.bounds.min.y <= part.bounds.max.y, part.id)
    assert.ok(Number.isFinite(part.bounds.min.z) && part.bounds.min.z <= part.bounds.max.z, part.id)
  }
  const p = new Vector3(), a = new Vector3(), b = new Vector3(), n = new Vector3()
  let triangles = 0
  for (const mesh of group.children) {
    const { geometry, material } = mesh
    const { position, normal, color, uv } = geometry.attributes
    for (const attr of [position, normal, color, uv]) assert.ok(attr.array.every(Number.isFinite), mesh.name)
    let start = 0
    for (const part of plan.parts.filter(part => part.material === material.name)) {
      assert.equal(part.triangleStart, start, part.id + ' batch offset')
      start += part.triangleCount
    }
    assert.equal(geometry.index.count, start * 3, mesh.name + ' batch count')
    triangles += start
    for (let i = 0; i < geometry.index.count; i += 3) {
      const i0 = geometry.index.getX(i), i1 = geometry.index.getX(i + 1), i2 = geometry.index.getX(i + 2)
      p.fromBufferAttribute(position, i0)
      a.fromBufferAttribute(position, i1).sub(p)
      b.fromBufferAttribute(position, i2).sub(p)
      const face = a.clone().cross(b)
      assert.ok(face.lengthSq() > 1e-18, mesh.name + ' non-degenerate face')
      n.fromBufferAttribute(normal, i0)
        .add(new Vector3().fromBufferAttribute(normal, i1))
        .add(new Vector3().fromBufferAttribute(normal, i2))
      assert.ok(face.dot(n) > 0, mesh.name + ' winding and normals agree')
    }
  }
  for (const footing of plan.footings) {
    close(footing.position.y, terrain(footing.position.x, footing.position.z))
    const part = plan.parts.find(candidate => candidate.id === footing.id)
    assert.ok(part, footing.id + ' is a named footing')
    assert.ok(part.bounds.min.y <= footing.position.y - footing.embed + 1e-5)
    assert.ok(part.bounds.max.y >= footing.position.y - 1e-5)
  }
  return triangles
}

test('greenhouse profiles build frame, panels, and measured slope contacts', () => {
  for (const profile of ['gable', 'arched', 'tunnel']) {
    const model = buildGreenhouse('greenhouse', axis, { profile }, terrain)
    try {
      audit(model)
      const { greenhouse } = model.plan
      assert.equal(greenhouse.profile, profile)
      assert.equal(greenhouse.sections.length, greenhouse.bayCount + 1)
      assert.equal(model.plan.connectors.length, 2)
      assert.equal(model.plan.footings.length, (greenhouse.bayCount + 1) * 2 + 2)
      assert.ok(model.plan.surfaces.some(surface => surface.role === 'greenhouse-floor'))
      assert.ok(model.plan.parts.some(part => part.role === 'brace'))
      assert.ok(model.plan.parts.some(part => part.role === 'glass-pane' || part.role === 'film-sheet'))
      assert.equal(model.plan.greenhouse.floorSections.length, greenhouse.bayCount * 4)
      for (const point of model.plan.greenhouse.floorSections.flatMap(surface => surface.points))
        close(point.y, terrain(point.x, point.z))
      for (const section of greenhouse.sections) {
        for (const point of [section.leftGround, section.rightGround, section.crown, ...section.profile.map(p => p.point)]) {
          assert.ok([point.x, point.y, point.z].every(Number.isFinite))
        }
      }
      const posts = model.plan.parts.filter(part => part.role === 'frame-post')
      if (profile === 'gable') {
        const lengths = posts.map(part => part.to.y - part.from.y)
        assert.ok(Math.max(...lengths) - Math.min(...lengths) > .05, 'posts adapt to the slope')
      }
    } finally { dispose(model) }
  }
})

test('the entrance is clear, connects to the sloped floor, and can receive a leaf', () => {
  const open = buildGreenhouse('greenhouse', axis, { door: 'open', doorAt: 'end' }, terrain)
  const leaf = buildGreenhouse('greenhouse', axis, { door: 'leaf', doorAt: 'start' }, terrain)
  const none = buildGreenhouse('greenhouse', axis, { door: 'none' }, terrain)
  try {
    const opening = open.plan.greenhouse.door
    assert.equal(opening.end, 'end')
    close(opening.width, 1)
    assert.equal(opening.clearOpening.length, 4)
    assert.equal(opening.obstruction, null)
    close(open.plan.connectors.find(item => item.id === 'end').position.y,
      terrain(opening.threshold.x, opening.threshold.z) + .015)
    assert.ok(!open.plan.parts.some(part => part.role === 'door-leaf'))
    assert.ok(leaf.plan.parts.some(part => part.role === 'door-leaf'))
    assert.ok(leaf.plan.parts.some(part => part.role === 'door-jamb'))
    assert.ok(leaf.plan.greenhouse.door.obstruction.id)
    assert.ok(leaf.plan.greenhouse.door.obstruction.bounds.min.y < leaf.plan.greenhouse.door.obstruction.bounds.max.y)
    assert.equal(none.plan.greenhouse.door, null)
    assert.ok(none.plan.connectors.every(item => item.width === 0))
  } finally { dispose(open); dispose(leaf); dispose(none) }
})

test('glass and film use one translucent, double-sided batch without opaque shadows', () => {
  const glass = buildGreenhouse('greenhouse', axis, { profile: 'gable' }, terrain)
  const membrane = buildGreenhouse('greenhouse', axis, { profile: 'tunnel' }, terrain)
  const vent = buildGreenhouse('greenhouse', axis, { profile: 'arched', roofVents: true }, terrain)
  try {
    const glassMesh = glass.group.getObjectByName('glass')
    const filmMesh = membrane.group.getObjectByName('film')
    assert.ok(glassMesh.material.transparent && filmMesh.material.transparent)
    assert.equal(glassMesh.material.side, DoubleSide)
    assert.equal(filmMesh.material.side, DoubleSide)
    assert.equal(glassMesh.castShadow, false)
    assert.equal(filmMesh.castShadow, false)
    assert.ok(vent.plan.parts.some(part => part.role === 'roof-vent-leaf'))
    assert.equal(vent.plan.greenhouse.vents.length, 1)
    audit(vent)
  } finally { dispose(glass); dispose(membrane); dispose(vent) }
})

test('low detail preserves support and entrance layout while reducing arch geometry', () => {
  const full = buildGreenhouse('greenhouse', axis, { profile: 'tunnel', detail: 'full', seed: 33 }, terrain)
  const low = buildGreenhouse('greenhouse', axis, { profile: 'tunnel', detail: 'low', seed: 33 }, terrain)
  try {
    const fullTriangles = audit(full), lowTriangles = audit(low)
    assert.ok(lowTriangles < fullTriangles)
    assert.deepEqual(low.plan.footings, full.plan.footings)
    assert.deepEqual(low.plan.connectors, full.plan.connectors)
    assert.deepEqual(low.plan.greenhouse.sections, full.plan.greenhouse.sections)
  } finally { dispose(full); dispose(low) }
})

test('seeded pane tint is deterministic and bounded dimensions are enforced', () => {
  const a = buildGreenhouse('greenhouse', axis, { seed: 31 }, terrain)
  const b = buildGreenhouse('greenhouse', axis, { seed: 31 }, terrain)
  const c = buildGreenhouse('greenhouse', axis, { seed: 32 }, terrain)
  try {
    const color = model => [...model.group.getObjectByName('glass').geometry.attributes.color.array]
    assert.deepEqual(color(a), color(b))
    assert.notDeepEqual(color(a), color(c))
  } finally { dispose(a); dispose(b); dispose(c) }

  assert.throws(() => buildGreenhouse('greenhouse', [{ x: 0, z: 0 }, { x: 2, z: 0 }]), /3 and 20/)
  assert.throws(() => buildGreenhouse('greenhouse', axis, { profile: 'barrel' }), /profile/)
  assert.throws(() => buildGreenhouse('greenhouse', axis, { width: 11 }), /width/)
  assert.throws(() => buildGreenhouse('greenhouse', axis, { height: 2, eaveHeight: 1.8 }), /0.35/)
  assert.throws(() => buildGreenhouse('greenhouse', axis, { doorAt: 'middle' }), /doorAt/)
  assert.throws(() => buildGreenhouse('greenhouse', axis, { roofVents: true, profile: 'tunnel' }), /glazed/)
  assert.throws(() => buildGreenhouse('greenhouse', axis, {}, () => Number.NaN), /finite elevations/)
})
