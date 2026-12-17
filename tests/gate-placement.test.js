import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Euler, Matrix4, Vector3 } from 'three'
import { buildStructure, createGateRig, describePlacement } from 'konstruktjs'

const cases = [
  {kind:'yardFence',points:[{x:86995,z:-78001.2},{x:87005,z:-77998.8}],
    options:{gate:'double',gateAngle:23,secondAngle:-17,detail:'low'},angles:[70,-80]},
  {kind:'estateFence',points:[{x:104,z:17},{x:113,z:21}],
    options:{gate:'double',gateAngle:-14,secondAngle:29,detail:'low'},angles:[68,-75]},
  {kind:'gardenPortal',points:[{x:18,z:-9},{x:27,z:-5}],
    options:{gate:'double',gateAngle:37,secondAngle:-23,detail:'low'},angles:[70,-61]},
  {kind:'post-rail',points:[{x:97632,z:-4},{x:97635.14,z:-2.7}],
    options:{layout:'gate',posts:'none'},angles:[42]}
]
const siteMatrix = new Matrix4().makeRotationFromEuler(new Euler(.37,-.42,.19)).setPosition(14,3,-7)
const vector = p => new Vector3(p.x,p.y,p.z)
const closePoint = (a,b,epsilon=5e-5) =>
  assert.ok(vector(a).distanceTo(vector(b))<epsilon,`${JSON.stringify(a)} vs ${JSON.stringify(b)}`)
const center = bounds => new Box3(vector(bounds.min),vector(bounds.max)).getCenter(new Vector3())
const boundsOf = part => part.colliderBounds ?? part.bounds
const collider = (site,id) => site.colliders.find(box=>box.id===id)
const opening = (site,id) => site.openings.find(item=>item.id===id)

function staticHardware(model,movingIds) {
  return model.plan.parts.find(part=>!movingIds.has(part.id)
    && (part.role==='hinge-bracket'||part.id==='gate-keeper')
    && Math.min(boundsOf(part).max.x-boundsOf(part).min.x,
      boundsOf(part).max.y-boundsOf(part).min.y,
      boundsOf(part).max.z-boundsOf(part).min.z)>1e-6)
}

test('gate placement describes the live leaves and boxes in a rigid site frame',()=>{
  for(const entry of cases){
    const model=buildStructure(entry.kind,entry.points,entry.options)
    const rig=createGateRig(model)
    const gate=model.plan.gates[0]
    const movingIds=new Set(gate.leaves.flatMap(leaf=>leaf.partIds))
    const planBefore=JSON.stringify(model.plan)
    try{
      const rest=rig.describe(siteMatrix)
      assert.deepEqual(rest,describePlacement(model.plan,siteMatrix))
      assert.notEqual(rest.colliders,rig.describe(siteMatrix).colliders)
      const restSnapshot=JSON.stringify(rest)
      const movingPart=model.plan.parts.find(part=>movingIds.has(part.id)
        && collider(rest,part.id)?.size.x>1e-6
        && collider(rest,part.id)?.size.y>1e-6
        && collider(rest,part.id)?.size.z>1e-6)
      assert.ok(movingPart,entry.kind+' has a moving collider')
      const fixed=staticHardware(model,movingIds)
      assert.ok(fixed,entry.kind+' has fixed hinge or keeper hardware')
      const fixedAtRest=rig.describe(siteMatrix,part=>part.id===fixed.id)
      assert.deepEqual(fixedAtRest.colliders.map(box=>box.id),[fixed.id])

      rig.setAngles(...entry.angles)
      const live=rig.describe(siteMatrix)
      const liveGate=opening(live,gate.id)
      assert.ok(liveGate,entry.kind+' opening')
      assert.equal(liveGate.clearWidth,rig.clearWidth)
      for(const [i,leaf] of rig.leaves.entries()){
        const placed=liveGate.leaves[i]
        assert.equal(placed.angle,leaf.angle)
        closePoint(placed.hinge,vector(leaf.hinge).applyMatrix4(siteMatrix))
        closePoint(placed.tip,vector(leaf.tip).applyMatrix4(siteMatrix))
      }

      // The box center follows the actual live mesh transform, then the site
      // placement applies once. Its oriented box also contains a live vertex.
      const ownerIndex=gate.leaves.findIndex(leaf=>leaf.partIds.includes(movingPart.id))
      const owner=rig.leaves[ownerIndex]
      rig.group.updateMatrixWorld(true)
      const batch=owner.group.children.find(mesh=>mesh.isMesh&&mesh.name===movingPart.material)
      const sourceBatch=model.group.children.find(mesh=>mesh.isMesh&&mesh.name===movingPart.material)
      assert.ok(batch,entry.kind+' moving material batch')
      assert.ok(sourceBatch,entry.kind+' source material batch')
      const actualCenter=center(boundsOf(movingPart)).sub(sourceBatch.position)
        .applyMatrix4(batch.matrixWorld).applyMatrix4(siteMatrix)
      const movingBox=collider(live,movingPart.id)
      assert.ok(movingBox)
      closePoint(movingBox.center,actualCenter)
      const filtered=rig.describe(siteMatrix,part=>part.id===movingPart.id)
      assert.deepEqual(filtered.colliders.map(box=>box.id),[movingPart.id])
      closePoint(filtered.colliders[0].center,movingBox.center)

      // Moving the gate cannot change a prior snapshot or a post-mounted hinge.
      assert.equal(JSON.stringify(rest),restSnapshot)
      assert.deepEqual(rig.describe(siteMatrix,part=>part.id===fixed.id).colliders,fixedAtRest.colliders)
      assert.equal(JSON.stringify(model.plan),planBefore)

      const initial=gate.leaves.map(leaf=>leaf.angle)
      rig.setAngles(initial[0],initial[1]??initial[0])
      const reset=rig.describe(siteMatrix)
      for(const [i,leaf] of gate.leaves.entries()){
        assert.equal(opening(reset,gate.id).leaves[i].angle,leaf.angle)
        closePoint(opening(reset,gate.id).leaves[i].tip,
          vector(leaf.tip).applyMatrix4(siteMatrix))
      }
      rig.dispose()
      assert.throws(()=>rig.describe(siteMatrix),/disposed/)
    }finally{
      rig.dispose()
      model.dispose()
    }
  }
})

