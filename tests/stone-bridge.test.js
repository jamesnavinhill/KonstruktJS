import test from 'node:test'
import assert from 'node:assert/strict'
import { PlaneGeometry, Raycaster, Vector3 } from 'three'
import { buildStructure } from '../src/structure.js'
import { createTerrainMesh } from '../src/terrain/mesh.js'
import { createWalkSurface } from 'konstruktjs'
import { buildStudy, studies } from '../demo/fit-cases.js'

const path = [{ x: -3, z: 0 }, { x: 3, z: 0 }]
const bankChannel = {
  heightAt: x => Math.abs(x) < 1.8 ? -.8 : 0,
  waterAt: x => Math.abs(x) < 1.8 ? -.08 : null
}
const fixture = { profile: 'masonry', width: 2, deckRise: .1, clearRise: .55,
  clearSpan: 3.6, parapet: 'balusters', seed: 1979 }
const near = (a, b, epsilon = 1e-6) => assert.ok(Math.abs(a - b) <= epsilon, `${a} differs from ${b}`)

function build(options = {}, detail = 'full', terrain = bankChannel) {
  return buildStructure('archBridge', path, { ...fixture, detail, ...options }, terrain)
}

function inspect(model, terrain = bankChannel) {
  const { plan, group } = model
  const groundAt = typeof terrain === 'function' ? terrain : terrain.heightAt
  const waterAt = typeof terrain === 'function' ? null : terrain.waterAt
  assert.ok(group.children.length > 0 && group.children.length <= 5)
  assert.equal(model.stats.batches, group.children.length)
  assert.equal(new Set(plan.parts.map(p => p.id)).size, plan.parts.length)
  for (const p of plan.parts) {
    assert.ok(p.bounds.min.x <= p.bounds.max.x && p.bounds.min.y <= p.bounds.max.y && p.bounds.min.z <= p.bounds.max.z, p.id)
    assert.ok(Number.isInteger(p.triangleStart) && p.triangleStart >= 0, p.id)
    assert.ok(Number.isInteger(p.triangleCount) && p.triangleCount > 0, p.id)
  }
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), n = new Vector3()
  let triangles = 0
  const meshByMaterial = new Map(group.children.map(mesh => [mesh.name, mesh]))
  for (const mesh of group.children) {
    const { position, normal, color, uv } = mesh.geometry.attributes
    for (const attr of [position, normal, color, uv]) {
      assert.equal(attr.count, position.count)
      assert.ok(attr.array.every(Number.isFinite))
    }
    const indices = mesh.geometry.index.array
    let expected = 0
    for (const p of plan.parts.filter(part => part.material === mesh.name)) {
      assert.equal(p.triangleStart, expected, p.id)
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
        near(n.lengthSq(), 1, 1e-5)
        assert.ok(b.dot(n) > 0)
      }
      const area = (uv.getX(k) - uv.getX(i)) * (uv.getY(l) - uv.getY(i))
        - (uv.getY(k) - uv.getY(i)) * (uv.getX(l) - uv.getX(i))
      assert.ok(Math.abs(area) > 1e-11)
    }
  }
  assert.equal(triangles, model.stats.triangles)
  for (const foot of plan.footings) {
    near(foot.position.y, groundAt(foot.position.x, foot.position.z))
    assert.equal(waterAt?.(foot.position.x, foot.position.z) ?? null, null)
    const part = plan.parts.find(p => p.id === foot.id)
    assert.ok(part.bounds.min.y <= foot.position.y - foot.embed + 1e-5)
    assert.ok(part.bounds.max.y >= foot.position.y - 1e-5)
  }
  return { meshByMaterial, triangles }
}

function hasVertex(mesh, part, point) {
  const position = mesh.geometry.attributes.position
  const index = mesh.geometry.index
  for (let t = part.triangleStart; t < part.triangleStart + part.triangleCount; t++) {
    for (let corner = 0; corner < 3; corner++) {
      const vertex = index.getX(t * 3 + corner)
      const p = new Vector3().fromBufferAttribute(position, vertex).add(mesh.position)
      if (p.distanceToSquared(new Vector3(point.x, point.y, point.z)) < 1e-10) return true
    }
  }
  return false
}

