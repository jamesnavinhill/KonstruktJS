import test from 'node:test'
import assert from 'node:assert/strict'
import { Matrix4, Raycaster, Vector3 } from 'three'
import { approachTo, buildStructure, createWalkSurface, describePlacement, createSnapIndex, createAssemblyRig } from 'konstruktjs'

const points=[{x:0,z:0},{x:9,z:0}]
const near=(x,y,e=1e-6)=>assert.ok(Math.abs(x-y)<e,`${x} differs from ${y}`)

for(const arms of [3,4])test(arms+' arms meet a closed lane, never a shortcut through the centre',()=>{
  const models=['full','low'].map(detail=>buildStructure('roundabout',points,{arms,detail,island:'open',markings:'zebra'}))
  try{
    assert.deepEqual(models[0].plan.connectors,models[1].plan.connectors)
    for(const m of models){
      const {roundabout:r,connectors}=m.plan
      const walk=createWalkSurface()
      walk.add('junction',m.plan)
      assert.equal(connectors.length,arms)
      assert.equal(walk.sample(0,0).role,'ground')
      assert.equal(m.stats.batches,1)
      assert.ok(m.plan.parts.some(p=>p.role==='crosswalk'))
      assert.ok(m.plan.parts.some(p=>p.role==='island-kerb'))
      const snap=createSnapIndex()
      snap.add('junction',m.plan)
      assert.equal(snap.nearest({x:0,z:0},{radius:.12}),null)
      for(let j=0;j<127;j++){
        const a=2*Math.PI*j/127, radius=(r.islandRadius+r.outerRadius)/2
        const hit=walk.sample(radius*Math.cos(a),radius*Math.sin(a))
        assert.equal(hit.role,'carriageway')
        near(hit.floorY,r.center.y)
        assert.equal(walk.sample((r.islandRadius-.06)*Math.cos(a),(r.islandRadius-.06)*Math.sin(a)).role,'island-kerb')
      }
      for(const slot of connectors){
        const {direction:u,position:p,road}=slot
        const q=approachTo('road',slot,2.4)
        const roadPart=buildStructure(q.kind,q.points,q.options)
        const adjoining=createWalkSurface()
        adjoining.add('approach',roadPart.plan)
        try{
          const edge=slot.width/2
          for(const d of [0,.5,edge-.01,edge+.07,edge+road.gutterWidth+.08,r.overallWidth/2-.012]){
            for(const sign of [-1,1]){
              const x=p.x-u.z*d*sign,z=p.z+u.x*d*sign
              const here=walk.sample(x,z),there=adjoining.sample(x,z)
              assert.equal(here.role,there.role)
              assert.notEqual(here.role,'ground')
              near(here.floorY,there.floorY)
            }
          }
        }finally{roadPart.dispose()}
      }
      const rig=createAssemblyRig(m)
      rig.setProgress(.5)
      assert.ok(rig.placed>0 && rig.placed<rig.total)
      rig.setProgress(1)
      rig.dispose()
    }
  }finally{models.forEach(m=>m.dispose())}
})

test('rotated paved circle has one upper skin through flares, crossings, gutters and island',()=>{
  const a=.31,ground=(x,z)=>.048*x-.03*z
  const m=buildStructure('roundabout',[points[0],{x:9*Math.cos(a),z:9*Math.sin(a)}],{island:'paved'},ground)
  try {
    const walk=createWalkSurface(ground)
    walk.add('paved',m.plan)
    assert.equal(walk.sample(0,0).role,'island')
    const ray=new Raycaster(new Vector3(0,4,0),new Vector3(0,-1,0))
    m.group.updateMatrixWorld(true)
    const roles=new Set()
    for(let i=1;i<=360;i++){
      const d=(i*.72243%1)*9, t=(i%2?.13:1.04)*Math.sin(i*17.247)
      const x=d*Math.cos(t+a),z=d*Math.sin(t+a)
      const h=walk.sample(x,z)
      if(h.role==='ground'){assert.ok(d>m.plan.roundabout.outerRadius-.02);continue}
      roles.add(h.role)
      ray.ray.origin.set(x,4,z)
      const hits=ray.intersectObject(m.group,true)
      near(hits[0].point.y,h.floorY,1e-5)
      assert.ok(!hits[1]||Math.abs(hits[1].point.y-h.floorY)>1e-5)
    }
    assert.ok(roles.has('crosswalk')&&roles.has('carriageway'))
    const placed=describePlacement(m.plan,new Matrix4().makeRotationY(.5).setPosition(51002,3,-61))
    const snap=createSnapIndex()
    snap.add('roundabout',placed)
    near(placed.roundabout.center.x,51002)
    assert.equal(snap.nearest(placed.roundabout.ring[4]).type,'segment')
    assert.equal(snap.nearest(placed.connectors[1].position).type,'connector')
  }finally{m.dispose()}
})

test('a roundabout rejects folded kerbs, buried pavement and short arms',()=>{
  for(const settings of [{arms:5},{width:8},{islandRadius:.1},{island:'park'},{levelY:0},
    {cornerRadius:4},{markings:true},{crossfall:-.01},{shoulderWidth:.04}]){
    assert.throws(()=>buildStructure('roundabout',points,settings))
  }
  assert.throws(()=>buildStructure('roundabout',[...points,points[0]]),/two/i)
  assert.throws(()=>buildStructure('roundabout',[points[0],{x:5,z:0}]),/arm|metres/i)
})