test('measured infill and the retracting latch track the real moving leaf',()=>{
  const entry=cases.at(-1),model=buildStructure(entry.kind,entry.points,entry.options),rig=createGateRig(model)
  const [leaf]=model.plan.gates[0].leaves
  const baseInfill=model.plan.joinery.infill
  const latch=model.plan.parts.find(part=>part.id==='gate-latch')
  const keeper=model.plan.parts.find(part=>part.id==='gate-keeper')
  const originalLatchCenter=center(boundsOf(latch))
  try{
    const rest=rig.describe(siteMatrix)
    const initialSnapshot=JSON.stringify(rest)
    rig.setAngles(42)
    const live=rig.describe(siteMatrix)
    const dynamic=live.joinery.infill
    rig.group.updateMatrixWorld(true)
    const pivot=rig.leaves[0].group.position
    const turn=new Matrix4().makeTranslation(pivot.x,pivot.y,pivot.z)
      .multiply(new Matrix4().makeRotationY(rig.leaves[0].group.rotation.y))
      .multiply(new Matrix4().makeTranslation(-pivot.x,-pivot.y,-pivot.z))
    for(const key of ['from','to'])
      closePoint(dynamic[key],vector(baseInfill[key]).applyMatrix4(turn).applyMatrix4(siteMatrix))
    const normal=vector(baseInfill.normal).transformDirection(turn).transformDirection(siteMatrix)
    closePoint(dynamic.normal,normal)

    const latchMesh=rig.group.getObjectByName('gate-latch')
    const sourceMetal=model.group.children.find(mesh=>mesh.isMesh&&mesh.name===latch.material)
    assert.ok(latchMesh)
    assert.ok(sourceMetal)
    const latchBox=collider(live,'gate-latch')
    const localLatchCenter=originalLatchCenter.clone().sub(sourceMetal.position)
    closePoint(latchBox.center,localLatchCenter.clone().applyMatrix4(latchMesh.matrixWorld).applyMatrix4(siteMatrix))
    const withoutSlide=originalLatchCenter.clone().applyMatrix4(turn)
    const withSlide=localLatchCenter.clone().applyMatrix4(latchMesh.matrixWorld)
    const slide=withSlide.clone().sub(withoutSlide)
    const tip=vector(model.plan.joinery.latch.position).applyMatrix4(turn).add(slide)
    closePoint(live.joinery.latch.position,tip.applyMatrix4(siteMatrix))
    assert.deepEqual(live.joinery.latch.mountPoint,rest.joinery.latch.mountPoint)
    assert.ok(Math.abs(slide.length()-.001)<1e-7,'the latch retracts by 1 mm')
    const expectedSlide=new Vector3(-model.plan.joinery.tangent.x,0,-model.plan.joinery.tangent.z)
      .applyMatrix4(new Matrix4().makeRotationY(rig.leaves[0].group.rotation.y)).normalize()
    assert.ok(slide.clone().normalize().distanceTo(expectedSlide)<1e-6)
    assert.equal(opening(live,model.plan.gates[0].id).clearWidth,rig.clearWidth)
    assert.ok(rig.clearWidth>0)
    assert.equal(JSON.stringify(rest),initialSnapshot)
    const fixed=rig.describe(siteMatrix,part=>part.id===keeper.id)
    assert.equal(fixed.colliders.length,1)
    assert.equal(fixed.colliders[0].id,keeper.id)
    rig.setAngles(0)
    const reset=rig.describe(siteMatrix)
    closePoint(reset.joinery.infill.from,rest.joinery.infill.from)
    closePoint(reset.joinery.infill.to,rest.joinery.infill.to)
    assert.equal(vector(collider(reset,'gate-latch').center)
      .distanceTo(vector(collider(rest,'gate-latch').center)),0)
  }finally{
    rig.dispose()
    model.dispose()
  }
})