test('masonry arch fits the measured canal with matching full and low walk surfaces', () => {
  const full = build()
  const low = build({}, 'low')
  const fullMesh = inspect(full)
  const lowMesh = inspect(low)
  const { plan } = full

  assert.ok(full.stats.triangles > low.stats.triangles * 1.5)
  assert.equal(full.stats.batches, 1)
  assert.equal(plan.parts.every(part => part.material === 'stone'), true)
  assert.deepEqual(low.plan.connectors, plan.connectors)
  assert.deepEqual(low.plan.footings, plan.footings)
  assert.deepEqual(low.plan.surfaces, plan.surfaces)
  assert.equal(plan.connectors.length, 2)
  assert.equal(plan.profile.deckRise, .1)
  assert.ok(plan.profile.fitLift > .25)
  assert.equal(plan.clearance.lift, 0)
  assert.ok(plan.connectors.every(connector => connector.position.y > .37 && connector.position.y < .45))

  near(plan.arch.clearSpan, 3.6, 1e-4)
  near(plan.arch.clearRise, .55)
  near(plan.arch.springStart.x, -1.8, 1e-4)
  near(plan.arch.springEnd.x, 1.8, 1e-4)
  near(plan.arch.crownY, .57, 1e-6)
  assert.ok(plan.arch.crownY - (-.08) > .6, 'The intrados stays visible above water.')
  assert.deepEqual(plan.arch.clearOutline[0], plan.arch.springStart)
  assert.deepEqual(plan.arch.clearOutline.at(-2), plan.arch.springEnd)
  assert.deepEqual(plan.arch.clearOutline.at(-1), plan.arch.springStart)
  assert.deepEqual(low.plan.arch.clearOutline, plan.arch.clearOutline)
  assert.deepEqual(low.plan.arch.soffit, plan.arch.soffit)
  assert.equal(plan.arch.soffit.length, plan.arch.clearOutline.length - 2)
  for (let i = 0; i < plan.arch.soffit.length; i++) {
    const quad = plan.arch.soffit[i], next = plan.arch.soffit[i + 1]
    near(quad[0].y, plan.arch.clearOutline[i].y)
    near(quad[1].y, plan.arch.clearOutline[i + 1].y)
    if (next) {
      assert.deepEqual(quad[1], next[0])
      assert.deepEqual(quad[2], next[3])
    }
  }
  const key = plan.parts.find(part => part.id === plan.arch.keystoneId)
  const voussoirs = plan.parts.filter(part => part.role === 'arch-voussoir' || part.role === 'keystone')
    .sort((a, b) => a.voussoirIndex - b.voussoirIndex)
  assert.equal(key.role, 'keystone')
  assert.equal(voussoirs.filter(part => part.role === 'keystone').length, 1)
  for (let i = 1; i < voussoirs.length; i++) {
    near(voussoirs[i - 1].stationEnd, voussoirs[i].stationStart, 1e-5)
  }
  assert.ok(key.width > voussoirs[0].width)
  assert.ok(key.height > voussoirs[0].height)
  assert.ok(plan.parts.filter(part => part.role === 'spandrel').length === 2)
  assert.ok(plan.parts.filter(part => part.role === 'cornice').length >= 2)

  for (let i = 0; i < plan.surfaces.length; i++) {
    const surface = plan.surfaces[i]
    if (surface.a !== 0) {
      const prior = plan.surfaces[i - 1]
      for (const [a, b] of [[prior.points[1], surface.points[0]], [prior.points[2], surface.points[3]]]) {
        near(a.x, b.x)
        near(a.y, b.y)
        near(a.z, b.z)
      }
    }
    const run = Math.hypot(surface.points[1].x - surface.points[0].x,
      surface.points[1].z - surface.points[0].z)
    assert.ok(Math.abs(surface.points[1].y - surface.points[0].y) / run <= .20001)
  }
  const pavers = plan.parts.filter(p => p.role === 'paving')
  assert.ok(pavers.length >= 32)
  assert.deepEqual(new Set(plan.surfaces.map(s => s.id)), new Set(pavers.map(p => p.id)))
  const rows = new Set(pavers.map(p => p.row))
  assert.equal(rows.size, 4)
  const panels = plan.surfaces.length / rows.size
  for (let i = panels; i < plan.surfaces.length; i++) {
    const across = plan.surfaces[i - panels]
    assert.deepEqual(across.points[2], plan.surfaces[i].points[1])
    assert.deepEqual(across.points[3], plan.surfaces[i].points[0])
  }
  const fullStone = fullMesh.meshByMaterial.get('stone')
  const lowStone = lowMesh.meshByMaterial.get('stone')
  for (const surface of plan.surfaces) {
    const paving = pavers.find(part => part.id === surface.id)
    for (const point of surface.points) {
      assert.ok(hasVertex(fullStone, paving, point), `full paving misses ${JSON.stringify(point)}`)
      assert.ok(hasVertex(lowStone, low.plan.parts.find(part => part.id === paving.id), point),
        `low paving misses ${JSON.stringify(point)}`)
    }
  }
  full.dispose()
  low.dispose()
})

