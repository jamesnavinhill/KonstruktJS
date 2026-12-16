import test from 'node:test'
import assert from 'node:assert/strict'
import { Euler, Group, Matrix4, Vector3 } from 'three'
import { buildStructure, createGateRig } from 'konstruktjs'

const line = [{x: -3.72, z: .4}, {x: 4.71, z: 3.4}, {x: 5.1, z: 5.4}]
const slope = (x, z) => .16 * x - .048 * z + .028 * Math.sin(x * 2.7)
const site = new Matrix4().makeRotationFromEuler(new Euler(.21, -.76, -.18)).setPosition(101, -5, 37)
function build(options) {
  const model = buildStructure('yardFence', line, options, slope)
  model.group.applyMatrix4(site)
  return model
}
function meshes(group) {
  const list = []
  group.traverse(object => { if (object.isMesh) list.push(object) })
  return list
}

// Compare each indexed corner in the original material/part order. This also
// exercises the small fasteners, radial seams and both halves of each hinge.
function compare(rig, reference) {
  reference.group.updateMatrixWorld(true)
  rig.group.updateMatrixWorld(true)
  const [gate] = reference.plan.gates
  assert.equal(rig.clearWidth, gate.clearWidth)
  for (const [i, leaf] of gate.leaves.entries()) {
    const current = rig.leaves[i]
    assert.equal(current.angle, leaf.angle)
    assert.deepEqual(current.hinge, leaf.hinge)
    assert.ok(new Vector3().copy(current.tip).distanceTo(leaf.tip) < 1e-10)
    assert.ok(current.group.position.distanceTo(leaf.hinge) < 1e-10)
  }
  const offsets = new Map(), p = new Vector3(), q = new Vector3()
  for (const part of reference.plan.parts) {
    const leaf = rig.leaves.find(l => l.id === part.parent)
    const actual = (leaf?.group ?? rig.group).children.find(m => m.isMesh && m.name === part.material)
    const expected = reference.group.children.find(m => m.name === part.material)
    const a = actual.geometry, b = expected.geometry
    const start = offsets.get(actual) ?? 0
    for (let n = 0; n < part.triangleCount * 3; n++) {
      const i = a.index.array[start + n], j = b.index.array[3 * part.triangleStart + n]
      p.fromBufferAttribute(a.attributes.position, i).applyMatrix4(actual.matrixWorld)
      q.fromBufferAttribute(b.attributes.position, j).applyMatrix4(expected.matrixWorld)
      assert.ok(p.distanceTo(q) < 2e-6, part.id)
      p.fromBufferAttribute(a.attributes.normal, i).transformDirection(actual.matrixWorld)
      q.fromBufferAttribute(b.attributes.normal, j).transformDirection(expected.matrixWorld)
      assert.ok(p.distanceTo(q) < 2e-6, part.id)
      for (const key of ['uv', 'color']) {
        const first = a.attributes[key], second = b.attributes[key]
        for (let k = 0; k < first.itemSize; k++)
          assert.ok(Math.abs(first.array[first.itemSize * i + k] - second.array[second.itemSize * j + k]) < 1e-6, part.id)
      }
    }
    offsets.set(actual, start + part.triangleCount * 3)
  }
  for (const mesh of meshes(rig.group)) assert.equal(offsets.get(mesh), mesh.geometry.index.count)
}

test('live leaves match a fresh static build on a tilted, sloping site', () => {
  for (const [gate, style, detail] of [['double','picket','full'], ['double','stake','low'], ['single','board','full']]) {
    const options = {gate, style, detail, gateAngle: 43, secondAngle: -59}
    const source = build(options)
    const rig = createGateRig(source)
    compare(rig, source)
    for (const [gateAngle, secondAngle] of [[-105, 105], [27, -64], [90], [0]]) {
      const reference = build({...options, gateAngle, secondAngle})
      rig.setAngles(gateAngle, secondAngle)
      compare(rig, reference)
      reference.dispose()
    }
    rig.dispose()
    source.dispose()
  }
})

