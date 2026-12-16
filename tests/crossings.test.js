import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Vector3 } from 'three'
import { build } from '../src/crossings/index.js'
import { crossings } from '../demo/crossings.js'

const straight = [{ x: -4, z: 0 }, { x: 4, z: 0 }]
const arc = Array.from({ length: 81 }, (_, i) => ({
  x: i / 10 - 4, z: 1.14 * Math.sin(i * Math.PI / 80) + .008 * (i % 3)
}))
const ring = Array.from({ length: 49 }, (_, i) => ({
  x: 3 * Math.cos(i * Math.PI / 24), z: 3 * Math.sin(i * Math.PI / 24)
}))
const terrain = (x, z) => .08 * x + .19 * z + .04 * Math.sin(x + z)
const parts = (plan, role) => plan.parts.filter(p => p.role === role)
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-5, a + ' differs from ' + b)

function inspect({ plan, group }) {
  assert.ok(group.children.length > 0 && group.children.length <= 5)
  assert.equal(new Set(plan.parts.map(p => p.id)).size, plan.parts.length)
  for (const p of plan.parts) {
    for (const axis of ['x', 'y', 'z']) {
      const lo = p.bounds.min[axis], hi = p.bounds.max[axis]
      assert.ok(Number.isFinite(lo) && Number.isFinite(hi) && lo <= hi, p.id)
    }
  }
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), n = new Vector3()
  let triangles = 0
  for (const { material, geometry } of group.children) {
    const { position, normal, color, uv } = geometry.attributes
    for (const attr of [position, normal, color, uv]) {
      assert.equal(attr.count, position.count)
      assert.ok(attr.array.every(Number.isFinite))
    }
    const indices = geometry.index.array
    let expected = 0
    for (const p of plan.parts.filter(part => part.material === material.name)) {
      assert.equal(p.triangleStart, expected)
      assert.ok(p.triangleCount > 0)
      expected += p.triangleCount
    }
    assert.equal(indices.length, expected * 3)
    triangles += expected
    for (let j = 0; j < indices.length; j += 3) {
      const i = indices[j], k = indices[j + 1], l = indices[j + 2]
      a.fromBufferAttribute(position, i)
      b.fromBufferAttribute(position, k).sub(a)
      c.fromBufferAttribute(position, l).sub(a)
      b.cross(c)
      assert.ok(b.lengthSq() > 1e-18)
      for (let t = j; t < j + 3; t++) {
        n.fromBufferAttribute(normal, indices[t])
        if (Math.abs(n.lengthSq() - 1) > 1e-5 || b.dot(n) <= 0) assert.fail('Invalid normal on ' + material.name)
      }
      const area = (uv.getX(k) - uv.getX(i)) * (uv.getY(l) - uv.getY(i))
        - (uv.getY(k) - uv.getY(i)) * (uv.getX(l) - uv.getX(i))
      assert.ok(Math.abs(area) > 1e-11)
    }
    geometry.dispose()
    material.dispose()
  }
  for (const { id, position: p, embed } of plan.footings) {
    near(p.y, terrain(p.x, p.z))
    const part = plan.parts.find(q => q.id === id)
    assert.ok(part.bounds.min.y <= p.y - embed + 1e-5 && part.bounds.max.y >= p.y - 1e-5)
  }
  return { plan, triangles }
}

for (const [kind, , , , fields] of crossings) {
  test(kind + ' preserves its geometry contract at both quality levels', () => {
    const options = Object.fromEntries(fields.map(f => [f.key, f.value]))
    const full = inspect(build(kind, arc, options, terrain))
    const low = inspect(build(kind, arc, { ...options, detail: 'low' }, terrain))
    assert.ok(low.triangles < full.triangles * .5)
    assert.deepEqual(full.plan.anchors[0], arc[0])
    assert.deepEqual(full.plan.anchors.at(-1), arc.at(-1))
    assert.ok(full.plan.anchors.length < arc.length / 2)
    assert.deepEqual(low.plan.connectors, full.plan.connectors)
    assert.deepEqual(low.plan.footings, full.plan.footings)
    assert.throws(() => build(kind, [...straight, { x: -4, z: .1 }]), RangeError)
    assert.throws(() => build(kind, straight, { detail: 'unknown' }), /detail/)
  })
}

for (const kind of ['archBridge', 'suspensionBridge']) {
  test(kind + ' seats both end planks on author-specified world elevations', () => {
    const model = build(kind, straight, { startY: 1.4, endY: 2.2, width: 1.6 }, terrain)
    const overall = new Box3().setFromObject(model.group).getSize(new Vector3())
    assert.ok(overall.z <= 1.6 + (kind === 'archBridge' ? .05 : .38))
    const { plan } = inspect(model)
    assert.equal(plan.footings.length, 0)
    assert.equal(plan.connectors.length, 2)
    for (const [i, connector] of plan.connectors.entries()) {
      const y = i ? 2.2 : 1.4
      assert.equal(connector.id, i ? 'end' : 'start')
      near(connector.width, 1.6)
      near(connector.direction.x, i ? 1 : -1)
      near(connector.direction.y, 0)
      near(connector.direction.z, 0)
      near(connector.position.x, straight[i].x)
      near(connector.position.y, y)
      const board = plan.surfaces.at(i ? -1 : 0)
      for (const k of i ? [1, 2] : [0, 3]) near(board.points[k].y, y)
    }
    assert.equal(plan.surfaces.length, parts(plan, 'plank').length)
    assert.throws(() => build(kind, ring), /landings/)
  })
}