test('both canal banks stay behind the abutments and the water covers the recess during assembly', () => {
  for (const detail of ['full', 'low']) for (const layout of ['balusters', 'Road']) {
    const crossing = buildStudy(studies.find(s => s[0] === 'canal'), layout, detail)
    try {
      crossing.group.updateMatrixWorld(true)
      const { group, plan } = crossing.models[0]
      const banks = crossing.context.children.filter(o => !o.isReflector && !o.isInstancedMesh)
      const edge = plan.width / 2 - .02
      for (const side of [-1, 1]) for (const z of [-edge, 0, edge]) for (const dy of [.013, .033, .062]) {
        const ray = new Raycaster(new Vector3(0, crossing.water.position.y + dy, z), new Vector3(side, 0, 0))
        const face = ray.intersectObject(group)[0], bank = ray.intersectObjects(banks)[0]
        near(face.distance, plan.arch.clearSpan / 2)
        assert.ok(bank.distance > face.distance + .01, 'coincident bank and masonry faces')
        assert.ok(crossing.water.geometry.parameters.width / 2 > bank.distance, 'visible shoreline gap')
      }
      if (layout === 'Road') {
        const [arch,deck,...approaches]=crossing.models
        assert.equal(deck.plan.road.profile,'bridge')
        assert.equal(approaches.length,2)
        for (const z of [-edge, 0, edge]) {
          const ray = new Raycaster(new Vector3(.35, 1, z), new Vector3(0, -1, 0))
          near(ray.intersectObject(deck.group)[0].point.y, .09)
          assert.ok(!ray.intersectObjects(banks).length || ray.intersectObjects(banks)[0].point.y<.01)
          near(ray.intersectObject(group)[0].point.y, .01)
          for(const [i,lane] of approaches.entries()) {
            const s=arch.plan.connectors[i]
            ray.ray.origin.x=s.position.x+s.direction.x*.003
            near(ray.intersectObject(lane.group)[0].point.y,s.position.y)
            ray.ray.origin.x=s.position.x-s.direction.x*.003
            near(ray.intersectObject(deck.group)[0].point.y,s.position.y)
          }
        }
      }
    } finally { crossing.dispose() }
  }
})

test('both paved approaches meet the deck at either LOD, including the staggered slab seams', () => {
  for (const detail of ['full', 'low']) {
    const crossing = buildStudy(studies.find(s => s[0] === 'canal'), 'stone', detail)
    const walk = createWalkSurface(bankChannel, { stepHeight: .025 })
    const [bridge] = crossing.models
    crossing.models.forEach((m, i) => walk.add(String(i), m.plan))
    const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0))
    for (const z of [-.72, -.5, -.23, 0, .5, .82]) {
      let previous = walk.sample(-4.9, z).floorY
      for (let i = -245; i <= 245; i++) {
        const x = i / 50, hit = walk.sample(x, z, previous)
        assert.equal(hit.source, 'structure')
        assert.equal(hit.blocked, false)
        assert.ok(Math.abs(hit.floorY - previous) <= .004001)
        previous = hit.floorY
        if (Math.abs(x) < 3 && i % 17 === 0) {
          ray.ray.origin.set(x, 3, z)
          const stone = ray.intersectObject(bridge.group)[0]
          assert.ok(stone)
          near(stone.point.y, hit.floorY, .0001)
        }
      }
    }
    crossing.dispose()
  }
})

