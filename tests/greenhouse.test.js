import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, DoubleSide, Matrix4, Raycaster, Vector3 } from 'three'
import { buildGreenhouse, updateDoorClearance } from '../src/workshop/greenhouse.js'
import { doorPose, ventPose } from '../src/workshop/hinges.js'
import { buildStructure, createMotionRig } from '../src/index.js'

const axis = [{ x: -3.2, z: 1.4 }, { x: 4.1, z: 4.0 }]
const terrain = (x, z) => .062 * x + .036 * z + .018 * Math.sin(x * 1.3 + z)
const close = (a, b, epsilon = 1e-5) => assert.ok(Math.abs(a - b) <= epsilon, `${a} differs from ${b}`)

function dispose(model) {
  for (const mesh of model.group.children) {
    mesh.geometry.dispose()
    mesh.material.dispose()
  }
}

function audit(model, heightAt = terrain) {
  const { group, plan } = model
  assert.ok(group.children.length > 0)
  assert.equal(new Set(plan.parts.map(part => part.id)).size, plan.parts.length)
  for (const part of plan.parts) {
    assert.ok(part.id && part.role && part.material, 'semantic part fields')
    assert.ok(part.triangleCount > 0, part.id + ' emitted triangles')
    assert.ok(Number.isFinite(part.bounds.min.x) && part.bounds.min.x <= part.bounds.max.x, part.id)
    assert.ok(Number.isFinite(part.bounds.min.y) && part.bounds.min.y <= part.bounds.max.y, part.id)
    assert.ok(Number.isFinite(part.bounds.min.z) && part.bounds.min.z <= part.bounds.max.z, part.id)
  }
  const p = new Vector3(), a = new Vector3(), b = new Vector3(), n = new Vector3()
  let triangles = 0
  for (const mesh of group.children) {
    const { geometry, material } = mesh
    const { position, normal, color, uv } = geometry.attributes
    for (const attr of [position, normal, color, uv]) assert.ok(attr.array.every(Number.isFinite), mesh.name)
    let start = 0
    for (const part of plan.parts.filter(part => part.material === material.name)) {
      assert.equal(part.triangleStart, start, part.id + ' batch offset')
      start += part.triangleCount
    }
    assert.equal(geometry.index.count, start * 3, mesh.name + ' batch count')
    triangles += start
    for (let i = 0; i < geometry.index.count; i += 3) {
      const i0 = geometry.index.getX(i), i1 = geometry.index.getX(i + 1), i2 = geometry.index.getX(i + 2)
      p.fromBufferAttribute(position, i0)
      a.fromBufferAttribute(position, i1).sub(p)
      b.fromBufferAttribute(position, i2).sub(p)
      const face = a.clone().cross(b)
      assert.ok(face.lengthSq() > 1e-18, mesh.name + ' non-degenerate face')
      n.fromBufferAttribute(normal, i0)
        .add(new Vector3().fromBufferAttribute(normal, i1))
        .add(new Vector3().fromBufferAttribute(normal, i2))
      assert.ok(face.dot(n) > 0, mesh.name + ' winding and normals agree')
    }
  }
  for (const footing of plan.footings) {
    close(footing.position.y, heightAt(footing.position.x, footing.position.z))
    const part = plan.parts.find(candidate => candidate.id === footing.id)
    assert.ok(part, footing.id + ' is a named footing')
    assert.ok(part.bounds.min.y <= footing.position.y - footing.embed + 1e-5)
    assert.ok(part.bounds.max.y >= footing.position.y - 1e-5)
  }
  return triangles
}

function hitPart(model, hit) {
  return model.plan.parts.find(part => part.material === hit.object.material.name &&
    hit.faceIndex >= part.triangleStart && hit.faceIndex < part.triangleStart + part.triangleCount)
}

function rayHits(model, origin, direction, far = 2) {
  const ray = new Raycaster(origin, direction.clone().normalize(), 0, far)
  return ray.intersectObjects(model.group.children).map(hit => ({ ...hit, part: hitPart(model, hit) }))
}

function matrixTurn(pivot, axis, degrees) {
  return new Matrix4().makeTranslation(pivot.x, pivot.y, pivot.z)
    .multiply(new Matrix4().makeRotationAxis(axis, degrees * Math.PI / 180))
    .multiply(new Matrix4().makeTranslation(-pivot.x, -pivot.y, -pivot.z))
}

