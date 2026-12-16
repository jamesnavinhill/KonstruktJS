import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector2, Vector3 } from 'three'
import { buildStructure, createGateRig } from 'konstruktjs'

const line = [{x: -4.3, z: 0}, {x: 4.3, z: 0}]
const arc = Array.from({length: 111}, (_, i) => ({
  x: i / 10 - 5.5, z: 1.41 * Math.sin(i / 110 * Math.PI) + .014 * Math.cos(i * 5)
}))
const ring = Array.from({length: 81}, (_, i) => ({
  x: 5 * Math.cos(i * Math.PI / 40), z: 5 * Math.sin(i * Math.PI / 40)
}))
const terrain = slope => (x, z) => slope * x + .036 * z + .026 * Math.sin(x * 1.3)
const build = (points = line, options = {}, slope = 0) =>
  buildStructure('estateFence', points, options, terrain(slope))
const close = (x, y, eps = 1e-6) => assert.ok(Math.abs(x - y) < eps, x + ' versus ' + y)
const byId = plan => new Map(plan.parts.map(p => [p.id, p]))

function geometry(group) {
  const a = new Vector3(), b = new Vector3(), c = new Vector3()
  const u = new Vector2(), v = new Vector2(), w = new Vector2()
  for (const mesh of group.children) {
    const {index, attributes} = mesh.geometry
    const {position, normal, uv} = attributes
    for (const attr of Object.values(attributes)) assert.ok(attr.array.every(Number.isFinite))
    for (let i = 0; i < index.count; i += 3) {
      const j = index.array[i], k = index.array[i+1], l = index.array[i+2]
      a.fromBufferAttribute(position, j)
      b.fromBufferAttribute(position, k).sub(a)
      c.fromBufferAttribute(position, l).sub(a)
      const n = b.cross(c)
      assert.ok(n.lengthSq() > 1e-20, mesh.name + ' collapsed triangle')
      a.fromBufferAttribute(normal, j).add(c.fromBufferAttribute(normal, k)).add(c.fromBufferAttribute(normal, l))
      assert.ok(n.dot(a) > 0, mesh.name + ' flipped face')
      u.fromBufferAttribute(uv, j)
      v.fromBufferAttribute(uv, k).sub(u)
      w.fromBufferAttribute(uv, l).sub(u)
      assert.ok(Math.abs(v.cross(w)) > 1e-13, mesh.name + ' collapsed UVs')
    }
  }
}

test('masonry steps by true courses and bears below the lowest sampled soil', () => {
  for (const masonry of ['stone', 'brick']) for (const slope of [-.14, .18]) {
    const {plan, group, dispose} = build(line, {masonry}, slope)
    const parts = byId(plan), y = plan.bays[0].plinthTop
    assert.ok(new Set(plan.bays.map(b => b.plinthTop)).size > 1)
    for (const bay of plan.bays) {
      const levels = (bay.plinthTop - y) / plan.courseHeight
      close(levels, Math.round(levels))
      const pieces = plan.parts.filter(p => p.parent === bay.id)
      assert.equal(new Set(pieces.filter(p => p.course !== undefined).map(p => p.course)).size, bay.courses)
      const fill = pieces.find(p => p.role === 'plinth-core')
      assert.ok(fill.bounds.min.y < Math.min(terrain(slope)(fill.from.x, fill.from.z), terrain(slope)(fill.to.x, fill.to.z)))
      for (const id of bay.rails) {
        const rail = parts.get(id)
        close(rail.from.y, rail.to.y)
        assert.deepEqual(rail.supports, [bay.from, bay.to])
        for (const target of [bay.from, bay.to]) {
          const pier = parts.get(target)
          assert.ok(pier.bounds.max.y >= rail.from.y)
        }
      }
    }
    for (const p of plan.posts) {
      const shaft = parts.get(p.id)
      close(shaft.from.x, shaft.to.x)
      close(shaft.from.z, shaft.to.z)
      assert.ok(p.footY < p.groundY - .25)
    }
    geometry(group)
    dispose()
  }
})

test('broad curves retain the gesture and a closed run shares its last pier', () => {
  for (const points of [arc, ring]) {
    const {plan, group, dispose} = build(points, {gate: 'double'}, .18)
    assert.equal(plan.closed, points === ring)
    assert.ok(plan.anchors.length < points.length / 2)
    assert.equal(plan.posts.length, plan.bays.length + (plan.closed ? 1 : 2))
    assert.equal(plan.footings.length, plan.posts.length)
    assert.equal(byId(plan).size, plan.parts.length)
    const g = plan.gates[0]
    const [a, b] = g.posts.map(id => plan.posts.find(p => p.id === id))
    close(Math.hypot(a.x - b.x, a.z - b.z) - (a.size + b.size) / 2, g.width)
    assert.equal(g.clearWidth, 0)
    assert.ok(g.clearance > .035)
    assert.equal(plan.fasteners.length, 4)
    geometry(group)
    dispose()
  }
  assert.throws(() => build([...line, {x: -4, z: .01}]), RangeError)
  assert.throws(() => build(line, {style: 'unknown'}), RangeError)
  assert.throws(() => build(line, {masonry: 'unknown'}), RangeError)
  assert.throws(() => build(line, {finial: 'unknown'}), RangeError)
})