test('angle changes preserve buffers and the source, disposal releases only the owned geometries', () => {
  const source = build({gate: 'double'})
  const scene = new Group().add(source.group)
  const original = structuredClone(source.plan)
  const rig = createGateRig(source)
  assert.equal(rig.group.parent, null)
  const pieces = meshes(rig.group)
  const tips = rig.leaves.map(l => l.tip)
  const positionBuffers = pieces.map(m => m.geometry.attributes.position.array)
  const indices = pieces.map(m => m.geometry.index.array)
  assert.equal(pieces.reduce((n, m) => n + m.geometry.index.count / 3, 0), source.stats.triangles)
  assert.equal(pieces.reduce((n, m) => n + m.geometry.attributes.position.count, 0), source.stats.vertices)
  assert.equal(pieces.length, 6)
  let released = 0, borrowed = 0
  for (const mesh of meshes(source.group)) {
    mesh.material.addEventListener('dispose', () => borrowed++)
    mesh.geometry.addEventListener('dispose', () => borrowed++)
    assert.ok(pieces.filter(p => p.name === mesh.name).every(p => p.material === mesh.material))
  }
  for (const piece of pieces) piece.geometry.addEventListener('dispose', () => released++)
  for (let i = 0; i < 500; i++) rig.setAngles(105 * Math.sin(i), 90 * Math.cos(i))
  meshes(rig.group).forEach((m, i) => {
    assert.equal(m.geometry.attributes.position.array, positionBuffers[i])
    assert.equal(m.geometry.index.array, indices[i])
  })
  rig.leaves.forEach((l, i) => assert.equal(l.tip, tips[i]))
  assert.deepEqual(source.plan, original)
  rig.dispose()
  rig.dispose()
  assert.equal(released, pieces.length)
  assert.equal(borrowed, 0)
  assert.equal(source.group.parent, scene)
  assert.throws(() => rig.setAngles(37), /disposed/)
  source.dispose()
  assert.equal(borrowed, 4)
})

test('invalid inputs cannot split a stale plan or move only one leaf', () => {
  const noGate = build({gate: 'none'})
  for (const input of [null, {}, noGate]) assert.throws(() => createGateRig(input), /yardFence/)
  noGate.dispose()
  const source = build({gate: 'double'})
  const rig = createGateRig(source)
  for (const args of [[106], [57, -106], [NaN], [21, Infinity], ['90']]) {
    assert.throws(() => rig.setAngles(...args), /angle/)
    assert.equal(rig.clearWidth, 0)
    assert.deepEqual(rig.leaves.map(l => l.angle), [0, 0])
  }
  source.plan.parts[0].triangleStart++
  assert.throws(() => createGateRig(source), /range/)
  source.plan.parts[0].triangleStart--
  const [a, b] = source.plan.gates[0].leaves
  b.partIds.push(a.partIds[0])
  assert.throws(() => createGateRig(source), /two leaves/)
  rig.dispose()
  source.dispose()
})

test('a remote portal keeps the masonry and hinge pin fixed at every angle',()=>{
  const path=[{x:86995,z:-78001.2},{x:87005,z:-77998.8}]
  const opt={gate:'double',door:'oak',parapet:'iron',detail:'low',side:'left'}
  const ground=(x,z)=>91+.04*(x-87000)-.015*(z+78000)
  const portal=buildStructure('gardenPortal',path,opt,ground)
  const rig=createGateRig(portal)
  const stone=rig.group.getObjectByName('stone').geometry
  assert.notEqual(stone.attributes.position.array,portal.group.getObjectByName('stone').geometry.attributes.position.array)
  compare(rig,portal)
  for(const [gateAngle,secondAngle] of [[90,-90],[-48,34]]) {
    const posed=buildStructure('gardenPortal',path,{...opt,gateAngle,secondAngle},ground)
    rig.setAngles(gateAngle,secondAngle)
    compare(rig,posed)
    posed.dispose()
  }
  rig.dispose()
  portal.dispose()
})
