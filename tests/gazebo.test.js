import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { buildGazebo } from '../src/workshop/gazebo.js'

const points = [{ x: 2.4, z: -1.7 }, { x: 2.4, z: -.7 }]
const terrain = (x, z) => .061 * x + .043 * z + .014 * Math.sin(x * 1.3 + z * .7)
const close = (a, b, epsilon = 1e-5) => assert.ok(Math.abs(a - b) <= epsilon, `${a} differs from ${b}`)

function dispose(model) {
  for (const mesh of model.group.children) {
    mesh.geometry.dispose()
    mesh.material.dispose()
  }
}

function audit(model) {
  const { group, plan } = model
  assert.ok(group.children.length >= 3)
  assert.deepEqual(new Set(group.children.map(mesh => mesh.name)), new Set(['stone', 'wood', 'roof']))
  assert.equal(new Set(plan.parts.map(part => part.id)).size, plan.parts.length)
  for (const part of plan.parts) {
    assert.ok(part.id && part.role && part.material, part.id)
    assert.ok(part.triangleCount > 0, part.id)
    for (const axis of ['x', 'y', 'z']) {
      assert.ok(Number.isFinite(part.bounds.min[axis]) && Number.isFinite(part.bounds.max[axis]), part.id)
      const surfaceOnly = ['deck-board', 'roof-peak-cap', 'roof-sheathing', 'roof-tile', 'roof-soffit'].includes(part.role)
      assert.ok(surfaceOnly ? part.bounds.min[axis] <= part.bounds.max[axis] : part.bounds.min[axis] < part.bounds.max[axis], part.id + ' bounds')
    }
  }
  const p = new Vector3(), a = new Vector3(), b = new Vector3(), n = new Vector3()
  for (const mesh of group.children) {
    const { position, normal, color, uv } = mesh.geometry.attributes
    for (const attribute of [position, normal, color, uv]) assert.ok(attribute.array.every(Number.isFinite), mesh.name)
    const index = mesh.geometry.index
    for (let i = 0; i < index.count; i += 3) {
      p.fromBufferAttribute(position, index.getX(i))
      a.fromBufferAttribute(position, index.getX(i + 1)).sub(p)
      b.fromBufferAttribute(position, index.getX(i + 2)).sub(p)
      const face = a.clone().cross(b)
      assert.ok(face.lengthSq() > 1e-18, mesh.name + ' non-degenerate face')
      n.fromBufferAttribute(normal, index.getX(i))
        .add(new Vector3().fromBufferAttribute(normal, index.getX(i + 1)))
        .add(new Vector3().fromBufferAttribute(normal, index.getX(i + 2)))
      assert.ok(face.dot(n) > 1e-10, mesh.name + ' winding and normals')
    }
  }
}

test('octagonal, square and hexagonal pavilions follow terrain and face their orientation handle', () => {
  for (const shape of ['octagon', 'square', 'hexagon']) {
    const model = buildGazebo('gazebo', points, { shape, roof: 'clay' }, terrain)
    try {
      audit(model)
      const plan = model.plan, pavilion = plan.gazebo
      const sides = shape === 'square' ? 4 : shape === 'hexagon' ? 6 : 8
      assert.equal(pavilion.sides, sides)
      assert.equal(pavilion.sections.length, sides)
      assert.equal(plan.footings.length, sides)
      assert.equal(pavilion.roofSections.length, sides)
      assert.equal(pavilion.steps.length, pavilion.entrance.stepCount)
      assert.ok(plan.parts.some(part => part.role === 'stone-course'))
      assert.ok(plan.parts.some(part => part.role === 'rafter'))
      assert.ok(plan.parts.some(part => part.role === 'roof-tile'))
      assert.ok(plan.parts.some(part => part.role === 'finial'))
      assert.ok(plan.parts.some(part => part.role === 'lattice'))
      assert.ok(plan.surfaces.some(surface => surface.role === 'deck'))
      assert.ok(plan.surfaces.some(surface => surface.role === 'step'))
      assert.equal(plan.connectors.length, 1)
      for (const footing of plan.footings) {
        close(footing.position.y, terrain(footing.position.x, footing.position.z))
        const part = plan.parts.find(candidate => candidate.id === footing.id)
        assert.ok(part && part.bounds.min.y <= footing.position.y - footing.embed + 1e-5)
      }
      const entrance = pavilion.entrance
      const center = pavilion.center
      const fromCenter = new Vector3(entrance.threshold.x - center.x, 0, entrance.threshold.z - center.z)
      const direction = new Vector3(entrance.direction.x, 0, entrance.direction.z)
      const lateral = new Vector3(-direction.z, 0, direction.x)
      assert.ok(fromCenter.dot(direction) > 0, shape + ' approach points outward')
      close(fromCenter.dot(lateral), 0)
      const jambMidpoint = new Vector3((entrance.leftJamb.x + entrance.rightJamb.x) / 2 - center.x, 0,
        (entrance.leftJamb.z + entrance.rightJamb.z) / 2 - center.z)
      close(jambMidpoint.dot(lateral), 0)
      for (const tread of pavilion.steps) {
        const treadMidpoint = tread.points.reduce((sum, p) => sum.add(new Vector3(p.x, 0, p.z)), new Vector3())
          .multiplyScalar(1 / tread.points.length).sub(new Vector3(center.x, 0, center.z))
        close(treadMidpoint.dot(lateral), 0)
        assert.ok(treadMidpoint.dot(direction) >= entrance.stairStartRadius - 1e-5)
      }
      close(entrance.corners[0].y, pavilion.deckY)
      close(entrance.corners[1].y, pavilion.deckY)
      close(entrance.leftJamb.y, pavilion.deckY)
      close(entrance.rightJamb.y, pavilion.deckY)
      close(pavilion.center.y, pavilion.deckY)
      close(entrance.clearHeight, pavilion.height - .15)
      close(plan.connectors[0].position.y, terrain(plan.connectors[0].position.x, plan.connectors[0].position.z) + .025)
      close(entrance.threshold.y, plan.connectors[0].position.y)
      close(entrance.stairStartRadius, pavilion.radius * Math.cos(Math.PI / sides))
      close(pavilion.steps[0].inner, entrance.stairStartRadius)
      close(pavilion.steps[0].topY, pavilion.deckY)
      for (let i = 0; i < pavilion.steps.length; i++) {
        const tread = pavilion.steps[i]
        assert.ok(tread.bottom.every(point => point.y <= terrain(point.x, point.z) - .059))
        if (i) {
          close(tread.inner, pavilion.steps[i - 1].outer)
          close(pavilion.steps[i - 1].topY - tread.topY, entrance.riser)
        }
      }
    } finally { dispose(model) }
  }
})

