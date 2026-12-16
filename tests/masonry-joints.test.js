import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, Matrix4, Vector3 } from 'three'
import { buildStructure, describePlacement, prepareStructure } from 'konstruktjs'

const line = (a, b, z = 0) => [{ x: a, z }, { x: b, z }]
const close = (a, b, epsilon = 1e-5) => assert.ok(Math.abs(a - b) <= epsilon, `${a} != ${b}`)
const example = {
  width: .63, height: 2.4, finish: 'rubble', niches: 'single', buttresses: true,
  parapet: 'iron', seed: 4381,
}

function entries(model) {
  const meshes = new Map(model.group.children.filter(child => child.isMesh).map(mesh => [mesh.name, mesh]))
  return model.plan.parts.map(part => ({ part, mesh: meshes.get(part.material) }))
}

function partVertices({ part, mesh }) {
  const geometry = mesh.geometry, index = geometry.index, position = geometry.attributes.position
  const result = []
  for (let triangle = part.triangleStart; triangle < part.triangleStart + part.triangleCount; triangle++) {
    for (let corner = 0; corner < 3; corner++) {
      const offset = triangle * 3 + corner
      const vertex = index ? index.getX(offset) : offset
      result.push(new Vector3(position.getX(vertex) + mesh.position.x,
        position.getY(vertex) + mesh.position.y, position.getZ(vertex) + mesh.position.z))
    }
  }
  return result
}

function assertInsideCut(model, end) {
  const plane = model.plan.endPlanes[end]
  const point = new Vector3(plane.axisPoint.x, plane.axisPoint.y, plane.axisPoint.z)
  const tangent = new Vector3(plane.outwardTangent.x, plane.outwardTangent.y, plane.outwardTangent.z)
  for (const entry of entries(model)) {
    if (entry.part.jointEnd === end && entry.part.terminalSupport && plane.support === 'terminal') continue
    for (const vertex of partVertices(entry))
      assert.ok(vertex.sub(point).dot(tangent) <= 2e-5, `${entry.part.id} crosses the ${end} cut`)
  }
}

function assertPartClosed(model, part) {
  const edgeCounts = new Map()
  const vertices = partVertices({ part, mesh: entries(model).find(entry => entry.part === part).mesh })
  const key = vertex => vertex.toArray().map(value => Math.round(value * 1e5)).join('/')
  for (let i = 0; i < vertices.length; i += 3) {
    const triangle = vertices.slice(i, i + 3).map(key)
    for (let side = 0; side < 3; side++) {
      const a = triangle[side], b = triangle[(side + 1) % 3]
      const edge = a < b ? a + '|' + b : b + '|' + a
      edgeCounts.set(edge, (edgeCounts.get(edge) ?? 0) + 1)
    }
  }
  for (const [edge, count] of edgeCounts) assert.equal(count, 2, `${part.id} has an open edge ${edge}`)
}

function model(kind, points, detail, options = {}) {
  return buildStructure(kind, points, { ...options, detail }, () => 0)
}

test('Four masonry profiles expose stable construction planes in both detail tiers', () => {
  const cases = [
    ['vineyardWall', line(-3, 3), example],
    ['gardenPortal', line(-3, 3), { ...example, gate: 'none' }],
    ['arcade', line(-3, 3), example],
    ['balustrade', line(-3, 3), example],
  ]
  for (const [kind, path, options] of cases) {
    const full = model(kind, path, 'full', options)
    const low = model(kind, path, 'low', options)
    assert.deepEqual(full.plan.endPlanes, low.plan.endPlanes, kind)
    for (const end of ['start', 'end']) {
      const plane = full.plan.endPlanes[end]
      assert.ok(plane)
      assert.deepEqual(plane.axisPoint, { x: end === 'start' ? -3 : 3, y: plane.bearingY, z: 0 })
      close(Math.hypot(plane.outwardTangent.x, plane.outwardTangent.z), 1)
      assert.equal(plane.outwardTangent.y, 0)
      assert.ok(plane.leftFaceDistance > 0 && plane.rightFaceDistance > 0)
      assert.ok(plane.decorativeOverhang >= 0)
      assert.equal(plane.support, 'terminal')
      assert.equal(plane.supportOwner, 'piece')
    }
    full.dispose()
    low.dispose()
  }
})

