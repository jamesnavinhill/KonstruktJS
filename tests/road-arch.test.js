import test from 'node:test'
import assert from 'node:assert/strict'
import { Matrix4, Raycaster, Vector3 } from 'three'
import { buildStructure, createAssemblyRig, describePlacement, spanBetween } from 'konstruktjs'

const path = [{ x: -4.3, z: 0 }, { x: 4.3, z: 0 }]
const measured = { profile: 'masonry', width: 5.373, clearSpan: 3.78, clearRise: 1.621,
  deckRise: .09, startY: .09, endY: .09, springYStart: -4.17, springYEnd: -4.17, paving: false }
const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e, `${a} differs from ${b}`)
const build = (detail = 'full', options = {}) =>
  buildStructure('archBridge', path, { ...measured, detail, ...options }, () => 0)

function partTop(model, part) {
  const mesh = model.group.children.find(child => child.name === part.material)
  assert.ok(mesh, `missing ${part.material} batch`)
  const { position } = mesh.geometry.attributes, index = mesh.geometry.index
  let top = -Infinity
  for (let t = part.triangleStart; t < part.triangleStart + part.triangleCount; t++)
    for (let c = 0; c < 3; c++) top = Math.max(top, position.getY(index.getX(t * 3 + c)) + mesh.position.y)
  return top
}

test('surveyed road arch preserves sockets, springs, opening and buried deck core at both LODs', () => {
  for (const detail of ['full', 'low']) {
    const model = build(detail)
    try {
      const { plan } = model, { arch } = plan
      for (const [i, x] of [-4.3, 4.3].entries()) {
        const socket = plan.connectors.find(c => c.id === (i ? 'end' : 'start'))
        near(socket.width, 5.373)
        near(socket.position.x, x); near(socket.position.y, .09); near(socket.position.z, 0)
      }
      near(arch.clearSpan, 3.78); near(arch.clearRise, 1.621); near(arch.crownY, -2.549)
      near(arch.springStart.y, -4.17); near(arch.springEnd.y, -4.17)
      near(arch.soffit[0][0].y, arch.springStart.y)
      near(arch.soffit.at(-1)[1].y, arch.springEnd.y)
      assert.equal(plan.parts.some(p => p.role === 'paving'), false)
      assert.equal(arch.paving, false)
      assert.deepEqual(arch.deckLine[0], plan.connectors[0].position)
      assert.deepEqual(arch.deckLine.at(-1), plan.connectors[1].position)
      assert.ok(arch.deckLine.every(p => Math.abs(p.y - .09) < 1e-8))
      assert.equal(plan.surfaces.length, 0)
      const abutments = plan.parts.filter(p => p.role === 'abutment')
      assert.ok(abutments.length >= 2)
      assert.ok(abutments.every(p => p.bounds.min.y < -4.17), 'abutments must reach below the spring line')
      const core = plan.parts.find(p => p.role === 'deck-core')
      assert.ok(core)
      assert.ok(partTop(model, core) <= .09 - .075 + 1e-6, 'deck-core must sit 75 mm below the socket')
      model.group.updateMatrixWorld(true)
      const ray = new Raycaster(new Vector3(0, -4.17, 0), new Vector3(0, 1, 0))
      const hits = ray.intersectObjects(model.group.children)
      near(hits[0]?.point.y, arch.crownY, .01)
      const rig = createAssemblyRig(model, { progress: 1 })
      try {
        assert.equal(rig.placed, plan.parts.length)
        rig.setProgress(.23)
        assert.ok(rig.placed < plan.parts.length)
      } finally { rig.dispose() }
    } finally { model.dispose() }
  }
})

test('surveyed spring line accepts a feasible asymmetric pair', () => {
  const model = build('low', { springYEnd: -4.02 })
  try {
    const { arch } = model.plan
    near(arch.springStart.y, -4.17); near(arch.springEnd.y, -4.02)
    near(arch.soffit[0][0].y, -4.17); near(arch.soffit.at(-1)[1].y, -4.02)
  } finally { model.dispose() }
})

