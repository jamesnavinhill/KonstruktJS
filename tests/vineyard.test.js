import test from 'node:test'
import assert from 'node:assert/strict'
import { Raycaster, Vector3 } from 'three'
import { buildStructure } from 'konstruktjs'

const xz = (x, z) => ({ x, z })
const line = [xz(-4.65, 0), xz(4.65, 0)]
const field = (x, z) => .13 * x - .38 * z + .032 * Math.sin(x * 2.71 + .42 * z)
const bend = Array.from({ length: 71 }, (_, i) => {
  const u = i / 35 - 1
  return xz(4.6 * u, 1.1 * u * u + .007 * Math.sin(i * 1.83))
})
const circle = Array.from({ length: 61 }, (_, i) =>
  xz(3.2 * Math.cos(i * Math.PI / 30), 3.2 * Math.sin(i * Math.PI / 30)))
const vec = ({ x, y, z }) => new Vector3(x, y, z)
const close = (u, v, margin = 1e-6) => assert.ok(Math.abs(u - v) < margin, u + ' versus ' + v)
const down = new Vector3(0, -1, 0)
const up = new Vector3(0, 1, 0)

function first(model, origin, axis) {
  const mesh = model.group.getObjectByName('stone')
  const [hit] = new Raycaster(origin, axis).intersectObject(mesh)
  if (!hit) return
  const part = model.plan.parts.find(p => p.material === 'stone' && hit.faceIndex >= p.triangleStart &&
    hit.faceIndex < p.triangleStart + p.triangleCount)
  return { ...hit, part }
}

test('Both faces and projecting toes reach their own hillside levels, with horizontal coping seats', () => {
  for (const points of [line, bend, circle]) {
    const model = buildStructure('vineyardWall', points, {}, field)
    const { plan } = model
    assert.equal(plan.closed, points === circle)
    assert.equal(plan.buttresses.length, plan.sections.length + (plan.closed ? 0 : 1))
    assert.ok(new Set(plan.sections.map(s => s.topY)).size > 1)
    for (const [i,buttress] of plan.buttresses.entries()) {
      const adjacent = plan.closed
        ? [plan.sections[(i + plan.sections.length - 1) % plan.sections.length], plan.sections[i]]
        : [plan.sections[i - 1], plan.sections[i]].filter(Boolean)
      assert.ok(buttress.baseY <= Math.min(...adjacent.map(s => s.baseY)) - .0349)
    }
    for (const s of plan.sections) for (const face of [s.left, s.right]) {
      assert.ok(s.baseY < face.groundMin)
      for (const p of face.samples) {
        close(p.groundY, field(p.x, p.z))
        close(p.exposedHeight, s.topY - p.groundY)
      }
    }
    for (const { position: p, embed } of plan.footings) {
      close(p.y, field(p.x, p.z))
      assert.ok(embed > .08)
    }
    assert.equal(plan.crowns.length, plan.parts.filter(p => p.role === 'coping').length)
    for (const [i, crown] of plan.crowns.entries()) {
      const { from, to, width } = crown
      close(width, plan.width + .09)
      assert.equal(from.y, to.y)
      const next = plan.crowns[i + 1] ?? (plan.closed ? plan.crowns[0] : null)
      if (next) {
        assert.equal(to.x, next.from.x)
        assert.equal(to.z, next.from.z)
      }
      const p = vec(from).lerp(vec(to), .5)
      const hit = first(model, p.addScaledVector(up, .055), down)
      assert.equal(hit.part.role, 'coping')
      close(hit.point.y, from.y)
    }
    model.dispose()
  }
})

test('Blind arches have a genuine recessed back, sill, fitted ring and an unbroken opposite face', () => {
  for (const side of ['left', 'right']) {
    const model = buildStructure('vineyardWall', line, { side, finish: 'rubble', niches: 'each' }, field)
    const { plan } = model
    assert.equal(plan.niches.length, 3)
    assert.equal(plan.portal, undefined)
    for (const a of plan.niches) {
      const n = vec(a.direction), p = vec(a.position)
      p.y = (a.springY + a.sillY) / 2
      const hit = first(model, p.clone().addScaledVector(n, 2), n.clone().negate())
      assert.equal(hit.part.role, 'niche-backing')
      close(hit.distance, 2 + a.depth, .04)
      close(first(model, p.clone().addScaledVector(n, -2), n).distance, 2 - plan.width, .04)
      const inside = p.clone().addScaledVector(n, -a.depth / 2)
      const floor = first(model, inside, down), arch = first(model, inside, up)
      assert.equal(floor.part.role, 'niche-sill')
      close(floor.point.y, a.sillY)
      assert.equal(arch.part.role, 'keystone')
      close(arch.point.y, a.crownY)
    }
    model.dispose()
  }
})