test('Flush ends cut all non-terminal ornament, keep the owner terminal whole, and close every cut member', () => {
  for (const detail of ['full', 'low']) {
    const owner = model('vineyardWall', line(-3, 3), detail, {
      ...example, ends: { end: { flushCut: true, support: 'terminal' } },
    })
    const { end } = owner.plan.endPlanes
    close(end.decorativeOverhang, .057, 2e-4)
    const shoe = owner.plan.parts.find(part => part.role === 'rail-shoe' && part.jointEnd === 'end')
    const post = owner.plan.parts.find(part => part.role === 'rail-post' && part.jointEnd === 'end')
    assert.ok(shoe && post, `${detail}: terminal ownership keeps the shoe and post`)
    close(shoe.bounds.max.x, 3.057, 2e-4)
    assert.ok(owner.plan.parts.filter(part => part.jointEnd === 'end' && !part.terminalSupport)
      .some(part => part.role === 'buttress'))
    assertInsideCut(owner, 'end')
    for (const part of owner.plan.parts.filter(part => part.jointEnd === 'end' && !part.terminalSupport))
      assertPartClosed(owner, part)
    owner.dispose()

    const borrower = model('vineyardWall', line(-3, 3), detail, {
      ...example, ends: { end: { flushCut: true, support: 'shared' } },
    })
    assert.equal(borrower.plan.endPlanes.end.supportOwner, 'assembly')
    assert.equal(borrower.plan.parts.some(part => part.jointEnd === 'end' && part.terminalSupport), false)
    assertInsideCut(borrower, 'end')
    borrower.dispose()

    const both = model('vineyardWall', line(-3, 3), detail, {
      ...example, ends: {
        start: { flushCut: true, support: 'shared' },
        end: { flushCut: true, support: 'shared' },
      },
    })
    assertInsideCut(both, 'start')
    assertInsideCut(both, 'end')
    both.dispose()
  }
})

test('Shared support ownership is emitted once at an end for walls, portals, arcades and balustrades', () => {
  const cases = [
    ['vineyardWall', { ...example, ends: { end: { support: 'shared', flushCut: true } } }, ['buttress', 'rail-post', 'rail-shoe']],
    ['gardenPortal', { ...example, gate: 'none', ends: { end: { support: 'shared', flushCut: true } } }, ['rail-post', 'rail-shoe', 'pilaster', 'pier-cap']],
    ['arcade', { ...example, ends: { end: { support: 'shared', flushCut: true } } }, ['pier-base', 'spring-table', 'pier-capital', 'pier-shaft']],
    ['balustrade', { ...example, ends: { end: { support: 'shared', flushCut: true } } }, ['pilaster', 'pier-cap', 'finial']],
  ]
  for (const detail of ['full', 'low']) for (const [kind, options, roles] of cases) {
    const owned = model(kind, line(-3, 3), detail, { ...options, ends: { end: { support: 'terminal' } } })
    const shared = model(kind, line(-3, 3), detail, options)
    assert.ok(owned.plan.parts.some(part => part.jointEnd === 'end' && roles.includes(part.role)), `${kind} terminal missing`)
    assert.equal(shared.plan.parts.some(part => part.jointEnd === 'end' && part.terminalSupport), false, `${kind} duplicated its terminal`)
    assertInsideCut(shared, 'end')
    owned.dispose()
    shared.dispose()
  }
})

test('Prepared straight pieces share one owner, and a prepared 90 degree return lands on the wall face', () => {
  const common = { width: .63, height: 2.55, finish: 'rubble', buttresses: false, detail: 'low' }
  const left = prepareStructure('vineyardWall', line(-3, 0), {
    ...common, parapet: 'iron', ends: { end: { flushCut: true, support: 'terminal' } },
  }, () => 0)
  const portal = prepareStructure('gardenPortal', line(0, 3), {
    ...common, gate: 'none', parapet: 'none',
    ends: { start: { flushCut: true, support: 'shared' }, end: { flushCut: true, support: 'none' } },
  }, () => 0)
  const right = prepareStructure('vineyardWall', line(3, 6), {
    ...common, parapet: 'none', ends: { start: { flushCut: true, support: 'shared' } },
  }, () => 0)
  close(left.plan.endPlanes.end.axisPoint.x, portal.plan.endPlanes.start.axisPoint.x)
  close(portal.plan.endPlanes.end.axisPoint.x, right.plan.endPlanes.start.axisPoint.x)
  assert.equal(left.plan.endPlanes.end.supportOwner, 'piece')
  assert.equal(portal.plan.endPlanes.start.supportOwner, 'assembly')
  assert.equal(right.plan.endPlanes.start.supportOwner, 'assembly')
  assert.ok(left.plan.parts.some(part => part.jointEnd === 'end' && part.role === 'rail-post'))
  assert.equal(portal.plan.parts.some(part => part.jointEnd === 'start' && part.terminalSupport), false)

  const hosted = new Group()
  const straight = [left, portal, right].map((prototype, i) => prototype.instantiate([
    { id: ['left', 'portal', 'right'][i], matrix: new Matrix4() },
  ], 'low'))
  for (const piece of straight) hosted.add(piece.group)
  assert.equal(straight.length, 3)
  assert.ok(hosted.children.length >= 3)

  const returnStart = right.plan.endPlanes.end
  const returnPath = [{ x: 0, z: 0 }, { x: 0, z: -3 }]
  const copingInset = right.plan.crowns.at(-1).width / 2 - returnStart.leftFaceDistance
  const corner = prepareStructure('vineyardWall', returnPath, {
    ...common, parapet: 'none', ends: { start: { flushCut: true, support: 'shared', copingInset } },
  }, () => 0)
  const x = returnStart.axisPoint.x - returnStart.leftFaceDistance
  const z = -returnStart.leftFaceDistance
  const pose = new Matrix4().makeTranslation(x, 0, z)
  const placed = corner.instantiate([{ id: 'return', matrix: pose }], 'low')
  hosted.add(placed.group)
  const world = describePlacement(corner.plan, pose).endPlanes.start
  close(world.axisPoint.x, x)
  close(world.axisPoint.z, z)
  close(world.outwardTangent.x, 0)
  close(world.outwardTangent.z, 1)
  close(returnStart.axisPoint.x - x, returnStart.leftFaceDistance)
  close(z, -returnStart.leftFaceDistance)
  close(corner.plan.endPlanes.start.copingInset, copingInset)
  close(describePlacement(corner.plan, pose).crowns[0].from.z, z - copingInset)
  assert.ok(corner.plan.parts.filter(part => part.role === 'wall-stone')
    .some(part => Math.abs(part.bounds.max.z) < 1e-5), 'the wall body still reaches the face-offset joint')

  for (const piece of [...straight, placed]) piece.dispose()
  hosted.clear()
  for (const prototype of [left, portal, right, corner]) prototype.dispose()
})