function assertRigPartsMatch(rig, reference, partIds) {
  rig.group.updateMatrixWorld(true)
  reference.group.updateMatrixWorld(true)
  const wanted = new Set(partIds), offsets = new Map(), p = new Vector3(), q = new Vector3()
  for (const part of reference.plan.parts.filter(candidate => wanted.has(candidate.id))) {
    const channel = rig.channels.find(candidate => candidate.partIds.includes(part.id))
    assert.ok(channel, part.id + ' belongs to a motion channel')
    const parent = rig.group.getObjectByName(channel.id)
    const actual = parent.children.find(mesh => mesh.isMesh && mesh.name === part.material)
    const expected = reference.group.children.find(mesh => mesh.name === part.material)
    assert.ok(actual && expected, part.id + ' has matching material batches')
    const start = offsets.get(actual) ?? 0
    let error = 0
    for (let n = 0; n < part.triangleCount * 3; n++) {
      const sourceIndex = actual.geometry.index?.array[start + n] ?? start + n
      const referenceOffset = part.triangleStart * 3 + n
      const targetIndex = expected.geometry.index?.array[referenceOffset] ?? referenceOffset
      p.fromBufferAttribute(actual.geometry.attributes.position, sourceIndex).applyMatrix4(actual.matrixWorld)
      q.fromBufferAttribute(expected.geometry.attributes.position, targetIndex).applyMatrix4(expected.matrixWorld)
      error = Math.max(error, p.distanceTo(q))
    }
    assert.ok(error < 3e-6, part.id + ' moves exactly with its fittings (' + error + ' m)')
    offsets.set(actual, start + part.triangleCount * 3)
  }
}

test('greenhouse profiles build frame, panels, and measured slope contacts', () => {
  for (const profile of ['gable', 'arched', 'tunnel']) {
    const model = buildGreenhouse('greenhouse', axis, { profile }, terrain)
    try {
      audit(model)
      const { greenhouse } = model.plan
      assert.equal(greenhouse.profile, profile)
      assert.equal(greenhouse.sections.length, greenhouse.bayCount + 1)
      assert.equal(model.plan.connectors.length, 2)
      assert.equal(model.plan.footings.length, (greenhouse.bayCount + 1) * 2 + 2)
      assert.ok(model.plan.surfaces.some(surface => surface.role === 'greenhouse-floor'))
      assert.ok(model.plan.parts.some(part => part.role === 'brace'))
      assert.ok(model.plan.parts.some(part => part.role === 'glass-pane' || part.role === 'film-sheet'))
      assert.equal(model.plan.greenhouse.floorSections.length, greenhouse.bayCount * 4)
      for (const point of model.plan.greenhouse.floorSections.flatMap(surface => surface.points))
        close(point.y, terrain(point.x, point.z))
      for (const section of greenhouse.sections) {
        for (const point of [section.leftGround, section.rightGround, section.crown, ...section.profile.map(p => p.point)]) {
          assert.ok([point.x, point.y, point.z].every(Number.isFinite))
        }
      }
      const posts = model.plan.parts.filter(part => part.role === 'frame-post')
      if (profile === 'gable') {
        const lengths = posts.map(part => part.to.y - part.from.y)
        assert.ok(Math.max(...lengths) - Math.min(...lengths) > .05, 'posts adapt to the slope')
      }
    } finally { dispose(model) }
  }
})

test('the entrance is clear, connects to the sloped floor, and can receive a leaf', () => {
  const open = buildGreenhouse('greenhouse', axis, { door: 'open', doorAt: 'end' }, terrain)
  const leaf = buildGreenhouse('greenhouse', axis, { door: 'leaf', doorAt: 'start' }, terrain)
  const none = buildGreenhouse('greenhouse', axis, { door: 'none' }, terrain)
  try {
    const opening = open.plan.greenhouse.door
    assert.equal(opening.end, 'end')
    close(opening.width, 1)
    assert.equal(opening.clearOpening.length, 4)
    assert.equal(opening.obstruction, null)
    close(open.plan.connectors.find(item => item.id === 'end').position.y,
      terrain(opening.threshold.x, opening.threshold.z) + .015)
    assert.ok(!open.plan.parts.some(part => part.role === 'door-leaf'))
    assert.ok(leaf.plan.parts.some(part => part.role === 'door-leaf'))
    assert.ok(leaf.plan.parts.some(part => part.role === 'door-jamb'))
    assert.ok(leaf.plan.greenhouse.door.obstruction.id)
    assert.ok(leaf.plan.greenhouse.door.obstruction.bounds.min.y < leaf.plan.greenhouse.door.obstruction.bounds.max.y)
    assert.equal(none.plan.greenhouse.door, null)
    assert.ok(none.plan.connectors.every(item => item.width === 0))
  } finally { dispose(open); dispose(leaf); dispose(none) }
})

