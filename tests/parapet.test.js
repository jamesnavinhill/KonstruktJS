import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Matrix4, Raycaster, Vector3 } from 'three'
import { buildStructure, createAssemblyRig, prepareStructure } from '../src/index.js'

const route=[{x:0,z:0},{x:14,z:0}], grade=x=>x*.125
const options={profile:'parapet', width:.316,height:.608,blockLength:.783,courseHeight:.209,
  coping:true,seed:1979,bay:5.6,endPierHeight:.82,pierHeight:.72,pierCapWidth:.41}

test('the 14 m roadside parapet stays inside the verge and follows the grade in both meshes',()=>{
  let survey
  for(const detail of ['full','low']){
    const model=buildStructure('wall',route,{...options, detail},grade)
    const {plan,stats,bounds,group}=model
    assert.ok(stats.triangles<=(detail==='low'?600:1500))
    assert.equal(stats.batches,1)
    assert.ok(bounds.min.z>=-.205001 && bounds.max.z<=.205001 && bounds.min.x>=-1e-6 && bounds.max.x<=14.000001)
    assert.deepEqual(plan.piers.map(p=>p.height),[.82,.72,.72,.82])
    assert.ok(plan.piers.every(p=>p.capWidth===.41&&Math.abs(p.position.y-grade(p.station))<1e-8))
    const data=[plan.piers,plan.crowns,plan.footings]
    if(survey)assert.deepEqual(data,survey)
    else survey=data
    const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0))
    for(let i=0;i<1400;i++){
      const x=(i+.5)*.01
      if(plan.piers.some(p=>Math.abs(p.station-x)<=p.capWidth/2+1e-5))continue
      ray.ray.origin.set(x,5,0)
      const hit=ray.intersectObject(group)[0]
      assert.ok(hit && Math.abs(hit.point.y-grade(x)-options.height)<.02,'coping at '+x)
    }
    const rig=createAssemblyRig(model)
    rig.setProgress(.5)
    assert.ok(rig.placed>0 && rig.placed<rig.total)
    rig.dispose();model.dispose()
  }
})

test('parapet survey and end caps follow instanced transforms, with no cliff-spanning fallback',()=>{
  const wall=prepareStructure('wall',route,options,grade)
  const matrix=new Matrix4().makeRotationY(Math.PI/2).setPosition(7,2,4)
  const placed=wall.instantiate([{id:'verge',matrix}],'low').describe(0)
  assert.ok(placed.piers.every(p=>Math.abs(p.position.z-(4-p.station))<1e-9 &&
    Math.abs(p.topY-p.position.y-p.height)<1e-9))
  wall.dispose()
  for(const detail of ['full','low']){
    assert.throws(()=>buildStructure('wall',route,{...options,detail},x=>x>6?1:0),/grade/)
    assert.throws(()=>buildStructure('wall',route,{...options,detail,pierCapWidth:.32}),/pierCapWidth/)
  }
})