test('a water setback raises the deck and recomputes comfortable steps and threshold', () => {
  const model = buildGazebo('gazebo', points, { shape: 'square', steps: 2, freeboard: .42 }, terrain,
    { waterAt: () => 1.35 })
  try {
    const gazebo = model.plan.gazebo, entrance = gazebo.entrance
    assert.ok(gazebo.deckY >= 1.35 + .42 - 1e-5)
    assert.ok(entrance.stepCount > 2)
    assert.ok(entrance.riser <= .24 + 1e-6)
    close(entrance.threshold.y, terrain(entrance.threshold.x, entrance.threshold.z) + .025)
    close(model.plan.connectors[0].position.y, entrance.threshold.y)
    assert.equal(entrance.stepCount, gazebo.steps.length)
    audit(model)
  } finally { dispose(model) }
})

test('low detail keeps supports and walk surfaces while reducing roof and lattice parts', () => {
  const full = buildGazebo('gazebo', points, { detail: 'full', shape: 'hexagon' }, terrain)
  const low = buildGazebo('gazebo', points, { detail: 'low', shape: 'hexagon' }, terrain)
  try {
    audit(full); audit(low)
    assert.deepEqual(low.plan.footings, full.plan.footings)
    assert.deepEqual(low.plan.gazebo.sections, full.plan.gazebo.sections)
    assert.equal(low.plan.gazebo.steps.length, full.plan.gazebo.steps.length)
    assert.ok(full.plan.parts.filter(part => part.role === 'roof-tile').length > low.plan.parts.filter(part => part.role === 'roof-tile').length)
    assert.ok(full.plan.parts.filter(part => part.role === 'lattice').length > low.plan.parts.filter(part => part.role === 'lattice').length)
  } finally { dispose(full); dispose(low) }
})

test('gazebo dimensions, shape and surveyed inputs are bounded', () => {
  assert.throws(() => buildGazebo('rotunda', points), /kind/)
  assert.throws(() => buildGazebo('gazebo', [{ x: 0, z: 0 }]), /centre/)
  assert.throws(() => buildGazebo('gazebo', [{ x: 0, z: 0 }, { x: 0, z: 0 }]), /orientation handle/)
  assert.throws(() => buildGazebo('gazebo', points, { shape: 'round' }), /shape/)
  assert.throws(() => buildGazebo('gazebo', points, { radius: 5.2 }), /radius/)
  assert.throws(() => buildGazebo('gazebo', points, { roof: 'glass' }), /roof/)
  assert.throws(() => buildGazebo('gazebo', points, { infill: 'wire' }), /infill/)
  assert.throws(() => buildGazebo('gazebo', points, {}, () => Number.NaN), /finite local height/)
  assert.throws(() => buildGazebo('gazebo', points, {}, terrain, { water: () => Number.NaN }), /water/)
})
