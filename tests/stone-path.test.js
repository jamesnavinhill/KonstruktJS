import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Matrix4,Vector3,Raycaster} from 'three'
import {buildStructure,createRillWater,createWalkSurface,describePlacement} from 'konstruktjs'

const path=[{x:-3,z:.4},{x:0,z:-.46},{x:3,z:.52}]
const grade=(x,z)=>2-.09*x+.03*z
const near=(a,b)=>assert.ok(Math.abs(a-b)<2e-5,a+' vs '+b)
test('a water ribbon follows the curved bed, includes the end cuts and does not flood the bank',()=>{
  const model=buildStructure('stonePath',path,{profile:'rill',waterDepth:.18},grade)
  try {
    const {plan}=model, {sections}=plan.stonePath
    const water=createRillWater(plan)
    const walk=createWalkSurface({heightAt:grade,waterAt:water.waterAt})
    walk.add('rill',plan)
    assert.equal(water.indices.length,6*(sections.length-1))
    for(const {center,left,right,across} of sections){
      near(left.y,right.y)
      near(water.waterAt(center.x,center.z),center.y+.18)
      near(water.waterAt(left.x,left.z),center.y+.18)
      assert.equal(water.waterAt(right.x+across.x*.1,right.z+across.z*.1),null)
      const floor=walk.sample(center.x,center.z)
      assert.equal(floor.mode,'wade')
      near(floor.depth+floor.floorY,center.y+.18)
    }
    const empty=createRillWater(plan,0)
    assert.equal(empty.indices.length,0)
    assert.equal(empty.waterAt(0,0),null)
    assert.throws(()=>createRillWater(plan,1))
    assert.ok(plan.parts.some(p=>p.side==='left'))
    assert.ok(plan.parts.some(p=>p.side==='right'))
    const move=new Matrix4().makeRotationY(.5).setPosition(5,2,7)
    const placed=describePlacement(plan,move)
    const local=sections[9].center
    const here=new Vector3().copy(local).applyMatrix4(move)
    near(createRillWater(placed,.16).waterAt(here.x,here.z),local.y+2.16)
    assert.throws(()=>createRillWater(describePlacement(plan,new Matrix4().makeRotationX(.2))))
  }finally{model.dispose()}
})

test('the walk mesh and crown rays agree on tilted flagstones, cobbles and split slabs',()=>{
  for(const profile of ['flags','coursed','cobbles','earth']){
    const model=buildStructure('stonePath',path,{profile,walls:'right'},grade)
    try{
      const {plan}=model
      const walk=createWalkSurface(grade)
      walk.add('stone',plan)
      model.group.updateMatrixWorld(true)
      const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0))
      assert.equal(plan.connectors.length,2)
      assert.ok(plan.parts.every(p=>p.side!=='left'))
      for(const {id,center} of plan.parts.filter(p=>p.center)){
        const {x,y,z}=center
        ray.ray.origin.set(x,7,z)
        const hit=ray.intersectObject(model.group)[0]
        near(hit.point.y,y)
        near(walk.sample(x,z).floorY,y)
        assert.equal(walk.sample(x,z).partId,id)
        assert.ok(hit.face.normal.y>.84)
      }
      assert.equal(model.stats.batches,1)
      assert.throws(()=>createRillWater(plan))
    }finally{model.dispose()}
  }
})

test('closed paths preserve the same bank and stone IDs at low detail',()=>{
  const circle=Array.from({length:37},(_,i)=>({x:4*Math.cos(i*Math.PI/18),z:4*Math.sin(i*Math.PI/18)}))
  const build=detail=>buildStructure('stonePath',circle,{profile:'flags',walls:'both',detail})
  const a=build('full'),b=build('low')
  try{
    assert.equal(a.plan.closed,true)
    assert.equal(a.plan.connectors.length,0)
    assert.deepEqual(a.plan.parts.map(p=>p.id),b.plan.parts.map(p=>p.id))
    assert.ok(a.stats.triangles>b.stats.triangles)
    const sections=a.plan.stonePath.sections
    near(sections[0].center.x,sections.at(-1).center.x)
    near(sections[0].center.z,sections.at(-1).center.z)
  }finally{a.dispose();b.dispose()}
})

test('reject one-sided streams, folded edges, sharp ledges and impossible sizes',()=>{
  for(const opts of [{profile:'rill',walls:'left'},{stoneSize:.08},{width:5},{wallHeight:-1},{profile:'xyz'}])
    assert.throws(()=>buildStructure('stonePath',path,opts))
  assert.throws(()=>buildStructure('stonePath',path,{},x=>x<0?0:1))
  assert.throws(()=>buildStructure('stonePath',[path[0],path[1],path[0]],{}))
})
