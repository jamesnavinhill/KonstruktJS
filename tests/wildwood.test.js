import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector2, Vector3 } from 'three'
import { build } from '../src/wildwood/index.js'
import { wildwood } from '../demo/wildwood.js'

const walk = Array.from({length: 61}, (_, i) => ({
  x: i / 10 - 3, z: .62 * Math.sin(Math.PI * i / 60) + .008 * Math.cos(i * 5)
}))
const flat = [{x: 0, z: 0}, {x: 5.8, z: 0}]
const circle = Array.from({length: 49}, (_, i) => ({
  x: 2.8 * Math.cos(Math.PI * i / 24), z: 2.8 * Math.sin(Math.PI * i / 24)
}))
const hill = (x, z) => .13 * x - .09 * z + .08 * Math.sin(1.7 * x)
const triangleCount = group => group.children.reduce((sum, mesh) => sum + mesh.geometry.index.count / 3, 0)
const roles = (p, role) => p.parts.filter(part => part.role === role)

function audit(group) {
  assert.ok(group.children.length > 0 && group.children.length <= 5)
  const a = new Vector3(), b = new Vector3(), c = new Vector3()
  const u = new Vector2(), v = new Vector2(), w = new Vector2()
  for (const mesh of group.children) {
    const { attributes, index } = mesh.geometry
    const { position, normal, uv, color } = attributes
    for (const attribute of [position, normal, uv, color]) {
      assert.equal(attribute.count, position.count)
      assert.ok(attribute.array.every(Number.isFinite))
    }
    const ids = index.array
    for (let i = 0; i < ids.length; i += 3) {
      const j = ids[i], k = ids[i + 1], l = ids[i + 2]
      a.fromBufferAttribute(position, j)
      b.fromBufferAttribute(position, k).sub(a)
      c.fromBufferAttribute(position, l).sub(a)
      const n = b.cross(c)
      assert.ok(n.lengthSq() > 1e-22, mesh.name + ' collapsed triangle')
      a.fromBufferAttribute(normal, j).add(c.fromBufferAttribute(normal, k)).add(c.fromBufferAttribute(normal, l))
      assert.ok(n.dot(a) > 0, mesh.name + ' flipped face')
      u.fromBufferAttribute(uv, j)
      v.fromBufferAttribute(uv, k).sub(u)
      w.fromBufferAttribute(uv, l).sub(u)
      assert.ok(Math.abs(v.cross(w)) > 1e-13, mesh.name + ' collapsed UVs')
    }
  }
}

test('each Wildwood assembly is seeded, bounded and cheaper at low detail', () => {
  for (const [kind] of wildwood) {
    const {plan, group} = build(kind, walk, {}, hill)
    const low = build(kind, walk, {detail: 'low'}, hill)
    const replay = build(kind, walk, {detail: 'low'}, hill)
    assert.deepEqual(low.group.children[0].geometry.attributes.position.array,
      replay.group.children[0].geometry.attributes.position.array)
    assert.ok(triangleCount(low.group) < triangleCount(group))
    assert.deepEqual(plan.anchors, low.plan.anchors)
    assert.ok(plan.anchors.length < walk.length && !plan.closed)
    const ids = new Set(plan.parts.map(p => p.id))
    assert.equal(ids.size, plan.parts.length)
    for (const part of plan.parts) {
      assert.ok(part.role && part.id && part.material)
      assert.ok(part.triangleCount > 0)
      for (const axis of ['x', 'y', 'z']) assert.ok(part.bounds.min[axis] <= part.bounds.max[axis])
      if (part.seat) {
        const s = part.seat
        assert.equal(s.groundY, hill(s.x, s.z))
        assert.ok(s.minimumY - s.footY >= s.embedM - 1e-8)
      }
    }
    audit(group)
    audit(low.group)
  }
})

