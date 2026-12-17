import test from 'node:test'
import assert from 'node:assert/strict'
import { Raycaster, Vector3 } from 'three'
import { buildRevetment } from '../src/crossings/revetment.js'

const line = [{ x: -4, z: 0 }, { x: 4, z: 0 }]
const parts = (plan, role) => plan.parts.filter(part => part.role === role)
const close = (a, b, epsilon = 1e-5) => assert.ok(Math.abs(a - b) <= epsilon, `${a} != ${b}`)

function inspect(model) {
  const { group, plan } = model
  assert.ok(group.children.length > 0 && group.children.length <= 2)
  assert.equal(new Set(plan.parts.map(part => part.id)).size, plan.parts.length)
  assert.equal(plan.guides.length, 1)
  assert.equal(plan.guides[0].id, 'copingEdge')
  assert.equal(plan.connectors.length, 2)
  assert.equal(plan.footings.length, parts(plan, 'pile').length)
  for (const part of plan.parts) {
    for (const axis of ['x', 'y', 'z']) {
      assert.ok(Number.isFinite(part.bounds.min[axis]) && Number.isFinite(part.bounds.max[axis]))
      assert.ok(part.bounds.min[axis] <= part.bounds.max[axis])
    }
    assert.ok(part.triangleCount > 0, part.id)
  }
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), normal = new Vector3()
  let triangles = 0
  for (const mesh of group.children) {
    const position = mesh.geometry.attributes.position
    const n = mesh.geometry.attributes.normal
    for (const attribute of Object.values(mesh.geometry.attributes)) {
      assert.equal(attribute.count, position.count)
      assert.ok(attribute.array.every(Number.isFinite))
    }
    const index = mesh.geometry.index.array
    triangles += index.length / 3
    for (let i = 0; i < index.length; i += 3) {
      a.fromBufferAttribute(position, index[i])
      b.fromBufferAttribute(position, index[i + 1]).sub(a)
      c.fromBufferAttribute(position, index[i + 2]).sub(a)
      const face = b.clone().cross(c)
      assert.ok(face.lengthSq() > 1e-18, `${mesh.name} contains a degenerate triangle`)
      for (let j = 0; j < 3; j++) {
        normal.fromBufferAttribute(n, index[i + j])
        close(normal.lengthSq(), 1, 1e-5)
        assert.ok(face.dot(normal) > 0, `${mesh.name} has an opposing normal`)
      }
    }
  }
  return { ...model, triangles }
}

test('default revetment compiles a batched quay edge with explicit bearing parts', () => {
  const { plan } = inspect(buildRevetment('revetment', line))
  assert.equal(plan.kind, 'revetment')
  assert.equal(plan.length, 8)
  assert.equal(plan.closed, false)
  assert.equal(parts(plan, 'pile').length, 7)
  assert.equal(parts(plan, 'cap').length, 1)
  assert.equal(parts(plan, 'wale').length, 2)
  assert.ok(parts(plan, 'lagging').length >= 35)
  assert.equal(parts(plan, 'bolt').length, 14)
  assert.equal(plan.profile.height, 1.15)
  assert.equal(plan.profile.waterSide, 'right')
  assert.equal(plan.profile.pileShape, 'round')
  assert.ok(plan.guides[0].points.every(point => Math.abs(point.y - 1.15) < 1e-8))
  assert.deepEqual(plan.anchors[0], line[0])
  assert.deepEqual(plan.anchors.at(-1), line.at(-1))
})

test('right and left channel sides follow the library normal convention', () => {
  const right = buildRevetment('revetment', line, { detail: 'low' }).plan
  const left = buildRevetment('revetment', line, { detail: 'low', waterSide: 'left' }).plan
  close(right.footings[0].position.z, .12)
  close(left.footings[0].position.z, -.12)
  close(right.footings.at(-1).position.z, .12)
  close(left.footings.at(-1).position.z, -.12)
  assert.equal(right.parts.some(part => part.role === 'bolt'), false)
})

test('pile footings follow the surveyed bed under both signed along-bank grades', () => {
  for (const slope of [.18, -.18]) {
    const heightAt = (x, z) => slope * x + .04 * z
    const { plan } = inspect(buildRevetment('revetment', line, { detail: 'low' }, heightAt))
    for (const footing of plan.footings) {
      close(footing.position.y, heightAt(footing.position.x, footing.position.z))
      const pile = plan.parts.find(part => part.id === footing.id)
      close(pile.bounds.min.y, footing.position.y - footing.embed)
    }
    assert.ok(parts(plan, 'cap').every(part => Math.abs(part.from.y - part.to.y) > 0.1))
  }
})

