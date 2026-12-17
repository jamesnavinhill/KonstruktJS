import test from 'node:test'
import assert from 'node:assert/strict'
import { Matrix4, Raycaster, Vector3 } from 'three'
import { buildStructure, createAssemblyRig, createBasinWater, createWalkSurface, describePlacement } from 'konstruktjs'

const endpoints=[{x:-2,z:0},{x:2,z:0}]
const near=(x,y,e=1e-6)=>assert.ok(Math.abs(x-y)<e,`${x} differs from ${y}`)
const grade=(x,z)=>.085*x+.03*z

for(const shape of ['round','octagon','rectangle','apse','capsule'])test(shape+' basin retains a dry stone floor when water is removed',()=>{
  const models=['full','low'].map(detail=>buildStructure('basin',endpoints,{shape,detail,width:1.55,depth:.32,fill:.75,source:'none'},grade))
  try{
    assert.deepEqual(models[0].plan.waterline,models[1].plan.waterline)
    for(const m of models){
      const {basin:b,waterline}=m.plan
      const water=createBasinWater(m.plan)
      const dry=createBasinWater(m.plan,0)
      const walk=createWalkSurface({heightAt:grade,waterAt:water.waterAt})
      walk.add('basin',m.plan)
      near(water.volume,b.volume)
      near(water.volume,water.area*.24)
      near(water.waterAt(0,0),b.center.y+.24)
      assert.equal(water.waterAt(2.4,0),null)
      assert.equal(water.waterAt(0,2.4),null)
      assert.equal(dry.waterAt(0,0),null)
      assert.equal(dry.volume,0)
      assert.ok(waterline.length>=4)
      assert.equal(walk.sample(.01,.01).mode,'wade')
      near(walk.sample(.01,.01).depth,.24)
      assert.equal(walk.sample(.01,.01).role,'floor')
      assert.ok(m.plan.footings.every(f=>f.embed>=.05))
      m.group.updateMatrixWorld(true)
      const ray=new Raycaster(new Vector3(.071,8,.029),new Vector3(0,-1,0))
      near(ray.intersectObject(m.group,true)[0].point.y,b.center.y)
      for(const [i,p] of b.outline.entries()){
        const q=b.outline[(i+1)%b.outline.length]
        const mid=new Vector3((p.x+q.x)/2,0,(p.z+q.z)/2)
        const d=mid.clone().normalize()
        mid.addScaledVector(d,.055)
        ray.ray.origin.set(mid.x,5,mid.z)
        const hit=ray.intersectObject(m.group,true)[0]
        assert.ok(hit)
        near(hit.point.y,b.center.y+b.depth,1e-5)
        near(walk.sample(mid.x,mid.z).floorY,hit.point.y,1e-5)
        assert.equal(water.waterAt(mid.x,mid.z),null)
      }
      const rig=createAssemblyRig(m)
      rig.setProgress(.5)
      assert.ok(rig.placed>0 && rig.placed<rig.total)
      rig.setProgress(1)
      rig.dispose()
    }
  }finally{models.forEach(m=>m.dispose())}
})

test('centre jets displace water and retain their socket after placement',()=>{
  const m=buildStructure('basin',endpoints,{shape:'octagon',source:'jet',fill:.64})
  try{
    assert.ok(m.plan.parts.some(p=>p.role==='spout'))
    const matrix=new Matrix4().makeRotationY(.46).setPosition(96000,16,-3008)
    const p=describePlacement(m.plan,matrix)
    const jet=p.connectors.find(c=>c.id==='spout')
    const water=createBasinWater(p,.5)
    assert.equal(water.waterAt(jet.position.x,jet.position.z),null)
    near(water.waterAt(96001,-3008),p.basin.center.y+p.basin.depth*.5)
    near(water.volume,m.plan.basin.area*m.plan.basin.depth*.5)
    assert.ok(water.holes.length===1)
    assert.throws(()=>createBasinWater(describePlacement(m.plan,new Matrix4().makeRotationZ(.3))),/upright/)
  }finally{m.dispose()}
})

test('tap and wall spouts terminate above the wet footprint',()=>{
  for(const source of ['tap','wall']){
    const m=buildStructure('basin',endpoints,{shape:'rectangle',width:1.3,source,entry:true},grade)
    try{
      const p=m.plan.connectors.find(c=>c.id==='spout').position
      const water=createBasinWater(m.plan)
      assert.ok(p.y>water.waterAt(p.x,p.z)&&water.waterAt(p.x,p.z)!==null)
      assert.ok(m.plan.parts.some(p=>p.role==='entry-step'))
      assert.ok(m.stats.batches<=2)
    }finally{m.dispose()}
  }
})

test('basins reject collapsed ends, excessive fill, invalid fittings and extra anchors',()=>{
  for(const opts of [{shape:'capsule',width:4},{fill:1.1},{depth:.08},{shape:'oval'},{source:'rain'}])
    assert.throws(()=>buildStructure('basin',endpoints,opts))
  assert.throws(()=>buildStructure('basin',[...endpoints,{x:2,z:4}]))
  assert.throws(()=>createBasinWater({},.3))
})
