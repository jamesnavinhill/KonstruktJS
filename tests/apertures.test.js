import test from 'node:test'
import assert from 'node:assert/strict'
import { Euler, Matrix4, Vector3 } from 'three'
import { buildStructure, describePlacement } from 'konstruktjs'
import { apertures } from '../src/apertures.js'
import { preparePath } from '../src/stone/path.js'

const bend = [{ x: -3, z: .2 }, { x: 0, z: 1.75 }, { x: 2, z: 1.35 }, { x: 5, z: 0 }]
const ground = (x, z) => 2.4 + .12 * x - .04 * z + .19 * Math.sin(x * 2 + z)
const pose = new Matrix4().makeRotationFromEuler(new Euler(.38, -.91, .27)).setPosition(-13, 4, 17)
const near = (actual, expected) => {
  assert.equal(Object.getPrototypeOf(actual), Object.prototype)
  assert.ok(new Vector3(actual.x, actual.y, actual.z).distanceTo(expected) < 1e-8, JSON.stringify(actual))
}

test('Arch threshold, spring and crown follow the surveyed curve and tilted local up', () => {
  const model = buildStructure('wall', bend, { height: 2.5, openingWidth: 1.52 }, ground)
  const { plan } = model
  const original = structuredClone(plan.opening)
  const path = preparePath(bend, plan.width)
  const p = path.at(path.length / 2), q = path.at(path.length / 2, 1)
  const at = y => new Vector3(p.x, y, p.z).applyMatrix4(pose)
  const [arch] = apertures(plan, pose)
  near(arch.position, at(ground(p.x, p.z)))
  near(arch.direction, new Vector3(q.x - p.x, 0, q.z - p.z).transformDirection(pose))
  near(arch.spring, at(original.springY))
  near(arch.crown, at(original.springY + original.width / 2))
  assert.equal(arch.center, path.length / 2)
  assert.equal(arch.crownY, original.crownY)
  assert.deepEqual(describePlacement(plan, pose).openings, [arch])
  assert.deepEqual(plan.opening, original)
  model.dispose()
})

test('Curved panel gates follow the actual chord, independent of leaf rotation', () => {
  const gate = { atM: 3.55235, widthM: 1.77111, leafMode: 'closed' }
  const closed = buildStructure('picket', bend, { openings: [gate] }, ground)
  const { from, to } = closed.plan.parts.find(p => p.role === 'gate-rail')
  const x = (from.x + to.x) / 2, z = (from.z + to.z) / 2
  const center = new Vector3(x, ground(x, z), z).applyMatrix4(pose)
  const normal = new Vector3(from.z - to.z, 0, to.x - from.x).transformDirection(pose)
  for (const leafMode of ['closed', 'open', 'none']) {
    const options = { openings: [{ ...gate, leafMode, swingDeg: -86 }] }
    const model = buildStructure('picket', bend, options, ground)
    const posts = model.plan.parts.filter(p=>p.role==='post')
    // A bend inside the opening must never create a third post between the jambs.
    assert.ok(posts.every(p=>Math.hypot(p.from.x-x,p.from.z-z)>.8))
    const [opening] = apertures(model.plan, pose)
    near(opening.position, center)
    near(opening.direction, normal)
    assert.equal(opening.leafMode, leafMode)
    assert.equal(opening.swingDeg, -86)
    assert.deepEqual(describePlacement(model.plan, pose).openings, [opening])
    model.dispose()
  }
  closed.dispose()
})

test('Every panel profile keeps each surveyed station before display rounding', () => {
  const path = [{ x: 0, z: 0 }, { x: 6, z: 8 }]
  const openings = [{ atM: 3.333456, widthM: 1.777321 }, { atM: 8.11249, widthM: 1.2 }]
  for (const kind of ['picket', 'pointed', 'privacy', 'ranch', 'rope', 'cross', 'horizontal']) {
    const model = buildStructure(kind, path, { openings }, ground)
    const result = apertures(model.plan, new Matrix4())
    assert.equal(result.length, 2)
    for (const [i, { atM }] of openings.entries()) {
      const x = .6 * atM, z = .8 * atM
      near(result[i].position, new Vector3(x, ground(x, z), z))
      near(result[i].direction, new Vector3(-.8, 0, .6))
      assert.equal(result[i].atM, Number(atM.toFixed(3)))
    }
    model.dispose()
  }
})
