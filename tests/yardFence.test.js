import test from 'node:test'
import assert from 'node:assert/strict'
import { Euler, Matrix4, Vector3 } from 'three'
import { buildStructure, describePlacement } from 'konstruktjs'
import { yardFence } from '../demo/yardFence.js'

const straight = [{x: -4, z: 0}, {x: 4, z: 0}]
const corner = [{x: -5, z: 0}, {x: 0, z: 0}, {x: 0, z: 4}]
const ring = [{x: -4, z: 0}, {x: 4, z: 0}, {x: 4, z: 4}, {x: -4, z: 4}, {x: -4, z: 0}]
const hill = (x, z) => .114 * x - .072 * z + .032 * Math.sin(x * 1.35)
const model = (points = straight, options = {}, heightAt = hill) =>
  buildStructure('yardFence', points, options, heightAt)
const part = (plan, id) => plan.parts.find(p => p.id === id)
const vec = ({x, y, z}) => new Vector3(x, y, z)
const close = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, a + ' versus ' + b)
const near = (a, b) => close(vec(a).distanceTo(vec(b)), 0)
const horizontal = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)

test('rails sit inside the gate stiles and the pins end inside their heads', () => {
  const { plan, dispose } = model(straight, { gate: 'double', style: 'picket', secondAngle: 90 })
  const members = role => plan.parts.filter(p => p.role === role)
  const pins = members('hinge-pin'), heads = members('hinge-head')
  assert.equal(heads.length, 4)
  for (const [i, pin] of pins.entries()) {
    assert.ok(pin.to.y > heads[i].from.y && pin.to.y < heads[i].to.y)
  }
  for (const leaf of plan.gates[0].leaves) {
    const stile = members('gate-stile').find(p => p.parent === leaf.id)
    const rails = members('gate-rail').filter(p => p.parent === leaf.id)
    assert.equal(rails.length, 2)
    for (const rail of rails) assert.ok(rail.depth < stile.depth)
  }
  dispose()
})

test('a hillside return has one upright corner post and two raked rails per bay', () => {
  for (const style of ['picket', 'stake', 'board']) {
    const {plan, dispose} = model(corner, {style})
    const joints = plan.posts.filter(p => p.x === 0 && p.z === 0)
    assert.equal(joints.length, 1)
    assert.equal(plan.bays.filter(b => b.from === joints[0].id || b.to === joints[0].id).length, 2)
    assert.equal(plan.posts.length, plan.bays.length + 1)
    assert.equal(plan.footings.length, plan.posts.length)
    for (const p of plan.posts) {
      const shaft = part(plan, p.id)
      close(horizontal(shaft.from, shaft.to), 0)
      assert.ok(p.footY <= p.groundY - .399)
      close(p.groundY, hill(p.x, p.z))
    }
    for (const bay of plan.bays) {
      assert.equal(bay.rails.length, 2)
      assert.ok(bay.members.length > 0)
      for (const id of bay.rails) {
        const rail = part(plan, id)
        close((rail.to.y - rail.from.y) / horizontal(rail.from, rail.to), bay.slope)
        assert.deepEqual(rail.supports, [bay.from, bay.to])
      }
      for (const id of bay.members) {
        const p = part(plan, id)
        assert.equal(p.role, style)
        assert.ok(p.from.y > hill(p.from.x, p.from.z))
      }
    }
    dispose()
  }
})

test('closed fences keep the seam single and place two jambs around a clear opening', () => {
  for (const gate of ['single', 'double']) {
    const {plan, dispose} = model(ring, {gate, gateWidth: 2.45})
    const opening = plan.gates[0]
    assert.ok(plan.closed)
    assert.equal(plan.posts.length, plan.bays.length + 1)
    assert.equal(new Set(plan.posts.map(p => p.x + '/' + p.z)).size, plan.posts.length)
    const [a, b] = plan.posts.filter(p => p.jamb)
    close(horizontal(a, b) - (a.size + b.size) / 2, opening.width)
    assert.equal(opening.leaves.length, gate === 'single' ? 1 : 2)
    assert.equal(opening.clearWidth, 0)
    assert.ok(opening.clearance > .04)
    assert.equal(plan.fasteners.length, opening.leaves.length * 2)
    dispose()
  }
})