test('An open bay seats a rigid leaf at the measured intrados, even on a bend', () => {
  const model = buildStructure('vineyardWall', bend, {
    passage: true, openingWidth: 1.55, openingHeight: 2.18, niches: 'each', side: 'left'
  }, field)
  const { plan } = model, a = plan.portal
  const from = vec(a.from), to = vec(a.to), n = vec(a.direction)
  close(from.distanceTo(to), 1.55)
  close(vec(a.position).distanceTo(from.clone().lerp(to, .5)), 0)
  close(n.dot(from.clone().sub(to)), 0)
  close(a.crownY - a.sillY, 2.18)
  close(a.center, plan.length / 2)
  assert.equal(plan.niches.length, plan.sections.length - 1)
  assert.equal(plan.parts.some(p => p.section === a.section && p.role === 'niche-backing'), false)
  for (const fraction of [.02, .17, .33, .5, .76, .98]) {
    const p = from.clone().lerp(to, fraction)
    const expected = a.centerY + Math.sqrt(a.radius ** 2 - ((fraction - .5) * a.width) ** 2)
    for (const offset of [-.35, 0, .35]) {
      const q = p.clone().addScaledVector(n, offset * a.depth)
      assert.ok(field(q.x, q.z) < a.sillY)
      const hit = first(model, q, up)
      assert.ok(['keystone', 'voussoir'].includes(hit.part.role))
      close(hit.point.y, expected, .012)
    }
    p.y = a.springY - .1
    assert.equal(first(model, p.addScaledVector(n, -1.5), n), undefined)
  }
  model.dispose()
})

// Exact opposite edges prove that a chipped shoulder or a curved haunch
// has not left an opening in a stone. Check each member inside the batch.
function solids(model) {
  const mesh = model.group.getObjectByName('stone')
  const { position, normal, color, uv } = mesh.geometry.attributes
  for (const attr of [position, normal, color, uv]) assert.ok(attr.array.every(Number.isFinite))
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), n = new Vector3(), d = new Vector3()
  const key = p => [p.x, p.y, p.z].join()
  for (const p of model.plan.parts) {
    const edges = new Set()
    let volume = 0
    function edge(i, j) {
      if (!edges.delete(j + '/' + i)) {
        assert.ok(!edges.has(i + '/' + j), p.id)
        edges.add(i + '/' + j)
      }
    }
    for (let i = 3 * p.triangleStart; i < 3 * (p.triangleStart + p.triangleCount); i += 3) {
      a.fromBufferAttribute(position, i)
      b.fromBufferAttribute(position, i + 1)
      c.fromBufferAttribute(position, i + 2)
      const l = key(a), m = key(b), r = key(c)
      edge(l, m)
      edge(m, r)
      edge(r, l)
      d.crossVectors(b.sub(a), c.sub(a))
      volume += a.dot(d)
      assert.ok(d.dot(n.fromBufferAttribute(normal, i)) > 0, p.id)
    }
    assert.equal(edges.size, 0, p.id)
    assert.ok(volume > 0, p.id)
  }
}

test('Both detail tiers keep the same dressed stones and reproducible survey', () => {
  const options = { passage: true, seed: 194, buttresses: false }
  const full = buildStructure('vineyardWall', bend, options, field)
  const low = buildStructure('vineyardWall', bend, { ...options, detail: 'low' }, field)
  const repeat = buildStructure('vineyardWall', bend, options, field)
  assert.deepEqual(full.plan.crowns, low.plan.crowns)
  assert.deepEqual(full.plan.portal, low.plan.portal)
  assert.deepEqual(full.plan.parts.map(p => p.id), low.plan.parts.map(p => p.id))
  assert.equal(full.plan.buttresses.length, 0)
  assert.equal(full.stats.batches, 1)
  assert.ok(low.stats.triangles < full.stats.triangles * .5)
  assert.deepEqual(full.group.children[0].geometry.attributes.position.array,
    repeat.group.children[0].geometry.attributes.position.array)
  solids(full)
  solids(low)
  full.dispose()
  low.dispose()
  repeat.dispose()
})

test('Unsuitable openings, folds and unknown profiles fail with an actionable diagnostic', () => {
  const build = (options, points = line) => buildStructure('vineyardWall', points, options)
  assert.throws(() => build({ passage: true }, [xz(0, 0), xz(1, 0)]), /passage/)
  assert.throws(() => build({}, [xz(0, 0), xz(2, 0), xz(.2, .15)]), /folds/)
  assert.throws(() => build({ side: 'south' }), /face/)
  assert.throws(() => build({ finish: 'unknown' }), /sandstone/)
  assert.throws(() => build({ niches: true }), /arches/)
  assert.throws(() => build({ buttresses: 1 }), /boolean/)
})
