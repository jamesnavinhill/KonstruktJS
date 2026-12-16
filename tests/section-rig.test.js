import test from 'node:test'
import assert from 'node:assert/strict'
import { Matrix4, Vector3 } from 'three'
import { buildStructure, createAssemblyRig, createGateRig, describePlacement, planFenceSection } from 'konstruktjs'

const vec=p=>new Vector3().copy(p)
const near=(a,b,tol=2e-6)=>assert.ok(Math.abs(a-b)<tol,`${a} vs ${b}`)
function path(span,angle=0,offset=0){
  return [{x:offset,z:0},{x:offset+span*Math.cos(angle),z:span*Math.sin(angle)}]
}
const corners=group=>{
  const out=[]
  group.updateWorldMatrix(true,true)
  group.traverse(o=>{
    if(!o.isMesh)return
    const {index,attributes:{position:p}}=o.geometry
    for(let i=0;i<(index?.count??p.count);i++)
      out.push(new Vector3().fromBufferAttribute(p,index?.array[i]??i).applyMatrix4(o.matrixWorld))
  })
  return out
}

test('A measured wicket or carriage leaf clears both fixed fittings throughout its one-way swing',()=>{
  for(const [span,angle,offset] of [[1.01,0,0],[1.26,.32,0],[3.24,2.77,0],[3.96,-1.47,97632]]){
    const points=path(span,angle,offset)
    for(const posts of ['both','none']){
      const m=buildStructure('post-rail',points,{layout:'gate',posts})
      const {joinery:j,gates:[gate]}=m.plan, {swing,infill}=j
      const rig=createGateRig(m),leaf=rig.leaves[0]
      const e=vec(j.tangent),normal=vec(j.normal),origin=vec(swing.hinge)
      const board=[infill.from,infill.to].flatMap(p=>[vec(p),vec(p).addScaledVector(normal,-.024)])
      const hinge=vec(leaf.hinge)
      const attachment=rig.group.getObjectByName('gate-latch')
      try{
        assert.ok(attachment)
        assert.equal(gate.maxAngle,90)
        near(gate.width,span-.16)
        assert.equal(rig.clearWidth,0)
        assert.deepEqual(leaf.hinge,swing.hinge)
        const closed=corners(leaf.group)
        assert.equal(corners(rig.group).length,m.stats.triangles*3)
        assert.ok(!m.plan.parts.some(p=>p.material==='metal'&&p.cutCount))
        const arrays=leaf.group.children.map(o=>o.geometry.attributes.position.array)
        for(const deg of [0,.01,.1,.5,1,1.5,2,3,...Array.from({length:87},(_,i)=>4+i)]){
          rig.setAngles(deg)
          const moving=corners(leaf.group)
          // Project in the construction frame. The fixed neck and keeper
          // terminate at these two stations on the whole height interval.
          const xs=moving.map(p=>p.clone().sub(origin).dot(e))
          assert.ok(Math.min(...xs)>-2e-6,'hinge cheek')
          assert.ok(Math.max(...xs)<swing.span+2e-6,'keeper')
          near(rig.clearWidth,swing.span-Math.max(...xs))
          near(leaf.group.position.distanceTo(hinge),0)
          for(const p of board){
            const q=vec(p).sub(hinge).applyMatrix4(leaf.group.matrixWorld).sub(hinge)
            assert.ok(q.dot(e)>-.015&&q.dot(e)<swing.span,'infill clears both bearing faces')
          }
        }
        near(rig.clearWidth,span-.32)
        assert.throws(()=>rig.setAngles(-1),RangeError)
        assert.throws(()=>rig.setAngles(91),RangeError)
        assert.equal(leaf.angle,90)
        rig.setAngles(0)
        for(const [i,p] of corners(leaf.group).entries())near(p.distanceTo(closed[i]),0)
        for(const [i,m] of leaf.group.children.entries())assert.equal(m.geometry.attributes.position.array,arrays[i])
        assert.equal(gate.leaves[0].angle,0)
        const assembly=createAssemblyRig(m,{progress:1})
        try{assert.equal(assembly.placed,m.stats.members)}finally{assembly.dispose()}
      }finally{rig.dispose();m.dispose()}
    }
  }
})

test('Transforming a surveyed gate carries the hinge, board face and opening together',()=>{
  const path3d=path(1.48,.57,4)
  const matrix=new Matrix4().makeRotationZ(.4).setPosition(14,3,-7)
  const m=buildStructure('post-rail',path3d,{layout:'gate',posts:'end'})
  try{
    const j=m.plan.joinery,site=describePlacement(m.plan,matrix)
    const hinge=site.joinery.swing.hinge
    near(vec(j.swing.hinge).applyMatrix4(matrix).distanceTo(hinge),0)
    near(vec(site.openings[0].leaves[0].hinge).distanceTo(hinge),0)
    near(vec(site.openings[0].direction).dot(site.joinery.infill.normal),1)
    near(vec(j.swing.direction).transformDirection(matrix).distanceTo(site.joinery.swing.direction),0)
    const leaf=m.plan.gates[0].leaves[0]
    leaf.partIds=leaf.partIds.filter(id=>id!=='gate-latch')
    assert.throws(()=>createGateRig(m),/latch/)
  }finally{m.dispose()}
})

test('A rising hillside limits the swept leaf in both detail levels',()=>{
  const ramp=(x,z)=>Math.max(0,(-z-.45)*.55)
  const points=path(3.24),options={layout:'gate',posts:'none'}
  const {swing}=planFenceSection(points,options,ramp)
  assert.ok(swing.maxAngle>0&&swing.maxAngle<20)
  for(const detail of ['full','low']){
    const m=buildStructure('post-rail',points,{...options,detail},{heightAt:ramp})
    const rig=createGateRig(m)
    try{
      assert.deepEqual(m.plan.joinery.swing,swing)
      rig.setAngles(swing.maxAngle)
      for(const p of corners(rig.leaves[0].group))assert.ok(p.y>=ramp(p.x,p.z))
      assert.throws(()=>rig.setAngles(swing.maxAngle+1),RangeError)
      assert.equal(rig.leaves[0].angle,swing.maxAngle)
    }finally{rig.dispose();m.dispose()}
  }
  const ordinary=buildStructure('post-rail',path(2.42),{layout:'bay'})
  try{assert.throws(()=>createGateRig(ordinary),TypeError)}finally{ordinary.dispose()}
})
