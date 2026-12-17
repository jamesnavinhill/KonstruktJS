import test from 'node:test'
import assert from 'node:assert/strict'
import { Matrix4, Vector3 } from 'three'
import { approachTo, buildStructure, createSnapIndex, createWalkSurface, describePlacement } from 'konstruktjs'

const move=new Matrix4().makeRotationY(.27).setPosition(1670,18,-530)
const v=p=>new Vector3().copy(p)
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' vs '+b)
const grade=(x,z)=>.075*x-.047*z
const soil=(x,z)=>{
  const p=new Vector3(x,0,z).applyMatrix4(move.clone().invert())
  return 18+grade(p.x,p.z)
}
for (const detail of ['full','low'])test('a paving approach matches every radial cut in width, height and transverse grade – '+detail,()=>{
  for(const [width,sectors] of [[3,4],[5.4,6],[9.2,8]]){
    const square=buildStructure('plaza',[{x:-1.6,z:-1.2},{x:1.6,z:1.2}],{shape:'parterre',width,sectors,detail},grade)
    const site=describePlacement(square.plan,move),snap=createSnapIndex(),walk=createWalkSurface(soil)
    try{
      walk.add('garden',site)
      snap.add('garden',site)
      for(const slot of site.connectors){
        const {connector}=snap.nearest(slot.position)
        const r=approachTo('paving',connector,3.8)
        const model=buildStructure(r.kind,r.points,r.options,soil)
        try{
          const [,end]=model.plan.connectors, path=createWalkSurface(soil)
          path.add('path',model.plan)
          const right=new Vector3(-slot.direction.z,0,slot.direction.x)
          near(v(end.position).distanceTo(slot.position),0)
          near(end.width,slot.width)
          near(v(end.direction).dot(slot.direction),-1)
          near(end.paving.crossSlope,-slot.paving.crossSlope)
          for(let i=-10;i<=10;i++){
            const t=slot.width*i/20,p=v(slot.position).addScaledVector(right,t)
            const a=walk.sample(p.x,p.z),b=path.sample(p.x,p.z)
            assert.equal(a.id,'garden')
            assert.equal(b.id,'path')
            near(a.floorY,b.floorY)
            near(a.floorY,slot.position.y+slot.paving.crossSlope*t)
            const after=p.addScaledVector(slot.direction,.002)
            assert.equal(walk.sample(after.x,after.z).id,null,'no plaza paving protrudes into an approach')
          }
          for(let i=0;i<200;i++){
            const p=v(slot.position).addScaledVector(slot.direction,3.8*i/200)
            assert.equal(path.sample(p.x,p.z).role,'slab')
          }
        }finally{model.dispose()}
      }
    }finally{square.dispose()}
  }
})

test('fixed slab bearings reject obstructions and keep the unpinned end free to rise',()=>{
  const ends=[{x:0,z:0},{x:4,z:0}]
  const hill=(x,z)=>.26*Math.max(0,1-Math.abs(x-1)*3)
  const m=buildStructure('paving',ends,{endY:.04,width:.8},hill)
  try {
    near(m.plan.connectors[1].position.y,.04)
    assert.ok(m.plan.connectors[0].position.y>.3)
    const r=approachTo('paving',m.plan.connectors[0],2.2)
    near(r.options.endY,m.plan.connectors[0].position.y)
    assert.throws(()=>approachTo('paving',m.plan.connectors[0],2,{width:.9}),/wider/)
    assert.throws(()=>approachTo('paving',m.plan.connectors[0],2,{crossSlope:.05}),/slope/)
    const bad={heightAt:()=>0,meshes:[{hitsAt(){return []},heightAt(){return 0},lift(){return .3}}]}
    assert.throws(()=>buildStructure('paving',ends,{endY:.04},bad),/rock/)
  } finally {m.dispose()}
  for(const options of [{startY:.04,endY:.04},{endY:0},{startY:4,endY:.1},{crossSlope:.8},{crossSlope:'flat'}])
    assert.throws(()=>buildStructure('paving',ends,options,hill))
  assert.throws(()=>buildStructure('paving',[ends[0],{x:2,z:1},ends[1]],{endY:.06}),/straight/)
})
