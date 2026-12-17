import test from 'node:test'
import assert from 'node:assert/strict'
import { Euler, Matrix4, Vector3 } from 'three'
import { buildStructure, createMotionRig, createWalkSurface, describePlacement } from 'konstruktjs'

const points = [{x:2.1, z:-1.55}, {x:5.25, z:1.04}]
const remote = points.map(p => ({x:p.x + 82011, z:p.z - 68030}))
const plot = new Matrix4().makeRotationFromEuler(new Euler(.18, -.84, .21)).setPosition(8200, -6.5, 2700)
const near = (a,b,eps=1e-8) => assert.ok(Math.abs(a-b) < eps, a + ' vs ' + b)
const v = p => new Vector3().copy(p)
const center = pts => pts.reduce((p,q) => p.add(q), new Vector3()).divideScalar(pts.length)
const build = (kind,o,p=points) => buildStructure(kind,p,o,(x,z) => 5 + .035*Math.sin(x) - .042*Math.cos(z))

// Reconstitute each section in material order. Also checks source meshes
// with survey-origin offsets and the non-indexed play-frame batches.
function sameGeometry(rig, reference) {
  rig.group.updateMatrixWorld(true)
  reference.group.updateMatrixWorld(true)
  const offsets = new Map(), p = new Vector3(), q = new Vector3()
  for (const part of reference.plan.parts) {
    const channel = rig.channels.find(c => c.partIds.includes(part.id))
    const parent = channel ? rig.group.getObjectByName(channel.id) : rig.group
    const a = parent.children.find(m => m.isMesh && m.name === part.material)
    const b = reference.group.children.find(m => m.name === part.material)
    assert.ok(a && b, part.id)
    const start = offsets.get(a) ?? 0
    let error = 0
    for (let n = 0; n < part.triangleCount * 3; n++) {
      const j = part.triangleStart * 3 + n
      p.fromBufferAttribute(a.geometry.attributes.position, a.geometry.index?.array[start + n] ?? start + n).applyMatrix4(a.matrixWorld)
      q.fromBufferAttribute(b.geometry.attributes.position, b.geometry.index?.array[j] ?? j).applyMatrix4(b.matrixWorld)
      error = Math.max(error, p.distanceTo(q))
    }
    assert.ok(error < 3e-6, part.id + ' deviates by ' + error)
    offsets.set(a, start + part.triangleCount * 3)
  }
  let triangles = 0
  rig.group.traverse(m => {
    if (!m.isMesh) return
    const n = m.geometry.index?.count ?? m.geometry.attributes.position.count
    assert.equal(offsets.get(m), n)
    triangles += n / 3
  })
  assert.equal(triangles, reference.stats.triangles)
}

for (const detail of ['low','full']) {
  test('suspension ropes and seat rotate as one about the surveyed beam – ' + detail, () => {
    const o = {detail, mode:'swing', seatCount:2, angle:-28}
    const m = build('playFrame',o,remote), target = build('playFrame',{...o,angle:43},remote)
    m.group.applyMatrix4(plot)
    target.group.applyMatrix4(plot)
    const rig = createMotionRig(m)
    try {
      assert.deepEqual(rig.channels.map(c => [c.id,c.unit,c.initial]), [['seat-0','deg',-28],['seat-1','deg',-28]])
      rig.set({'seat-0':43, 'seat-1':43})
      sameGeometry(rig,target)
      const fixed = rig.describe(plot,p => p.role==='swing-seat')
      rig.set({'seat-1':-45})
      const pose = rig.describe(plot,p => p.role==='swing-seat')
      assert.deepEqual(pose.playFrame.seats.map(s => s.angle), [43,-45])
      assert.deepEqual(fixed.playFrame.seats.map(s => s.angle), [43,43])
      assert.deepEqual(fixed.colliders[0],pose.colliders[0])
      assert.equal(pose.colliders.length,2)
      for (const [i,s] of pose.playFrame.seats.entries()) {
        const c = pose.colliders[i]
        near(v(c.center).distanceTo(s.pivot), s.ropeLength)
        near(v(c.center).sub(s.pivot).dot(s.axis), 0)
        near(new Vector3().setFromMatrixPosition(c.matrix).distanceTo(c.center),0)
      }
      rig.reset()
      sameGeometry(rig,m)
      assert.deepEqual(rig.describe(plot),describePlacement(m.plan,plot))
    } finally { rig.dispose(); target.dispose(); m.dispose() }
  })

  test('both shutters lift with their battens, leaving guides fixed – ' + detail, () => {
    const o = {detail, mode:'sluice', gateLifts:[.55,.09]}
    const m = build('vault',o,remote), target = build('vault',{...o,gateLifts:[0,.42]},remote)
    const rig = createMotionRig(m)
    try {
      const base = describePlacement(m.plan,plot)
      rig.set({'gate-0':0, 'gate-1':.42})
      sameGeometry(rig,target)
      const site = rig.describe(plot)
      for (const [i,g] of site.vault.gates.entries()) {
        assert.deepEqual(g.blockingPlane,site.vault.soffit[g.soffitIndex])
        near(g.lift, [0,.42][i])
        assert.equal(g.partIds.length,g.planks.length + 4)
      }
      for (const [i,c] of site.colliders.entries()) {
        const channel = rig.channels.find(s => s.partIds.includes(c.id))
        const before = base.colliders[i]
        if (channel) {
          const delta = new Vector3(0,channel.value-channel.initial,0).applyMatrix4(plot).sub(new Vector3().setFromMatrixPosition(plot))
          near(v(before.center).add(delta).distanceTo(c.center),0)
        } else assert.deepEqual(c,before)
      }
      assert.equal(m.plan.vault.gates[0].lift,.55)
      rig.reset()
      assert.deepEqual(rig.describe(plot),base)
    } finally { rig.dispose(); target.dispose(); m.dispose() }
  })
}