test('dead wood settles on the ground or an earlier stem and retains its two distinct profiles', () => {
  const dense = build('deadHedge', flat)
  const open = build('deadHedge', flat, {style: 'prunings'})
  assert.ok(dense.plan.branchCount > 2 * open.plan.branchCount)
  assert.ok(dense.plan.frames.every(frame => frame.posts.length === 2))
  assert.ok(roles(dense.plan, 'stake').every(p => p.material === 'wood'))
  assert.ok(roles(open.plan, 'stake').every(p => p.material === 'metal'))
  assert.ok(roles(dense.plan, 'fork').length > roles(dense.plan, 'branch').length)
  for (const {plan} of [dense, open]) {
    const bearings = new Map(plan.contacts.filter(c => c.type === 'bearing').map(c => [c.member, c]))
    for (const p of roles(plan, 'branch')) {
      const seat = bearings.get(p.id)
      assert.ok(seat && Math.abs(seat.gap) < 1e-6)
      assert.ok(p.startRadius > p.endRadius)
      if (seat.support !== 'ground') assert.ok(+seat.support.split('-')[1] < +p.id.split('-')[1])
    }
  }
  const ends = roles(dense.plan, 'branch').flatMap(p => [p.from, p.to]).filter(p => p.x < .1 || p.x > 5.7)
  assert.ok(ends.length > 0 && ends.every(p => p.y < .45))
})

test('closed wattle alternates at every support including the seam', () => {
  const {plan} = build('wattle', circle, {detail: 'low'}, hill)
  assert.ok(plan.closed)
  assert.equal(plan.bays % 2, 0)
  assert.equal(roles(plan, 'post').length, plan.bays)
  const contacts = plan.contacts.filter(c => c.type === 'weave')
  assert.equal(contacts.length, plan.rows * plan.bays)
  for (let i = 0; i < contacts.length; i++) {
    const previous = i % plan.bays ? i - 1 : i + plan.bays - 1
    assert.equal(contacts[i].side, -contacts[previous].side)
    if (i >= plan.bays) assert.equal(contacts[i].side, -contacts[i - plan.bays].side)
    assert.ok(Math.abs(contacts[i].gap + .0015) < 1e-6)
  }
})

test('framed hurdles step up a slope on shared posts', () => {
  const {plan} = build('hurdle', flat, {}, hill)
  assert.equal(roles(plan, 'post').length, plan.panels.length + 1)
  assert.ok(plan.panels.at(-1).top > plan.panels[0].top)
  for (const rail of roles(plan, 'rail')) assert.equal(rail.from.y, rail.to.y)
  for (let i = 1; i < plan.panels.length; i++) assert.equal(plan.panels[i].left, plan.panels[i - 1].right)
})

test('willow guides reconstruct every rooted node with sprouts on or off', () => {
  const live = build('livingWillow', walk, {}, hill)
  const bare = build('livingWillow', walk, {sprouts: false, detail: 'low'}, hill)
  assert.deepEqual(live.plan.guides, bare.plan.guides)
  assert.ok(live.group.getObjectByName('foliage') && !bare.group.getObjectByName('foliage'))
  assert.ok(live.plan.contacts.some(c => c.type === 'crossing'))
  assert.ok(live.plan.contacts.filter(c => c.type === 'crossing').every(c => c.gap <= 0 && c.gap > -.002))
  for (const guide of live.plan.guides) {
    const [ox, oy, oz] = guide.origin, [nx, , nz] = guide.normal
    assert.ok(Math.abs(oy - hill(ox, oz)) < 1e-6)
    for (let i = 0; i < guide.points.length; i++) {
      const [x, y] = guide.path[i], depth = guide.depth[i], p = guide.points[i]
      assert.ok(Math.hypot(p.x - ox - nz * x - nx * depth, p.y - oy - y, p.z - oz + nx * x - nz * depth) < 1e-7)
    }
  }
})

test('each fascine layer has closed lashings and grounded pins', () => {
  const {plan} = build('fascine', walk, {layers: 3}, hill)
  assert.equal(plan.bundles.length, 3)
  for (const bundle of plan.bundles) assert.equal(bundle.ties.length, 2 * plan.tieStations.length)
  for (const tie of roles(plan, 'tie')) assert.ok(new Vector3().subVectors(tie.from, tie.to).length() < 1e-7)
  assert.ok(roles(plan, 'pin').every(p => p.from.y < hill(p.from.x, p.from.z)))
})

test('invalid inputs never turn into self-overlapping brush or degenerate rods', () => {
  for (const [kind] of wildwood) {
    assert.throws(() => build(kind, [...flat, {x: .1, z: .02}]), RangeError)
    assert.throws(() => build(kind, flat, {detail: 'other'}), RangeError)
    assert.throws(() => build(kind, flat, {}, () => NaN), /heightAt/)
  }
  assert.throws(() => build('fascine', flat, {layers: 1.5}), RangeError)
  assert.throws(() => build('deadHedge', flat, {stakes: 'other'}), RangeError)
})