test('a gate at either side of the loop seam leaves room for a 105 degree swing', () => {
  for (const gateAt of [0, 24]) for (const gateAngle of [-105, 105]) {
    const path = gateAngle > 0 ? ring : ring.slice().reverse()
    const {plan, dispose} = model(path, {gate: 'double', gateWidth: 2.8, gateAt, gateAngle})
    for (const leaf of plan.gates[0].leaves) {
      assert.ok(leaf.tip.x > -3.88 && leaf.tip.x < 3.88)
      assert.ok(leaf.tip.z > .12 && leaf.tip.z < 3.88)
    }
    dispose()
  }
})

test('the first and second leaves keep their own hinges while clearing the whole hillside swing', () => {
  const options = {gate: 'double', gateWidth: 2.8, gateAt: 3.5}
  const rest = model(straight, options)
  const shut = rest.plan.gates[0]
  close(shut.at, options.gateAt)
  const up = new Vector3(0, 1, 0)
  for (const [gateAngle, secondAngle] of [[105,-35],[-95,70],[0,-105],[90,90],[45,0]]) {
    const current = model(straight, {...options, gateAngle, secondAngle})
    const open = current.plan.gates[0]
    close(open.lift, shut.lift)
    assert.ok(open.clearance > .04)
    if (gateAngle === 90 && secondAngle === 90) assert.ok(open.clearWidth > 2.45)
    for (const [i, leaf] of open.leaves.entries()) {
      const fixed = shut.leaves[i]
      near(leaf.hinge, fixed.hinge)
      close(leaf.angle, i === 0 ? gateAngle : secondAngle)
      close(leaf.width, horizontal(leaf.hinge, leaf.tip))
      const yaw = leaf.angle * Math.PI / 180 * (i === 0 ? -1 : 1)
      const rotate = p => vec(p).sub(leaf.hinge).applyAxisAngle(up, yaw).add(leaf.hinge)
      near(rotate(fixed.tip), leaf.tip)
      for (const id of leaf.partIds) {
        const a = part(rest.plan, id), b = part(current.plan, id)
        assert.equal(b.parent, leaf.id)
        if (a.from) near(rotate(a.from), b.from)
        if (a.to) near(rotate(a.to), b.to)
      }
      const joints = current.plan.fasteners.filter(p => p.member === leaf.id)
      assert.equal(joints.length, 2)
      for (const joint of joints) {
        close(horizontal(joint.position, leaf.hinge), 0)
        for (const id of [joint.id, joint.support, joint.strap, joint.barrel, joint.neck, joint.bracket]) {
          assert.ok(part(current.plan, id))
        }
      }
    }
    current.dispose()
  }
  rest.dispose()
})

test('tilted placement transforms gate tips, hinge points and pin directions exactly once', () => {
  const {plan, dispose} = model(straight, {gate: 'double', gateAngle: 81, secondAngle: -35})
  const matrix = new Matrix4().makeRotationFromEuler(new Euler(.35, -.41, .18)).setPosition(7, 3, -15)
  const copy = structuredClone(plan)
  const site = describePlacement(plan, matrix)
  const opening = site.openings[0], source = plan.gates[0]
  const at = p => vec(p).applyMatrix4(matrix)
  near(opening.position, at(source.position))
  near(opening.direction, vec(source.direction).transformDirection(matrix))
  for (const [i, leaf] of opening.leaves.entries()) {
    near(leaf.hinge, at(source.leaves[i].hinge))
    near(leaf.tip, at(source.leaves[i].tip))
    assert.equal(leaf.angle, source.leaves[i].angle)
  }
  assert.equal(site.fasteners.length, 4)
  for (const [i, pin] of site.fasteners.entries()) {
    const original = plan.fasteners[i]
    near(pin.position, at(original.position))
    near(pin.direction, vec(original.direction).transformDirection(matrix))
    close(vec(pin.direction).length(), 1)
    assert.ok(Math.abs(pin.direction.y) < .99)
    const hinge = opening.leaves.find(leaf => leaf.id === pin.member).hinge
    close(vec(pin.position).sub(hinge).cross(pin.direction).length(), 0)
  }
  assert.deepEqual(plan, copy)
  dispose()
})