test('door sash pivots outward with attached glazing, hardware, sockets and a real opening', () => {
  for (const end of ['start', 'end']) {
    const closed = buildGreenhouse('greenhouse', axis,
      { door: 'leaf', doorAt: end, doorAngle: 0, detail: 'full' }, terrain)
    const opened = buildGreenhouse('greenhouse', axis,
      { door: 'leaf', doorAt: end, doorAngle: 95, detail: 'full' }, terrain)
    try {
      const door = closed.plan.greenhouse.door
      const openDoor = opened.plan.greenhouse.door
      assert.equal(door.angle, 0)
      assert.equal(openDoor.angle, 95)
      assert.equal(door.clearance.clearWidth, 0)
      close(updateDoorClearance(door, 95).clearWidth, door.width)
      assert.ok(door.pivot && door.axis && door.corners.length === 4)
      close(Math.hypot(door.axis.x, door.axis.y, door.axis.z), 1)
      assert.equal(door.partIds.length, new Set(door.partIds).size)
      for (const id of door.partIds) assert.ok(closed.plan.parts.some(part => part.id === id), id)
      for (const socket of door.sockets) {
        assert.ok(closed.plan.parts.some(part => part.id === socket.fixedPartId))
        assert.ok(door.partIds.includes(socket.movingPartId))
        assert.ok(Math.abs(socket.axis.y) === 1)
      }
      for (const role of ['door-leaf', 'door-hinge-strap', 'door-handle-spindle', 'door-handle'])
        assert.ok(door.partIds.some(id => closed.plan.parts.find(part => part.id === id)?.role === role), role)
      const pane = closed.plan.parts.find(part => part.id === door.leafId)
      assert.ok(pane.colliderBounds)
      assert.ok(pane.colliderBounds.max.x > pane.colliderBounds.min.x)
      assert.ok(pane.colliderBounds.max.y > pane.colliderBounds.min.y)
      assert.ok(pane.colliderBounds.max.z > pane.colliderBounds.min.z)
      assert.equal(door.obstruction.id, pane.id)
      assert.ok(door.obstruction.colliderBounds)

      const axisVector = new Vector3(door.axis.x, door.axis.y, door.axis.z)
      const pivot = new Vector3(door.pivot.x, door.pivot.y, door.pivot.z)
      const posed = doorPose(door, 95, matrixTurn(pivot, axisVector, 95))
      for (let i = 0; i < 4; i++) {
        close(posed.corners[i].x, openDoor.corners[i].x, 1e-4)
        close(posed.corners[i].y, openDoor.corners[i].y, 1e-4)
        close(posed.corners[i].z, openDoor.corners[i].z, 1e-4)
      }
      assert.equal(posed.clearance.clearWidth, door.width)
      assert.ok(posed.obstruction.colliderBounds)
      assert.ok(posed.clearance.colliderBounds)

      const forward = new Vector3(axis[1].x - axis[0].x, 0, axis[1].z - axis[0].z).normalize()
      const outward = end === 'start' ? forward.clone().negate() : forward
      const threshold = new Vector3(door.threshold.x, door.threshold.y, door.threshold.z)
      const origin = threshold.clone().addScaledVector(outward, .75).add(new Vector3(0, 1.5, 0))
      const towardInside = outward.clone().negate()
      const closedHits = rayHits(closed, origin, towardInside, 1.2)
      assert.equal(closedHits[0]?.part?.role, 'door-leaf', 'closed sash intercepts the entrance ray')
      const openHits = rayHits(opened, origin, towardInside, 1.2)
      assert.equal(openHits.length, 0, '95 degree sash leaves a real path through the doorway')
      audit(closed); audit(opened)
    } finally { dispose(closed); dispose(opened) }
  }
})

