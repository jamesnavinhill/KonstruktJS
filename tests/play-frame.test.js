import assert from 'node:assert/strict'
import test from 'node:test'
import { Raycaster, Vector3 } from 'three'
import { buildPlayFrame } from '../src/workshop/play-frame.js'
import { axisLimits } from 'konstruktjs'
import { createWalkSurface } from '../src/terrain/walk.js'

const axis = [{ x: -1.8, z: 0 }, { x: 1.8, z: 0 }]
const ground = (x, z) => .04 * x + .025 * Math.sin(1.7 * x + z) + .018 * z
test('play-frame length controls match both extremes of each variant',()=>{
  assert.deepEqual(axisLimits('playFrame'),[2.4,6])
  for(const [mode,ends] of Object.entries({swing:[2.4,6],net:[1.8,8],arch:[2,12]})){
    assert.deepEqual(axisLimits('playFrame',{mode}),ends)
    for(const x of ends)dispose(buildPlayFrame('playFrame',[{x:0,z:0},{x,z:0}],{mode}))
  }
})
const near = (a, b, epsilon = 1e-5) => assert.ok(Math.abs(a - b) <= epsilon, `${a} != ${b}`)
const dispose = model => {
  for (const mesh of model.group.children) {
    mesh.geometry.dispose()
    for (const material of [mesh.material].flat()) material.dispose()
  }
}

function inspect(model) {
  assert.ok(model.group.children.length > 0)
  assert.equal(new Set(model.plan.parts.map(p => p.id)).size, model.plan.parts.length)
  for (const part of model.plan.parts) {
    assert.ok(part.triangleCount > 0, part.id)
    assert.ok(part.bounds.min.x <= part.bounds.max.x && part.bounds.min.y <= part.bounds.max.y
      && part.bounds.min.z <= part.bounds.max.z, part.id)
  }
  for (const mesh of model.group.children) {
    const { position, normal, color, uv } = mesh.geometry.attributes
    for (const attribute of [position, normal, color, uv]) {
      assert.equal(attribute.count, position.count)
      assert.ok(attribute.array.every(Number.isFinite))
    }
  }
}

test('one and two swing seats publish animated pivots, unit axes, angles and parent-linked parts', () => {
  const full = buildPlayFrame('playFrame', axis, { mode: 'swing', seatCount: 2, angle: 18 }, ground)
  const low = buildPlayFrame('playFrame', axis, { mode: 'swing', seatCount: 2, angle: 18, detail: 'low' }, ground)
  try {
    inspect(full)
    assert.equal(full.plan.playFrame.seats.length, 2)
    assert.deepEqual(low.plan.playFrame.seats, full.plan.playFrame.seats)
    assert.deepEqual(low.plan.connectors, full.plan.connectors)
    assert.deepEqual(low.plan.footings, full.plan.footings)
    assert.equal(full.plan.connectors.length, 2)
    assert.ok(full.plan.parts.some(p => p.role === 'swing-frame-leg'))
    assert.ok(full.plan.parts.some(p => p.role === 'top-beam'))
    for (const seat of full.plan.playFrame.seats) {
      near(Math.hypot(seat.axis.x, seat.axis.y, seat.axis.z), 1)
      near(seat.axis.x, 1)
      near(seat.axis.y, 0)
      near(seat.axis.z, 0)
      assert.equal(seat.angle, 18)
      assert.equal(seat.partIds.length, 5)
      for (const id of seat.partIds) {
        const part = full.plan.parts.find(p => p.id === id)
        assert.ok(part)
        assert.equal(part.parent, seat.id)
        assert.ok(['suspension-rope', 'swing-seat'].includes(part.role))
        if (part.role === 'suspension-rope') {
          const d = Math.hypot(part.to.x - part.from.x, part.to.y - part.from.y, part.to.z - part.from.z)
          near(d, seat.ropeSegmentLength)
        } else {
          near(Math.abs(part.to.x - part.from.x), seat.seatWidth)
          near(part.to.z, part.from.z)
        }
      }
    }
    assert.ok(full.group.children.reduce((n, m) => n + m.geometry.index.count, 0)
      > low.group.children.reduce((n, m) => n + m.geometry.index.count, 0))
  } finally { dispose(full); dispose(low) }
  const extreme = buildPlayFrame('playFrame', axis, { mode: 'swing', angle: 45 })
  try {
    const seat = extreme.plan.playFrame.seats[0]
    for (const id of seat.partIds) {
      const part = extreme.plan.parts.find(p => p.id === id)
      if (part.role === 'suspension-rope')
        near(Math.hypot(part.to.x - part.from.x, part.to.y - part.from.y, part.to.z - part.from.z), seat.ropeSegmentLength)
    }
  } finally { dispose(extreme) }
})

