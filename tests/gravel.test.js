import test from 'node:test'
import assert from 'node:assert/strict'
import { Matrix4, Raycaster, Vector3 } from 'three'
import { buildStructure, createWalkSurface, createDrainCut, createAssemblyRig, drainAlongRoad, describePlacement } from 'konstruktjs'

const line=[{x:0,z:0},{x:4,z:0}]
const arc=[{x:-3,z:.45},{x:0,z:-.45},{x:3,z:.45}]
const terrain=(x,z)=>.075*x+.065*Math.cos(2*x)+.03*z
const near=(x,y,e=1e-6)=>assert.ok(Math.abs(x-y)<e,`${x} differs from ${y}`)

test('street inlet cuts follow the placed opening without cutting either verge',()=>{
  const m=buildStructure('road',arc,{inlets:[{at:2,side:'left'},{at:4,side:'right'}]},terrain)
  try{
    const placed=describePlacement(m.plan,new Matrix4().makeRotationY(.42).setPosition(91502,8,-7021))
    for(const p of [m.plan,placed]){
      const cut=createDrainCut(p,()=>50)
      for(const {bottom} of p.streetDetails.inlets)for(const [a,,c] of bottom)
        near(cut((a.x+c.x)/2,(a.z+c.z)/2),(a.y+c.y)/2-.002)
      for(const {center} of p.road.sections)near(cut(center.x,center.z),50)
    }
    assert.throws(()=>createDrainCut(describePlacement(m.plan,new Matrix4().makeRotationX(.4)),()=>0),/upright/)
  }finally{m.dispose()}
})

test('a 100 m collector bounds the aggregate budget without losing the floor',()=>{
  for(const detail of ['full','low']){
    const m=buildStructure('drain',[line[0],{x:100,z:0}],{cover:'gravel',width:.9,detail})
    try {
      assert.equal(m.stats.batches,1)
      assert.ok(m.stats.triangles<(detail==='low'?40000:200000))
      assert.equal(m.plan.drain.sections.at(-1).station,100)
      assert.ok(m.plan.surfaces.some(s=>s.role==='gravel-fill'))
    } finally {m.dispose()}
  }
})

test('gravel is recessed, carried by a continuous bed and independent of the outlet grade',()=>{
  const models=['full','low'].map(detail=>buildStructure('drain',line,{cover:'gravel',detail,minFall:.025}))
  try {
    assert.ok(models[0].stats.triangles>models[1].stats.triangles*2)
    assert.deepEqual(models[0].plan.surfaces,models[1].plan.surfaces)
    for(const m of models){
      const {parts,drain:d}=m.plan
      const fill=parts.filter(p=>p.role==='gravel-fill')
      assert.equal(m.stats.batches,1)
      assert.equal(fill.length,parts.filter(p=>p.role==='channel-bed').length)
      assert.ok(fill.every(p=>p.bounds.max.y<.016 && p.bounds.min.y<-.19))
      assert.ok(parts.every(p=>!['grate','slot-cover'].includes(p.role)))
      near(d.fall,.1)
      const cut=createDrainCut(m.plan,()=>0)
      const walk=createWalkSurface(cut)
      walk.add('strip',m.plan)
      const rig=createAssemblyRig(m)
      rig.setProgress(.62)
      assert.ok(rig.placed>0 && rig.placed<rig.total)
      rig.setProgress(1)
      rig.dispose()
      m.group.updateMatrixWorld(true)
      const ray=new Raycaster(new Vector3(0,1,0),new Vector3(0,-1,0))
      const levels=new Set()
      for(let j=0;j<90;j++){
        const x=(j+.37)*4/90, z=Math.sin(j*72)*d.clearWidth*.49
        ray.ray.origin.set(x,1,z)
        const y=ray.intersectObject(m.group,true)[0].point.y
        const hit=walk.sample(x,z)
        assert.equal(hit.role,'gravel-fill')
        assert.ok(y<.016 && y>-.025)
        near(y,hit.floorY,.016)
        levels.add(Math.round(1000*y))
        assert.equal(walk.sample(x,d.width/2-.012).role,'drain-rim')
      }
      assert.ok(levels.size>6)
    }
  } finally {models.forEach(m=>m.dispose())}
})

test('the gravel insert stays between its angled cheeks on both road edges',()=>{
  const road=buildStructure('road',arc,{profile:'path'},terrain)
  try {
    for(const side of ['left','right']){
      const recipe=drainAlongRoad(road.plan,side,{cover:'gravel',width:side==='left'?.28:.9,depth:.12})
      const m=buildStructure(recipe.kind,recipe.points,recipe.options)
      try {
        const d=m.plan.drain
        const walk=createWalkSurface(createDrainCut(m.plan,terrain))
        walk.add('drain',m.plan)
        for(const row of d.sections){
          const {x,y,z}=row.center
          near(walk.sample(x,z).floorY,y-.022)
          near(walk.sample(x+row.across.x*(d.clearWidth/2+.01),z+row.across.z*(d.clearWidth/2+.01)).floorY,y)
        }
      } finally {m.dispose()}
    }
  } finally {road.dispose()}
})