test('roof vents leave a through opening when raised and keep a nonzero collision volume', () => {
  for (const profile of ['gable', 'arched']) for (const detail of ['full', 'low']) {
    const closed = buildGreenhouse('greenhouse', axis,
      { profile, roofVents: true, ventAngle: 0, detail }, terrain)
    const opened = buildGreenhouse('greenhouse', axis,
      { profile, roofVents: true, ventAngle: 45, detail }, terrain)
    try {
      const vent = closed.plan.greenhouse.vents[0]
      const openVent = opened.plan.greenhouse.vents[0]
      assert.equal(vent.angle, 0)
      assert.equal(openVent.angle, 45)
      assert.equal(vent.partIds.length, new Set(vent.partIds).size)
      assert.ok(vent.partIds.every(id => closed.plan.parts.some(part => part.id === id)), 'all moving vent parts exist')
      assert.equal(vent.sockets.length, 3)
      for (const socket of vent.sockets) {
        assert.ok(vent.partIds.includes(socket.movingPartId))
        assert.ok(vent.fixedPartIds.includes(socket.fixedPartId))
        assert.ok(vent.fixedPartIds.includes(socket.seatPartId))
      }
      assert.ok(openVent.clearance.height > .05, 'positive hinge rotation raises the free edge')
      assert.ok(openVent.clearance.horizontalInset > .01)
      assert.ok(openVent.clearance.bounds && openVent.clearance.colliderBounds)
      const pane = closed.plan.parts.find(part => part.id === vent.id)
      assert.ok(pane.colliderBounds)
      assert.ok(pane.colliderBounds.max.x > pane.colliderBounds.min.x)
      assert.ok(pane.colliderBounds.max.y > pane.colliderBounds.min.y)
      assert.ok(pane.colliderBounds.max.z > pane.colliderBounds.min.z)
      assert.ok(vent.obstruction.colliderBounds)

      const pivot = new Vector3(vent.pivot.x, vent.pivot.y, vent.pivot.z)
      const axisVector = new Vector3(vent.axis.x, vent.axis.y, vent.axis.z)
      const posed = ventPose(vent, 45, matrixTurn(pivot, axisVector, 45))
      for (let i = 0; i < 4; i++) {
        close(posed.corners[i].x, openVent.corners[i].x, 1e-4)
        close(posed.corners[i].y, openVent.corners[i].y, 1e-4)
        close(posed.corners[i].z, openVent.corners[i].z, 1e-4)
      }
      close(posed.clearance.height, openVent.clearance.height, 1e-4)
      assert.ok(posed.obstruction.colliderBounds)

      const average = (a, b) => new Vector3(a.x + b.x, a.y + b.y, a.z + b.z).multiplyScalar(.5)
      const rest = vent.restCorners.map(point => new Vector3(point.x, point.y, point.z))
      const hinge = average(rest[0], rest[1])
      const free = average(rest[2], rest[3])
      const closedPoint = hinge.clone().lerp(free, .5)
      const closedHits = rayHits(closed, closedPoint.clone().add(new Vector3(0, -.45, 0)), new Vector3(0, 1, 0), 1)
      assert.equal(closedHits[0]?.part?.role, 'roof-vent-leaf', 'closed vent blocks the roof ray')
      const openingPoint = hinge.clone().lerp(free, .9)
      const openHits = rayHits(opened, openingPoint.clone().add(new Vector3(0, -.45, 0)), new Vector3(0, 1, 0), 1)
      assert.equal(openHits.length, 0, 'raised sash leaves a real ray through the roof aperture')
      audit(closed); audit(opened)
    } finally { dispose(closed); dispose(opened) }
  }
})