test('water clearance and fixed sockets use the terrain contract', () => {
  const masked = build()
  const seaLevel = build({}, 'full', { heightAt: bankChannel.heightAt, waterAt: -.08 })
  assert.deepEqual(seaLevel.plan.connectors, masked.plan.connectors)
  assert.deepEqual(seaLevel.plan.footings, masked.plan.footings)
  assert.deepEqual(seaLevel.plan.surfaces, masked.plan.surfaces)
  assert.deepEqual(seaLevel.plan.arch, masked.plan.arch)
  assert.deepEqual(seaLevel.plan.clearance, masked.plan.clearance)
  masked.dispose()
  seaLevel.dispose()

  const highWater = { heightAt: bankChannel.heightAt, waterAt: x => Math.abs(x) < 1.8 ? .32 : null }
  assert.throws(() => build({ startY: .41, endY: .41 }, 'full', highWater), /fixed bridge landing/i)
  const planeGeometry = new PlaneGeometry(4, 4).rotateX(Math.PI / 2).translate(0, 1.3, 0)
  const obstacle = createTerrainMesh(planeGeometry)
  const obstructed = { heightAt: () => 0, meshes: [obstacle] }
  assert.throws(() => build({ startY: .41, endY: .41 }, 'full', obstructed), /fixed bridge landing/i)
  planeGeometry.dispose()
  assert.throws(() => build({ startY: .1, endY: .1 }), /fixed bridge landing/i)
})

test('minimal masonry defaults work on a dry site at both detail levels', () => {
  const dryGround = (x, z) => .04 * Math.sin(x + z)
  const full = buildStructure('archBridge', path, { profile: 'masonry' }, dryGround)
  const low = buildStructure('archBridge', path, { profile: 'masonry', detail: 'low' }, dryGround)
  inspect(full, dryGround)
  inspect(low, dryGround)
  near(full.plan.arch.clearSpan, 5.2)
  assert.deepEqual(low.plan.connectors, full.plan.connectors)
  assert.deepEqual(low.plan.footings, full.plan.footings)
  assert.deepEqual(low.plan.surfaces, full.plan.surfaces)
  full.dispose()
  low.dispose()
})

test('masonry options keep deckRise exact and reject impossible spans', () => {
  const measured = build({ deckRise: .05, clearRise: .5 })
  assert.equal(measured.plan.profile.deckRise, .05)
  assert.ok(measured.plan.profile.fitLift > 0)
  measured.dispose()
  assert.throws(() => build({ profile: 'unknown' }), /profile/)
  assert.throws(() => build({ clearSpan: 5.8 }), /landings/i)
  assert.throws(() => build({ clearRise: 1.9 }), /shallow segmental/i)
  assert.throws(() => build({ parapet: 'unknown' }), /parapet/)
})

test('one surveyed landing stays fixed while the free bank fits the segmental arch', () => {
  for (const fixed of ['startY', 'endY']) for (const detail of ['full', 'low']) {
    const model = build({ [fixed]: .48, clearSpan: 3.72 }, detail)
    const { arch, profile, connectors, surfaces } = model.plan
    const i = fixed === 'startY' ? 0 : 1
    near(profile[fixed], .48)
    near(connectors[i].position.y, .48)
    near(connectors[1-i].position.y, fixture.deckRise + profile.fitLift)
    assert.ok(arch.fitLift > .2)
    near(arch.clearOutline[(arch.clearOutline.length-1)>>1].y, arch.crownY)
    for (const panel of surfaces) {
      if (!panel.a) near(panel.points[0].y, profile.startY)
      if (panel.b === 6) near(panel.points[1].y, profile.endY)
      assert.ok(Math.abs(panel.points[1].y - panel.points[0].y) <= .2 * (panel.b - panel.a) + 1e-7)
    }
    model.dispose()
    assert.throws(() => build({ [fixed]: .15 }, detail), /fixed bridge landing/i)
  }
})

test('the default arch bridge and the explicit timber profile remain identical', () => {
  const implicit = buildStructure('archBridge', path)
  const explicit = buildStructure('archBridge', path, { profile: 'timber' })
  assert.deepEqual(explicit.plan.connectors, implicit.plan.connectors)
  assert.deepEqual(explicit.plan.footings, implicit.plan.footings)
  assert.deepEqual(explicit.plan.profile, implicit.plan.profile)
  assert.deepEqual(explicit.stats, implicit.stats)
  implicit.dispose()
  explicit.dispose()
})