test('low detail preserves the layout of stone, brick and freestanding fences', () => {
  for (const [style, masonry, finial] of [
    ['scroll', 'stone', 'ball'], ['timber', 'brick', 'pyramid'], ['plain', 'none', 'flat']
  ]) {
    const options = {style, masonry, finial, gate: 'single', gateAngle: -80}
    const full = build(line, options, -.14), low = build(line, {...options, detail: 'low'}, -.14)
    assert.deepEqual(full.plan.posts, low.plan.posts)
    assert.deepEqual(full.plan.bays, low.plan.bays)
    assert.deepEqual(full.plan.gates[0].leaves[0].tip, low.plan.gates[0].leaves[0].tip)
    assert.ok(full.stats.batches <= 3 && full.stats.triangles > low.stats.triangles)
    assert.equal(full.plan.parts.some(p => p.material === 'stone'), masonry !== 'none')
    assert.equal(full.plan.parts.some(p => p.material === 'wood'), style === 'timber')
    assert.equal(full.plan.parts.some(p => p.role === 'scroll'), style === 'scroll')
    assert.ok(!low.plan.parts.some(p => p.role === 'scroll'))
    geometry(full.group)
    geometry(low.group)
    full.dispose()
    low.dispose()
  }
})

test('the handles and straps of an open pair clear both deep stone piers', () => {
  for (const gateWidth of [.9, 3.2]) {
    const {plan, group, dispose} = build(line, {gate: 'double', gateWidth, gateAngle: 105})
    const gate = plan.gates[0], parts = byId(plan)
    const mesh = group.getObjectByName('metal')
    const {index, attributes: {position}} = mesh.geometry
    for (const [i, leaf] of gate.leaves.entries()) {
      const pier = plan.posts.find(p => p.id === gate.posts[i])
      for (const id of leaf.partIds) {
        const member = parts.get(id)
        if (!['handle', 'latch-plate', 'keeper-plate', 'hinge-strap', 'strap-bolt'].includes(member.role)) continue
        const end = (member.triangleStart + member.triangleCount) * 3
        for (let j = member.triangleStart * 3; j < end; j++) {
          const a = index.array[j], b = index.array[j % 3 === 2 ? j - 2 : j + 1]
          for (let step = 0; step < 32; step++) {
            const t = step / 32
            const x = position.getX(a) * (1 - t) + position.getX(b) * t
            const z = position.getZ(a) * (1 - t) + position.getZ(b) * t
            assert.ok(Math.max(Math.abs(x - pier.x), Math.abs(z - pier.z)) > pier.size / 2, id)
          }
        }
      }
    }
    dispose()
  }
})

test('a moving crown matches a fresh build far from the origin', () => {
  const points = line.map(p => ({x: p.x + 63221, z: p.z - 44907}))
  const model = build(points, {gate: 'double'}, .18)
  const fresh = build(points, {gate: 'double', gateAngle: 104, secondAngle: -57}, .18)
  const rig = createGateRig(model)
  rig.setAngles(104, -57)
  rig.group.updateMatrixWorld(true)
  fresh.group.updateMatrixWorld(true)
  geometry(fresh.group)
  const gate = fresh.plan.gates[0], parts = byId(fresh.plan)
  const target = fresh.group.getObjectByName('metal')
  assert.ok(gate.clearance > .04)
  close(rig.clearWidth, gate.clearWidth)
  const a = new Vector3(), b = new Vector3()
  for (const [i, leaf] of gate.leaves.entries()) {
    const mesh = rig.leaves[i].group.getObjectByName('metal')
    close(a.copy(leaf.tip).distanceTo(rig.leaves[i].tip), 0)
    let offset = 0
    for (const id of leaf.partIds) {
      const part = parts.get(id)
      for (let j = 0; j < part.triangleCount * 3; j++) {
        a.fromBufferAttribute(mesh.geometry.attributes.position, mesh.geometry.index.array[offset++]).applyMatrix4(mesh.matrixWorld)
        b.fromBufferAttribute(target.geometry.attributes.position,
          target.geometry.index.array[part.triangleStart * 3 + j]).applyMatrix4(target.matrixWorld)
        assert.ok(a.distanceTo(b) < 2e-6, id)
      }
    }
  }
  rig.dispose()
  model.dispose()
  fresh.dispose()
})