test('world-Z greenhouses keep their hardware attached and clearances exact at both limits', () => {
  const zAxis = [{ x: 2.4, z: -4.3 }, { x: 2.4, z: 3.7 }]
  const slopedGround = (x, z) => .025 * x + .012 * z
  for (const [profile, doorAt, detail] of [['gable', 'start', 'full'], ['arched', 'end', 'low']]) {
    const closed = buildStructure('greenhouse', zAxis, {
      profile, door: 'leaf', doorAt, doorAngle: 0, roofVents: true, ventAngle: 0, detail,
    }, slopedGround)
    const opened = buildStructure('greenhouse', zAxis, {
      profile, door: 'leaf', doorAt, doorAngle: 95, roofVents: true, ventAngle: 45, detail,
    }, slopedGround)
    const rig = createMotionRig(closed)
    try {
      const target = rig.describe()
      rig.set({ door: 95, 'vent-0': 45 })
      const posed = rig.describe()
      assertRigPartsMatch(rig, opened, [
        ...closed.plan.greenhouse.door.partIds,
        ...closed.plan.greenhouse.vents[0].partIds,
      ])
      const contains = (outer, inner) =>
        inner.min.x >= outer.min.x - 1e-6 && inner.max.x <= outer.max.x + 1e-6 &&
        inner.min.y >= outer.min.y - 1e-6 && inner.max.y <= outer.max.y + 1e-6 &&
        inner.min.z >= outer.min.z - 1e-6 && inner.max.z <= outer.max.z + 1e-6
      for (const [actual, reference] of [
        [posed.greenhouse.door, opened.plan.greenhouse.door],
        [posed.greenhouse.vents[0], opened.plan.greenhouse.vents[0]],
      ]) {
        if (actual.width !== undefined) close(actual.clearance.clearWidth, reference.clearance.clearWidth)
        if (actual.clearance.height !== undefined) close(actual.clearance.height, reference.clearance.height)
        for (const [i, point] of actual.corners.entries()) {
          close(point.x, reference.corners[i].x, 1e-5)
          close(point.y, reference.corners[i].y, 1e-5)
          close(point.z, reference.corners[i].z, 1e-5)
        }
        assert.ok(actual.obstruction.colliderBounds)
        assert.ok(actual.clearance.colliderBounds)
      }
      assert.equal(target.greenhouse.door.clearance.clearWidth, 0)
      assert.equal(posed.greenhouse.door.clearance.clearWidth, posed.greenhouse.door.width)
      for (const plan of [closed.plan, opened.plan]) {
        const door = plan.greenhouse.door
        const allMoving = [...door.partIds, ...plan.greenhouse.vents[0].partIds]
        const parts = new Map(plan.parts.map(part => [part.id, part]))
        for (const id of allMoving) {
          const part = parts.get(id)
          assert.ok(part, id)
          const enclosure = door.partIds.includes(id) ? door.clearance : plan.greenhouse.vents[0].clearance
          assert.ok(contains(enclosure.bounds, part.bounds), id + ' is inside clearance bounds')
          assert.ok(contains(enclosure.colliderBounds, part.colliderBounds ?? part.bounds), id + ' is inside collider bounds')
        }
      }
      for (const id of [...posed.greenhouse.door.partIds, ...posed.greenhouse.vents[0].partIds]) {
        const collider = posed.colliders.find(item => item.id === id)
        assert.ok(collider, id + ' has a live collider')
        const box = new Box3(new Vector3(-.5, -.5, -.5), new Vector3(.5, .5, .5)).applyMatrix4(collider.matrix)
        const inner = { min: box.min, max: box.max }
        const enclosure = posed.greenhouse.door.partIds.includes(id)
          ? posed.greenhouse.door.clearance.colliderBounds
          : posed.greenhouse.vents[0].clearance.colliderBounds
        assert.ok(contains(enclosure, inner), id + ' collider stays inside moved clearance bounds')
      }
      audit(closed, slopedGround); audit(opened, slopedGround)
    } finally { rig.dispose(); closed.dispose(); opened.dispose() }
  }
})