test('the net mode builds a surveyed A-frame series, rope floor and side net sections', () => {
  const model = buildPlayFrame('playFrame', [{ x: -2, z: 0 }, { x: 2, z: 0 }],
    { mode: 'net', width: 1.8, ropeSpacing: .22 }, ground)
  try {
    inspect(model)
    const roles = new Set(model.plan.parts.map(p => p.role))
    for (const role of ['net-frame-leg', 'net-frame-tie', 'net-rail',
      'net-warp', 'net-weft', 'side-net-vertical', 'side-net-horizontal'])
      assert.ok(roles.has(role), `missing ${role}`)
    assert.ok(!roles.has('net-header'), 'no overhead beam crosses the climbing lane')
    assert.ok(model.plan.footings.length >= 4)
    assert.equal(model.plan.connectors.length, 2)
    assert.deepEqual(model.plan.playFrame.seats, [])
    for (const foot of model.plan.footings)
      near(foot.position.y, ground(foot.position.x, foot.position.z))
    for (const leg of model.plan.parts.filter(p => p.role === 'net-frame-leg'))
      assert.ok(Math.abs(leg.from.z) >= model.plan.playFrame.width / 2 - .001
        && Math.abs(leg.to.z) >= model.plan.playFrame.width / 2 - .001)
    const flat = buildPlayFrame('playFrame', axis, { mode: 'net' }, () => 0)
    try {
      for (const section of flat.plan.playFrame.frames)
        near(section.rail.y - section.deck.y, flat.plan.playFrame.railHeight - flat.plan.playFrame.deckHeight)
    } finally { dispose(flat) }
  } finally { dispose(model) }
})

test('the arched ladder has two supported timber rails and walkable rungs over a sloped bank', () => {
  const model = buildPlayFrame('playFrame', axis, { mode: 'arch', archRise: 1.1 }, ground)
  try {
    inspect(model)
    assert.equal(model.plan.parts.filter(p => p.role === 'arch-rail').length, 2)
    assert.ok(model.plan.parts.filter(p => p.role === 'arch-rung').length >= 5)
    assert.equal(model.plan.footings.length, 4)
    assert.equal(model.plan.surfaces.length, model.plan.parts.filter(p => p.role === 'arch-rung').length)
    assert.ok(model.plan.surfaces.every(s => s.role === 'tread'))
    const walk = createWalkSurface(ground)
    walk.add('arch', model.plan)
    const tread = model.plan.surfaces[Math.floor(model.plan.surfaces.length / 2)]
    const p = tread.points.reduce((sum, q) => ({
      x: sum.x + q.x / 4, y: sum.y + q.y / 4, z: sum.z + q.z / 4
    }), { x: 0, y: 0, z: 0 })
    const hit = walk.sample(p.x, p.z)
    assert.equal(hit.id, 'arch')
    assert.equal(hit.role, 'tread')
    model.group.updateMatrixWorld(true)
    const ray = new Raycaster(new Vector3(p.x, p.y + 1, p.z), new Vector3(0, -1, 0))
    const actual = ray.intersectObject(model.group, true)[0]
    assert.ok(actual)
    near(actual.point.y, hit.floorY)
  } finally { dispose(model) }
})

test('each mode enforces its axis and dimension limits', () => {
  assert.throws(() => buildPlayFrame('playFrame', [{ x: 0, z: 0 }, { x: 2, z: 0 }], { mode: 'swing' }), /2.4/)
  assert.throws(() => buildPlayFrame('playFrame', [{ x: 0, z: 0 }, { x: 7, z: 0 }], { mode: 'swing' }), /6/)
  assert.throws(() => buildPlayFrame('playFrame', axis, { mode: 'swing', seatCount: 3 }), /one or two/)
  assert.throws(() => buildPlayFrame('playFrame', axis, { mode: 'swing', angle: 50 }), /angle/)
  assert.throws(() => buildPlayFrame('playFrame', axis, { mode: 'swing', topHeight: 1.8, ropeLength: 2.2 }), /ground/)
  assert.throws(() => buildPlayFrame('playFrame', axis, { mode: 'net', ropeSpacing: .1 }), /ropeSpacing/)
  assert.throws(() => buildPlayFrame('playFrame', axis, { mode: 'arch', rise: 2 }), /rise/)
  assert.throws(() => buildPlayFrame('playFrame', axis, { mode: 'unknown' }), /mode/)
  assert.throws(() => buildPlayFrame('playFrame', [...axis, { x: 0, z: 1 }]), /two points/)
  assert.throws(() => buildPlayFrame('playFrame', axis, {}, () => NaN), /heightAt/)
})