for (const [profile,doorAt,detail] of [['gable','start','full'],['arched','end','low'],['tunnel','end','full']]) {
  test('hinged glazing retains its sockets and collision data on a rotated plot – ' + profile, () => {
    const vent = profile !== 'tunnel'
    const options = {detail, profile, door:'leaf', doorAt, doorAngle:15, roofVents:vent,
      ...(vent?{ventAngle:11}:{skin:'film'})}
    const m = build('greenhouse',options,remote)
    const target = build('greenhouse',{...options,doorAngle:85,...(vent?{ventAngle:39}:{})},remote)
    const rig = createMotionRig(m)
    try {
      const initial = rig.describe(plot)
      assert.deepEqual(rig.channels.map(c=>c.id),vent?['door','vent-0']:['door'])
      rig.set({door:85,...(vent?{'vent-0':39}:{})})
      const posed = rig.describe(plot), g = posed.greenhouse, ref = describePlacement(target.plan,plot).greenhouse
      assert.equal(g.door.angle,85)
      near(g.door.clearance.clearWidth,ref.door.clearance.clearWidth)
      assert.deepEqual(g.door.sockets,initial.greenhouse.door.sockets)
      assert.deepEqual(g.floorSections,initial.greenhouse.floorSections)
      if (vent) near(g.vents[0].clearance.height,ref.vents[0].clearance.height)
      for (const [i,leaf] of [g.door,...g.vents].entries()) {
        const match = [ref.door,...ref.vents][i]
        assert.ok(posed.colliders.some(c=>c.id===leaf.obstruction.id))
        for (const key of ['corners','glazingCorners']) for (const [j,p] of leaf[key].entries())
          near(v(p).distanceTo(match[key][j]),0)
        for (const s of leaf.sockets) {
          near(v(s.pivot).sub(leaf.pivot).cross(leaf.axis).length(),0)
          assert.ok(!leaf.partIds.includes(s.fixedPartId))
          assert.ok(leaf.partIds.includes(s.movingPartId))
        }
      }
      sameGeometry(rig,target)
      assert.throws(()=>rig.set({door:0,'vent-0':46}))
      assert.equal(rig.channels[0].value,85)
      rig.reset()
      assert.deepEqual(rig.describe(plot),initial)
    } finally { rig.dispose(); target.dispose(); m.dispose() }
  })
}