test('the sill clears the surveyed swing at either end, including a rise outside the frame', () => {
  const ends = [{x:-3,z:0},{x:3,z:0}]
  for (const doorAt of ['start','end']) {
    const sign = doorAt==='start' ? -1 : 1
    const rise = (x,z) => Math.max(0,sign*x-3)*.10
    const options = {door:'leaf',doorAt}
    const m = buildStructure('greenhouse',ends,options,rise), rig = createMotionRig(m)
    try {
      const sill = m.plan.greenhouse.door.threshold
      assert.ok(sill.y>.1)
      const walk = m.plan.surfaces.find(s=>s.id===m.plan.parts.find(p=>p.role==='door-sill').id)
      assert.ok(walk.points.every(p=>p.y===sill.y))
      for (let angle=0;angle<=95;angle+=2.5) {
        rig.set({door:angle})
        const door = rig.describe().greenhouse.door
        assert.deepEqual(door.threshold,sill)
        for (const p of door.corners) assert.ok(p.y>rise(p.x,p.z)+.015)
      }
      assert.throws(()=>buildStructure('greenhouse',ends,options,(x,z)=>rise(x,z)*5),/clear its swing/)
    } finally { rig.dispose();m.dispose() }
  }
})
test('glass and film use one translucent, double-sided batch without opaque shadows', () => {
  const glass = buildGreenhouse('greenhouse', axis, { profile: 'gable' }, terrain)
  const membrane = buildGreenhouse('greenhouse', axis, { profile: 'tunnel' }, terrain)
  const vent = buildGreenhouse('greenhouse', axis, { profile: 'arched', roofVents: true }, terrain)
  try {
    const glassMesh = glass.group.getObjectByName('glass')
    const filmMesh = membrane.group.getObjectByName('film')
    assert.ok(glassMesh.material.transparent && filmMesh.material.transparent)
    assert.equal(glassMesh.material.side, DoubleSide)
    assert.equal(filmMesh.material.side, DoubleSide)
    assert.equal(glassMesh.castShadow, false)
    assert.equal(filmMesh.castShadow, false)
    assert.ok(vent.plan.parts.some(part => part.role === 'roof-vent-leaf'))
    assert.equal(vent.plan.greenhouse.vents.length, 1)
    audit(vent)
  } finally { dispose(glass); dispose(membrane); dispose(vent) }
})

test('low detail preserves support and entrance layout while reducing arch geometry', () => {
  const full = buildGreenhouse('greenhouse', axis, { profile: 'tunnel', detail: 'full', seed: 33 }, terrain)
  const low = buildGreenhouse('greenhouse', axis, { profile: 'tunnel', detail: 'low', seed: 33 }, terrain)
  try {
    const fullTriangles = audit(full), lowTriangles = audit(low)
    assert.ok(lowTriangles < fullTriangles)
    assert.deepEqual(low.plan.footings, full.plan.footings)
    assert.deepEqual(low.plan.connectors, full.plan.connectors)
    assert.deepEqual(low.plan.greenhouse.sections, full.plan.greenhouse.sections)
  } finally { dispose(full); dispose(low) }
})

test('seeded pane tint is deterministic and bounded dimensions are enforced', () => {
  const a = buildGreenhouse('greenhouse', axis, { seed: 31 }, terrain)
  const b = buildGreenhouse('greenhouse', axis, { seed: 31 }, terrain)
  const c = buildGreenhouse('greenhouse', axis, { seed: 32 }, terrain)
  try {
    const color = model => [...model.group.getObjectByName('glass').geometry.attributes.color.array]
    assert.deepEqual(color(a), color(b))
    assert.notDeepEqual(color(a), color(c))
  } finally { dispose(a); dispose(b); dispose(c) }

  assert.throws(() => buildGreenhouse('greenhouse', [{ x: 0, z: 0 }, { x: 2, z: 0 }]), /3 and 20/)
  assert.throws(() => buildGreenhouse('greenhouse', axis, { profile: 'barrel' }), /profile/)
  assert.throws(() => buildGreenhouse('greenhouse', axis, { width: 11 }), /width/)
  assert.throws(() => buildGreenhouse('greenhouse', axis, { height: 2, eaveHeight: 1.8 }), /0.35/)
  assert.throws(() => buildGreenhouse('greenhouse', axis, { doorAt: 'middle' }), /doorAt/)
  assert.throws(() => buildGreenhouse('greenhouse', axis, { doorAngle: -1 }), /doorAngle/)
  assert.throws(() => buildGreenhouse('greenhouse', axis, { doorAngle: 96 }), /doorAngle/)
  assert.throws(() => buildGreenhouse('greenhouse', axis, { ventAngle: 46 }), /ventAngle/)
  assert.throws(() => buildGreenhouse('greenhouse', axis, { roofVents: true, profile: 'tunnel' }), /glazed/)
  assert.throws(() => buildGreenhouse('greenhouse', axis, {}, () => Number.NaN), /finite elevations/)
})