test('low detail removes small hardware without moving the jambs or changing the gate pose', () => {
  const options = Object.fromEntries(yardFence[0][4].map(field => [field.key, field.value]))
  const full = model(straight, options)
  const low = model(straight, {...options, detail: 'low'})
  assert.deepEqual(full.plan.posts, low.plan.posts)
  assert.ok(full.stats.triangles > low.stats.triangles && low.stats.batches <= 2)
  assert.ok(!low.plan.parts.some(p => p.role === 'strap-bolt'))
  assert.ok(full.plan.parts.some(p => p.role === 'strap-bolt'))
  for (const [i, leaf] of full.plan.gates[0].leaves.entries()) {
    near(leaf.hinge, low.plan.gates[0].leaves[i].hinge)
    near(leaf.tip, low.plan.gates[0].leaves[i].tip)
  }
  full.dispose()
  low.dispose()
})

test('rejects unusable opening widths, invalid angles and folded paths', () => {
  assert.throws(() => model([{x: 0, z: 0}, {x: 1.1, z: 0}], {gate: 'double', gateWidth: 2.8}), RangeError)
  assert.throws(() => model(straight, {gate: 'single', gateAngle: 125}), RangeError)
  assert.throws(() => model([...straight, {x: -3.9, z: .01}]), RangeError)
  assert.throws(() => model(straight, {gate: 'single', gateAt: 20}), RangeError)
})

const pen = Array.from({length: 65}, (_, i) => {
  const a = i * Math.PI / 32 + .4
  return {x: 5.2 * Math.sin(a), z: -5.2 * Math.cos(a)}
})

test('a painted round pen shares the seam post and rakes its boards with the slope', () => {
  const ground = (x, z) => .18 * x + .012 * Math.cos(z)
  for (const rows of [2, 3, 4]) {
    const options = {style: 'paddock', height: 1.38, bay: 2.4, rows}
    const {plan, dispose} = model(pen, options, ground)
    assert.ok(plan.closed)
    assert.equal(plan.posts.length, plan.bays.length)
    assert.equal(plan.bays.at(-1).to, plan.bays[0].from)
    assert.equal(new Set(plan.posts.map(p => p.x + '/' + p.z)).size, plan.posts.length)
    assert.ok(plan.posts.length >= 12 && plan.posts.length <= 18)
    assert.ok(plan.posts.every(p => Math.abs(Math.hypot(p.x, p.z) - 5.2) < .12))
    for (const bay of plan.bays) {
      assert.equal(bay.rails.length, rows)
      const board = part(plan, bay.members[0])
      assert.equal(board.role, 'kickboard')
      assert.ok(board.from.y - board.height / 2 > ground(board.from.x, board.from.z))
      for (const id of [...bay.rails, board.id]) {
        const rail = part(plan, id)
        assert.deepEqual(rail.supports, [bay.from, bay.to])
        close((rail.to.y - rail.from.y) / horizontal(rail.from, rail.to), bay.slope)
      }
    }
    dispose()
  }
  const open = model(straight, {style: 'paddock'})
  assert.ok(open.plan.bays.every(bay => bay.rails.length === 3 && !bay.members.length))
  open.dispose()
  for (const rows of [1, 2.5, 5]) assert.throws(() => model(straight, {style: 'paddock', rows}), RangeError)
})

test('paddock rails terminate on the two jambs of a braced gate at 0 and 90 degrees', () => {
  for (const gate of ['single', 'double']) {
    const options = {style: 'paddock', rows: 3, height: 1.38, bay: 2.4, gate, gateWidth: 2.15}
    const rest = model(pen, options, x => .18 * x)
    const raised = model(pen, {...options, gateAngle: 90}, x => .18 * x)
    const opening = raised.plan.gates[0]
    assert.equal(rest.plan.gates[0].clearWidth, 0)
    assert.ok(opening.clearWidth > 1.75)
    assert.ok(opening.clearance > .04 && rest.plan.gates[0].clearance > .04)
    assert.deepEqual(rest.plan.posts, raised.plan.posts)
    assert.equal(raised.plan.posts.length, raised.plan.bays.length + 1)
    for (const id of opening.posts) {
      assert.equal(raised.plan.bays.filter(b => b.to === id || b.from === id).length, 1)
    }
    for (const [i, leaf] of opening.leaves.entries()) {
      const parts = leaf.partIds.map(id => part(raised.plan, id))
      assert.equal(parts.filter(p => p.role === 'gate-brace').length, 2)
      assert.equal(parts.filter(p => p.role === 'gate-rail').length, 3)
      near(leaf.hinge, rest.plan.gates[0].leaves[i].hinge)
      close(horizontal(leaf.hinge, leaf.tip), leaf.width)
    }
    rest.dispose()
    raised.dispose()
  }
})