test('a vent-only rig leaves the open threshold and entrance connector untouched', () => {
  const m = build('greenhouse',{door:'open',roofVents:true})
  const rig = createMotionRig(m)
  try {
    assert.deepEqual(rig.channels.map(c=>c.id),['vent-0'])
    rig.set({'vent-0':40})
    const site = rig.describe()
    assert.equal(site.greenhouse.door.corners,null)
    assert.equal(site.greenhouse.door.obstruction,null)
    assert.deepEqual(site.connectors,describePlacement(m.plan).connectors)
    assert.ok(site.greenhouse.vents[0].clearance.height>0)
  } finally { rig.dispose(); m.dispose() }
})
test('replacing a gate pose atomically changes headroom, preserves the deck and samples actual water', () => {
  const m = build('vault',{mode:'sluice'}), rig = createMotionRig(m)
  const pose = new Matrix4().makeRotationY(.8).setPosition(100, 8, 41)
  const data = rig.describe(pose,()=>false), floor = data.vault.floorY
  const walk = createWalkSurface({heightAt:()=>0, waterAt:floor+.15}, {bodyHeight:.36})
  const [a,b] = data.vault.gates.map(g => center(g.blockingPlane))
  const probe = p => walk.sample(p.x,p.z,floor)
  try {
    walk.add('sluice',data)
    const deck = walk.sample(a.x,a.z)
    assert.equal(deck.role,'deck')
    assert.ok(probe(a).blocked && probe(b).blocked)
    rig.set({'gate-0':.6})
    assert.equal(probe(a).blocked,true)
    walk.replace('sluice',rig.describe(pose,()=>false))
    assert.equal(probe(a).blocked,false)
    assert.equal(probe(a).mode,'wade')
    near(probe(a).headroom,.6)
    assert.equal(probe(b).blocked,true)
    assert.deepEqual(walk.sample(a.x,a.z),deck)
    assert.throws(()=>walk.replace('sluice',{surfaces:[]}),/walkable/)
    assert.throws(()=>walk.replace('missing',data),/existing/)
    near(probe(a).headroom,.6)
    walk.replace('sluice',{surfaces:data.surfaces.filter(s=>s.role==='channel-floor')})
    assert.equal(probe(b).headroom,Infinity)
  } finally { rig.dispose(); m.dispose() }
})

test('rig owns only compact geometry, reset is exact and invalid commands are atomic', () => {
  const m = build('playFrame',{mode:'swing',seatCount:2,angle:9})
  const rig = createMotionRig(m), source = m.group.children
  const owned = [], materials = new Set(source.map(m=>m.material))
  let releases = 0, touched = 0
  for (const mesh of source) {
    mesh.geometry.addEventListener('dispose',()=>touched++)
    mesh.material.addEventListener('dispose',()=>touched++)
  }
  rig.group.traverse(mesh=>{
    if (!mesh.isMesh) return
    assert.ok(materials.has(mesh.material))
    assert.ok(source.every(s=>s.geometry!==mesh.geometry))
    owned.push(mesh.geometry)
    mesh.geometry.addEventListener('dispose',()=>releases++)
  })
  try {
    for (const bad of [null, [], {'seat-0':0,'seat-1':56}, {'seat-0':0,other:7}, {'seat-0':NaN},{'seat-0':Infinity}]) {
      assert.throws(()=>rig.set(bad))
      assert.deepEqual(rig.channels.map(c=>c.value),[9,9])
    }
    for (let i=0;i<1000;i++) rig.set({'seat-0':45*Math.sin(i/23)})
    rig.reset()
    sameGeometry(rig,m)
    rig.group.traverse(o=>{if(o.isMesh)assert.ok(owned.includes(o.geometry))})
    assert.throws(()=>rig.describe(new Matrix4().makeScale(1,2,1)),/rigid/)
    rig.dispose(); rig.dispose()
    assert.equal(releases,owned.length)
    assert.equal(touched,0)
    assert.throws(()=>rig.set({'seat-0':0}),/disposed/)
    assert.throws(()=>rig.reset(),/disposed/)
    assert.throws(()=>rig.describe(),/disposed/)
  } finally { rig.dispose(); m.dispose() }
})

test('invalid layouts cannot split model batches or move more than the surveyed stroke', () => {
  const m = build('vault',{mode:'sluice',springHeight:1.2,gateHeight:.9,gateLifts:[.22,0]}), rig = createMotionRig(m)
  const bare = build('playFrame',{mode:'arch'})
  try {
    assert.equal(rig.channels[1].max,.22)
    rig.set({'gate-1':.22})
    assert.equal(rig.describe().vault.gates[1].lift,.22)
    assert.throws(()=>rig.set({'gate-1':.221}),/between/)
    for (const gateLifts of [[1], [1,.4], [NaN,.1], [0,undefined], [0,0,0], null])
      assert.throws(()=>build('vault',{mode:'sluice',gateLifts}))
    assert.throws(()=>build('vault',{mode:'passage',gateLifts:[0,0]}),/sluice/)
    assert.throws(()=>build('vault',{mode:'sluice',gateLift:.1,gateLifts:[0,0]}),/pair/)
    assert.throws(()=>createMotionRig(bare),/moving parts/)
    m.plan.vault.gates[1].partIds.push(m.plan.vault.gates[0].partIds[0])
    assert.throws(()=>createMotionRig(m),/only one channel/)
    m.plan.vault.gates[1].partIds.pop()
    m.plan.parts[0].triangleStart++
    assert.throws(()=>createMotionRig(m),/range/)
  } finally { rig.dispose(); bare.dispose(); m.dispose() }
})
