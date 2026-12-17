import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Matrix4, Raycaster, Vector3 } from 'three'
import { buildStructure, createWalkSurface, describePlacement, createAssemblyRig } from 'konstruktjs'

const points = [{x:-2,z:0},{x:2,z:0}]
const near = (a,b,tol=1e-5)=>assert.ok(Math.abs(a-b)<tol, a+' and '+b)
function read(model, soil=()=>0) {
  model.group.updateMatrixWorld(true)
  const walk=createWalkSurface(soil)
  walk.add('court',model.plan)
  const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0))
  return (x,z)=>{
    ray.set(new Vector3(x,15,z),new Vector3(0,-1,0))
    const result=ray.intersectObject(model.group)[0]
    const ground=walk.sample(x,z)
    if(!result)assert.equal(ground.id,null)
    else {
      near(result.point.y,ground.floorY)
      assert.ok(result.face.normal.y>.97)
    }
    return ground
  }
}

test('mosaic, border and L-shaped return are laid without duplicate tiles',()=>{
  const counts=new Map()
  for(const pattern of ['bond','diamonds','chevron','medallion']){
    const model=buildStructure('plaza',points,{shape:'corner',pattern,width:4})
    try{
      const probe=read(model)
      assert.equal(probe(1.71,1.71).source,'terrain')
      assert.equal(probe(-1.71,1.71).source,'structure')
      assert.equal(model.plan.plaza.outline.length,6)
      const seen=new Set()
      for(const {center:{x,z}} of model.plan.parts){
        assert.ok(!seen.has(x+','+z))
        seen.add(x+','+z)
      }
      counts.set(pattern,seen.size)
      assert.equal(model.stats.batches,1)
    }finally{model.dispose()}
  }
  assert.ok(counts.get('bond')<counts.get('medallion'))
})

test('planting openings leave the actual soil unmeshed and unsurveyed',()=>{
  const mound=(x,z)=>Math.hypot(x,z)<.24?.7:0
  for(const shape of ['grate','island','triangle'])for(const detail of ['full','low']){
    const m=buildStructure('plaza',points,{shape,width:4,detail},mound)
    try{
      const probe=read(m,mound)
      const p=m.plan.plaza
      assert.equal(probe(0,0).floorY,.7)
      near(p.center.y,.035)
      assert.ok(p.hole.length>=32)
      for(const role of shape==='grate'?['border-sett','grate-ring','grate-spoke']:['border-sett','mosaic-sett']){
        const {id,center}=m.plan.parts.find(p=>p.role===role)
        assert.equal(probe(center.x,center.z).partId,id)
      }
      if(shape==='grate'){
        const radius=Math.hypot(p.hole[0].x,p.hole[0].z)
        const a=2.14*Math.PI*2/p.hole.length
        assert.equal(probe((radius+.1)*Math.cos(a),(radius+.1)*Math.sin(a)).id,null)
        assert.equal(m.stats.batches,2)
      }
    }finally{m.dispose()}
  }
})

test('pavers preserve a crossfall on a rotated slope and their outline on placement',()=>{
  const ground=(x,z)=>4+.118*x-.052*z
  const p=[{x:-1.6,z:-1.2},{x:1.6,z:1.2}]
  for(const shape of ['rectangle','grate','island','triangle']){
    const m=buildStructure('plaza',p,{shape,width:3.3,clearance:.05},ground)
    const rig=createAssemblyRig(m)
    try{
      const probe=read(m,ground)
      for(const part of m.plan.parts.filter((_,k)=>k%39===0)){
        const {x,y,z}=part.center
        near(probe(x,z).floorY,y)
        near(y,ground(x,z)+.05+(part.material==='metal'?.004:
          part.role==='border-sett'&&['island','triangle'].includes(shape)?.042:0))
      }
      const matrix=new Matrix4().makeRotationY(.43).setPosition(3,6,9)
      const data=describePlacement(m.plan,matrix)
      for(const key of ['outline','hole'])for(const [i,p] of m.plan.plaza[key].entries()){
        const q=new Vector3().copy(p).applyMatrix4(matrix)
        near(q.distanceTo(data.plaza[key][i]),0)
      }
      rig.setProgress(.5)
      assert.ok(rig.placed>0&&rig.placed<m.stats.members)
      rig.setProgress(1)
      assert.equal(rig.placed,m.stats.members)
    }finally{rig.dispose();m.dispose()}
  }
})

test('paving budgets are bounded and nonphysical profiles fail before rendering',()=>{
  for(const o of [{width:.15},{shape:'wall'},{pattern:'water'},{openingRatio:.96},{levelY:0},{settSize:0}])
    assert.throws(()=>buildStructure('plaza',points,o))
  const m=buildStructure('plaza',[{x:-8,z:0},{x:8,z:0}],{width:16,settSize:.09,detail:'low'})
  try{
    assert.ok(m.stats.triangles<115000)
    assert.equal(m.stats.batches,1)
  }finally{m.dispose()}
})