test('suspension portal posts stand proud of both beams on both faces', () => {
  for (const detail of ['full', 'low']) {
    for (const [path, socket] of [[straight, {}], [arc, { startY: 1.4, endY: 2.2 }]]) {
      const { group, plan } = build('suspensionBridge', path, { detail, ...socket }, terrain)
      const wood = group.getObjectByName('wood')
      const { attributes, index } = wood.geometry
      for (const [i, landing] of plan.connectors.entries()) {
        const extents = part => {
          let min = Infinity, max = -Infinity
          const v = new Vector3()
          for (let j = part.triangleStart * 3; j < (part.triangleStart + part.triangleCount) * 3; j++) {
            v.fromBufferAttribute(attributes.position, index.getX(j)).add(wood.position)
            const d = v.sub(landing.position).dot(landing.direction)
            min = Math.min(min, d)
            max = Math.max(max, d)
          }
          return [min, max]
        }
        for (const role of ['lintel', 'landing-beam']) {
          const beam = parts(plan, role)[i]
          const [front, back] = extents(beam)
          for (const post of parts(plan, 'tower').slice(2 * i, 2 * i + 2)) {
            const [a, b] = extents(post)
            near(front - a, .015)
            near(b - back, .015)
            assert.ok(beam.from.y > post.from.y && beam.from.y < post.to.y)
          }
        }
      }
      inspect({ plan, group })
    }
  }
})

test('the arch end grain steps back under the landing boards', () => {
  const { plan } = inspect(build('archBridge', straight, {}, terrain))
  for (const [i, rib] of parts(plan, 'arch-rib').entries()) {
    const trim = parts(plan, 'lamination')[i]
    for (const [key, side] of [['from', 0], ['to', 1]]) {
      const direction = side ? -1 : 1
      near((rib[key].x - straight[side].x) * direction, .012)
      near((trim[key].x - rib[key].x) * direction, .012)
    }
  }
})

test('suspension hangers attach to a main cable node and a transverse bearer', () => {
  const { plan } = inspect(build('suspensionBridge', arc, { sag: .7 }, terrain))
  const hangers = parts(plan, 'hanger'), bearers = parts(plan, 'bearer')
  assert.equal(hangers.length, bearers.length * 2)
  assert.ok(hangers.length > 0)
  const shoes = parts(plan, 'hanger-shoe')
  assert.equal(shoes.length, hangers.length)
  for (const [i, h] of hangers.entries()) {
    const cable = plan.parts.find(p => p.id === h.cable)
    assert.ok(cable.axis.some(p => p.x === h.from.x && p.y === h.from.y && p.z === h.from.z))
    near(h.from.x, h.to.x)
    near(h.from.z, h.to.z)
    near(h.to.y - shoes[i].from.y, .008)
    assert.ok(h.to.y < shoes[i].to.y)
    const b = bearers.find(p => p.station === h.station)
    assert.ok(b.bounds.min.y <= h.to.y + .02 && b.bounds.max.y >= h.to.y)
  }
})

test('the nautical railing seats every line on a wrapped post and closes without a second seam post', () => {
  const { plan } = inspect(build('ropeRail', ring, { rows: 3 }, terrain))
  const posts = parts(plan, 'post')
  assert.equal(plan.closed, true)
  assert.equal(parts(plan, 'post-wrap').length, posts.length * 3)
  assert.equal(parts(plan, 'rope-tail').length, 0)
  assert.ok(parts(plan, 'net-cord').length > posts.length)
  for (const line of parts(plan, 'rail-rope')) {
    assert.deepEqual(line.from, plan.parts.find(p => p.id === line.startWrap).to)
    assert.deepEqual(line.to, plan.parts.find(p => p.id === line.endWrap).from)
  }
  const open = inspect(build('ropeRail', straight, { infill: 'rails' }, terrain)).plan
  assert.equal(parts(open, 'net-cord').length, 0)
  assert.equal(parts(open, 'rope-tail').length, 4)
})

test('stumps clear uneven ground and leave space around both ends of a loop', () => {
  const { plan } = inspect(build('steppingLogs', ring, { diameter: .59, spacing: .31, scatter: 1 }, terrain))
  assert.equal(plan.closed, true)
  assert.equal(plan.surfaces.length, plan.steps.length)
  for (const [i, step] of plan.steps.entries()) {
    const other = plan.steps[(i + 1) % plan.steps.length]
    const distance = Math.hypot(step.position.x - other.position.x, step.position.z - other.position.z)
    assert.ok(distance > (step.diameter + other.diameter) / 2)
    for (const p of plan.surfaces[i].points) {
      near(p.y, step.position.y)
      assert.ok(p.y > terrain(p.x, p.z))
    }
  }
})