test('a host-owned road fits two surveyed sockets and keeps independent water and terrain checks', () => {
  const socket = (x, dx) => ({ position: { x, y: .09, z: 0 }, direction: { x: dx, y: 0, z: 0 },
    width: measured.width + .46 })
  const a = socket(-4.3, 1), b = socket(4.3, -1)
  const recipe = spanBetween('archBridge', a, b, measured)
  const make = terrain => buildStructure(recipe.kind, recipe.points, recipe.options, terrain)
  const model = make({ heightAt: () => 0 })
  try {
    const plan = model.plan
    assert.equal(plan.clearance.lift, 0)
    assert.equal(plan.profile.fitLift, 0)
    assert.equal(plan.footings.length, 6)
    for (const f of plan.footings) near(f.position.y, -4.19)
    const tilted = describePlacement(plan, new Matrix4().makeRotationX(.4).setPosition(3, 10, -5))
    near(tilted.arch.springYStart, 10 - 4.17 * Math.cos(.4))
    near(tilted.arch.springYEnd, tilted.arch.springStart.y)
    assert.ok(tilted.arch.soffit.length)
    assert.deepEqual(tilted.arch.deckLine[0], tilted.connectors[0].position)
    assert.deepEqual(tilted.arch.deckLine.at(-1), tilted.connectors[1].position)
    for (const p of plan.parts.filter(p => p.role === 'cornice')) {
      assert.ok(Math.max(p.bounds.min.z, -p.bounds.max.z) >= measured.width / 2 - 1e-8)
    }
  } finally { model.dispose() }
  assert.throws(() => spanBetween('archBridge', a, { ...b, width: b.width - .01 }, measured), /width/)
  assert.throws(() => make({ heightAt: () => 0, waterAt: x => Math.abs(x) < 1.8 ? .2 : null }), /fixed bridge landing/i)
  assert.throws(() => make({ heightAt: x => Math.abs(x) < .7 ? .3 : 0 }), /fixed bridge landing/i)
})

test('one spring can be measured while the other still samples the dry bank', () => {
  const model = build('full', { springYEnd: undefined, springYStart: -.25,
    startY: undefined, endY: undefined, clearRise: .54, paving: true })
  try {
    near(model.plan.arch.springYStart, -.25)
    near(model.plan.arch.springYEnd, .02)
  } finally { model.dispose() }
})

test('high masonry facings are individual stones in one batch and leave the full opening clear', () => {
  const full = build(), low = build('low')
  try {
    const facing = p => p.role === 'abutment-stone' || p.role === 'spandrel-stone'
    assert.equal(full.stats.batches, 1)
    assert.equal(low.stats.batches, 1)
    assert.equal(low.plan.parts.some(facing), false)
    assert.deepEqual(full.plan.footings, low.plan.footings)
    assert.deepEqual(full.plan.arch.soffit, low.plan.arch.soffit)
    assert.deepEqual(full.plan.arch.deckLine, low.plan.arch.deckLine)
    for (const role of ['abutment-stone', 'spandrel-stone']) {
      const stones = full.plan.parts.filter(p => p.role === role)
      assert.ok(stones.length > 10)
      assert.ok(stones.every(p => p.stationEnd - p.stationStart > .035 && p.triangleCount > 0))
    }
    full.group.updateMatrixWorld(true)
    for (const x of [-1.76, -.86, 0, .86, 1.76]) {
      const ray = new Raycaster(new Vector3(x, -4.16, -4), new Vector3(0, 0, 1))
      assert.equal(ray.intersectObject(full.group).length, 0)
    }
  } finally { full.dispose(); low.dispose() }
})

test('paving remains enabled by default and masonry width limits are inclusive', () => {
  const { paving: omitted, ...defaults } = measured
  const paved = buildStructure('archBridge', path, defaults, () => 0)
  try {
    assert.ok(paved.plan.connectors.every(c => c.width === measured.width))
    assert.equal(paved.plan.arch.paving, true)
    assert.ok(paved.plan.parts.some(p => p.role === 'paving'))
    assert.ok(paved.plan.surfaces.length > 0)
  } finally { paved.dispose() }
  for (const width of [.8, 6]) {
    const model = build('low', { width })
    try { near(model.plan.width, width) } finally { model.dispose() }
  }
})

test('masonry rejects out-of-range or mistyped road dimensions without changing timber handling', () => {
  for (const width of [.79, 6.01]) {
    assert.throws(() => build('low', { width }), RangeError)
    const timber = buildStructure('archBridge', path, { profile: 'timber', width, railing: 'none' }, () => 0)
    timber.dispose()
  }
  assert.throws(() => build('low', { width: NaN }), /width|finite/i)
  assert.throws(() => build('low', { springYStart: NaN }), /springYStart/)
  assert.throws(() => build('low', { springYEnd: null }), /springYEnd/)
  assert.throws(() => build('low', { paving: 'false' }), /paving|boolean/i)
})