test('water raises a relative coping line while each footing remains on earth', () => {
  const waterAt = (x, z) => z > 0 ? 1.4 : null
  const terrain = { water: waterAt }
  const { plan } = inspect(buildRevetment('revetment', line, { detail: 'low' }, () => 0, terrain))
  assert.ok(plan.guides[0].points.every(point => point.y >= 1.55 - 1e-6))
  assert.ok(plan.footings.every(footing => footing.position.y === 0 && footing.waterY === 1.4))
  assert.throws(() => buildRevetment('revetment', line, { topY: 1.5 }, () => 0, terrain), /freeboard/)
})

test('full and low detail preserve construction IDs and footing data', () => {
  const full = inspect(buildRevetment('revetment', line, { seed: 91 }))
  const low = inspect(buildRevetment('revetment', line, { seed: 91, detail: 'low' }))
  const coreIds = plan => plan.parts.filter(part => part.role !== 'bolt').map(part => part.id)
  assert.deepEqual(coreIds(low.plan), coreIds(full.plan))
  assert.deepEqual(low.plan.footings, full.plan.footings)
  assert.deepEqual(low.plan.guides, full.plan.guides)
  assert.deepEqual(low.plan.connectors, full.plan.connectors)
  assert.ok(parts(low.plan, 'bolt').length === 0)
  assert.ok(low.triangles < full.triangles)
})

test('lagging faces are raycast-visible from the surveyed water side on both banks', () => {
  for (const waterSide of ['right', 'left']) {
    const side = waterSide === 'right' ? 1 : -1
    const { group, plan } = buildRevetment('revetment', line, { waterSide, detail: 'low' })
    group.updateMatrixWorld(true)
    const raycaster = new Raycaster(
      new Vector3(.6, .5, side * 2), new Vector3(0, 0, -side)
    )
    const hit = raycaster.intersectObjects(group.children, false)[0]
    assert.ok(hit, `${waterSide} face was not raycast-visible`)
    const part = plan.parts.find(candidate => candidate.material === hit.object.material.name
      && hit.faceIndex >= candidate.triangleStart
      && hit.faceIndex < candidate.triangleStart + candidate.triangleCount)
    assert.equal(part?.role, 'lagging', `${waterSide} ray hit ${part?.role ?? 'no named part'}`)
  }
})

test('seeded timber coloration is repeatable and changes with the seed', () => {
  const first = buildRevetment('revetment', line, { seed: 12 })
  const repeat = buildRevetment('revetment', line, { seed: 12 })
  const other = buildRevetment('revetment', line, { seed: 13 })
  const colors = model => model.group.children.flatMap(mesh => Array.from(mesh.geometry.attributes.color.array))
  assert.deepEqual(colors(first), colors(repeat))
  assert.notDeepEqual(colors(first), colors(other))
})

test('broad curved banks retain valid members and finite contact geometry', () => {
  const arc = Array.from({ length: 41 }, (_, i) => ({
    x: i * .2 - 4, z: .65 * Math.sin(i * Math.PI / 40) + .002 * (i % 3)
  }))
  const heightAt = (x, z) => .06 * x + .035 * z
  const { plan } = inspect(buildRevetment('revetment', arc, { bay: 1.4 }, heightAt))
  assert.ok(plan.anchors.length < arc.length / 2)
  assert.ok(parts(plan, 'pile').length >= 6)
  assert.ok(parts(plan, 'lagging').every(part => part.stationEnd > part.stationStart))
})

test('a steep bank cannot invert the driven pile on the wet side', () => {
  const cliff = (x,z) => z > .08 ? 1.7 : 0
  assert.throws(()=>buildRevetment('revetment',line,{},cliff),/ground reaches the cap/)
})

test('invalid kinds, dimensions, and ambiguous top elevations are rejected', () => {
  assert.throws(() => buildRevetment('other', line), /kind/)
  assert.throws(() => buildRevetment('revetment', line, null), /options/)
  assert.throws(() => buildRevetment('revetment', line, { height: .4 }), /height/)
  assert.throws(() => buildRevetment('revetment', line, { bay: 2.5 }), /bay/)
  assert.throws(() => buildRevetment('revetment', line, { embedDepth: 2.1 }), /embedDepth/)
  assert.throws(() => buildRevetment('revetment', line, { freeboard: -.1 }), /freeboard/)
  assert.throws(() => buildRevetment('revetment', line, { height: 1, topY: 1 }), /either/)
  assert.throws(() => buildRevetment('revetment', line, { waterSide: 'north' }), /waterSide/)
  assert.throws(() => buildRevetment('revetment', line, { pileShape: 'hex' }), /pileShape/)
  assert.throws(() => buildRevetment('revetment', line, { detail: 'medium' }), /detail/)
})