test('oblique end planes stay flush near and far from the origin, including sloping banks', () => {
  const flush = { support: 'shared', flushCut: true }
  for (const [x, z, angle] of [[0, .37, .073], [907.11, 28.19, .724]]) {
    const points = [{ x, z }, { x: x + 5.8 * Math.cos(angle), z: z + 5.8 * Math.sin(angle) }]
    for (const detail of ['full', 'low']) for (const kind of ['vineyardWall', 'arcade', 'gardenPortal']) {
      const m = buildStructure(kind, points, {
        width: .63, height: kind === 'arcade' ? 3.88 : 2.61, detail,
        ends: { start: flush, end: flush }, parapet: 'iron', seed: 4381,
      }, (u, v) => .041 * (u - x) + .023 * (v - z))
      assertInsideCut(m, 'start')
      assertInsideCut(m, 'end')
      assert.ok(m.plan.parts.some(p => p.role === 'coping'))
      m.dispose()
    }
  }
})

test('Closed paths publish null ends and ignore end cuts', () => {
  const circle = Array.from({ length: 49 }, (_, i) => ({
    x: 3 * Math.cos(i * Math.PI / 24), z: 3 * Math.sin(i * Math.PI / 24),
  }))
  const untouched = model('vineyardWall', circle, 'low', { width: .63, height: 2.4, buttresses: false })
  const requested = model('vineyardWall', circle, 'low', {
    width: .63, height: 2.4, buttresses: false,
    ends: { start: { flushCut: true, support: 'shared' }, end: { flushCut: true, support: 'shared' } },
  })
  assert.deepEqual(requested.plan.endPlanes, { start: null, end: null })
  assert.deepEqual(requested.plan.parts.map(part => [part.id, part.triangleCount]),
    untouched.plan.parts.map(part => [part.id, part.triangleCount]))
  requested.dispose()
  untouched.dispose()
})

test('A later return crossing the start plane stays intact', () => {
  const path = [{ x: 0, z: 0 }, { x: 4, z: 0 }, { x: 4, z: 4 }, { x: -1, z: 4 }]
  const returned = model('vineyardWall', path, 'low', {
    width: .63, height: 2.4, buttresses: false,
    ends: { start: { flushCut: true, support: 'none' } },
  })
  const remote = returned.plan.parts.filter(part => part.stationStart > returned.plan.length - 1.25)
  assert.ok(remote.some(part => part.bounds.min.x < -.5))
  assert.ok(remote.every(part => !part.jointEnd || part.jointEnd === 'end'))
  returned.dispose()
})

test('End settings reject unbounded or ambiguous inputs', () => {
  const path = line(-3, 3)
  assert.throws(() => buildStructure('vineyardWall', path, { ends: [] }), /ends.start/)
  assert.throws(() => buildStructure('vineyardWall', path, { ends: { side: {} } }), /start or end/)
  assert.throws(() => buildStructure('vineyardWall', path, { ends: { end: { flushCut: 1 } } }), /boolean/)
  assert.throws(() => buildStructure('vineyardWall', path, { ends: { start: { support: 'pier-ish' } } }), /terminal, shared or none/)
})
