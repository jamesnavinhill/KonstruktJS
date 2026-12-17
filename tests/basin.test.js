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

test('a slotted trough has real openings, a walkable grate and a separate water level',()=>{
  const ends=[{x:1.55,z:-2.3},{x:4.75,z:.1}]
  const matrix=new Matrix4().makeRotationY(.86).setPosition(8610,15,-728)
  const v=p=>new Vector3().copy(p)
  for(const detail of ['low','full'])for(const tapAt of ['start','end']){
    const m=buildStructure('basin',ends,{shape:'capsule',width:1.35,source:'tap',tapAt,detail,
      slotDrain:true,timberCoping:true,depth:.42,courseHeight:.095,fill:0},grade)
    const rig=createAssemblyRig(m)
    try{
      const b=m.plan.basin, d=b.drain, parts=new Map(m.plan.parts.map(p=>[p.id,p]))
      assert.equal(b.tapAt,tapAt)
      assert.equal(b.courses,4)
      assert.ok(m.plan.parts.some(p=>p.role==='timber-coping'&&p.material==='wood'))
      assert.equal(d.barIds.length,d.slots+1)
      assert.ok(d.barIds.every(id=>parts.get(id)?.role==='drain-bar'))
      assert.equal(parts.get(d.invertId).role,'drain-invert')
      assert.equal(createBasinWater(m.plan).volume,0)
      const water=createBasinWater(m.plan,.5)
      const walk=createWalkSurface({heightAt:grade,waterAt:water.waterAt})
      walk.add('trough',m.plan)
      const spout=m.plan.connectors.find(c=>c.id==='spout')
      const axis=v(ends[1]).setY(0).sub(v(ends[0]).setY(0)).normalize()
      assert.equal(Math.sign(v(spout.position).sub(b.center).dot(axis)),tapAt==='start'?-1:1)
      near(water.waterAt(spout.position.x,spout.position.z),b.center.y+.21)
      const placed=describePlacement(m.plan,matrix)
      for(const key of ['from','to'])near(v(d[key]).applyMatrix4(matrix).distanceTo(placed.basin.drain[key]),0)
      assert.notEqual(placed.basin.drain.barIds,d.barIds)
      rig.setProgress(.61)
      assert.ok(rig.placed>0&&rig.placed<rig.total)
      rig.setProgress(1)
      for(const group of [m.group,rig.group]){
        group.updateMatrixWorld(true)
        for(let i=0;i<2*d.slots;i++){
          const p=v(d.from).lerp(v(d.to),i/(2*d.slots))
          const ray=new Raycaster(v(p).add(new Vector3(0,.1,0)),new Vector3(0,-1,0))
          const hit=ray.intersectObject(group,true)[0]
          assert.equal(hit.object.name,'metal')
          near(hit.point.y,b.center.y-(i%2?d.depth:0))
          const floor=walk.sample(p.x,p.z)
          near(floor.floorY,b.center.y)
          near(floor.depth,.21)
        }
      }
    }finally{rig.dispose();m.dispose()}
  }
})

test('short ends receive timber coping and spouts keep their measured bore clear in both LODs',()=>{
  for(const detail of ['full','low'])for(const [shape,source,tapAt] of [
    ['round','tap','end'],['rectangle','tap','side'],['apse','tap','start'],
    ['capsule','tap','end'],['octagon','jet'],['rectangle','wall']
  ]){
    const len=source==='wall'?3:1.2
    const m=buildStructure('basin',[{x:0,z:0},{x:len*.8,z:len*.6}],
      {shape,source,tapAt,detail,width:.78,timberCoping:true,slotDrain:source!=='jet'},grade)
    try{
      assert.ok(m.plan.parts.some(p=>p.role==='timber-coping'),shape)
      const c=m.plan.connectors.find(c=>c.id==='spout')
      const dir=new Vector3().copy(c.direction)
      m.group.updateMatrixWorld(true)
      for(let i=0;i<24;i++){
        const a=i*Math.PI/12
        const hit=r=>new Raycaster(new Vector3().copy(c.position).addScaledVector(dir,.03)
          .add(new Vector3(r*Math.cos(a),0,r*Math.sin(a))),dir.clone().negate(),0,.035)
          .intersectObject(m.group,true)[0]
        assert.equal(hit(c.boreDiameter*.49),undefined)
        const rim=hit(c.width*.46)
        assert.equal(rim?.object.name,'metal')
        near(rim.distance,.03)
        near(dir.dot(rim.face.normal),1)
      }
    }finally{m.dispose()}
  }
})
test('basins reject collapsed ends, excessive fill, invalid fittings and extra anchors',()=>{
  for(const opts of [{shape:'capsule',width:4},{fill:1.1},{depth:.08},{shape:'oval'},{source:'rain'},
    {source:'jet',slotDrain:true},{tapAt:'start'},{source:'tap',tapAt:'right'},
    {courseHeight:.08},{slotDrain:0},{timberCoping:'yes'}])
    assert.throws(()=>buildStructure('basin',endpoints,opts))
  assert.throws(()=>buildStructure('basin',[...endpoints,{x:2,z:4}]))
  assert.throws(()=>createBasinWater({},.3))
})
