import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Matrix4,Vector3,Raycaster} from 'three'
import {approachTo,buildStructure,createWalkSurface,createSnapIndex,describePlacement} from 'konstruktjs'

const p=[{x:-4,z:0},{x:4,z:0}]
const near=(a,b,tol=1e-7)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b)
const v=p=>new Vector3().copy(p)

test('the 8 m street retains a 480 mm rise, matching a surveyed pair and an unmodified level pad',()=>{
  const soil=x=>.06*x
  const auto=buildStructure('roadJunction',p,{},soil)
  const ramp=buildStructure('roadJunction',p,{grade:.06},soil)
  const fixed=buildStructure('roadJunction',p,{startY:-.1582,endY:.3218},soil)
  try {
    near(auto.plan.connectors[0].position.y,.3218)
    near(auto.plan.connectors[1].position.y,.3218)
    const [a,b]=ramp.plan.connectors
    near(b.position.y-a.position.y,.48)
    near(a.position.y,-.1582)
    for(const [i,s] of fixed.plan.connectors.entries())near(s.position.y,ramp.plan.connectors[i].position.y)
    const j=ramp.plan.junction
    for(const {station,center,across} of j.sections){
      near(station,center.x+4)
      near(center.y,j.center.y+center.x*.06)
      near(across.z,1)
    }
  }finally{auto.dispose();ramp.dispose();fixed.dispose()}
})

for(const detail of ['full','low'])for(const side of ['left','right'])for(const grade of [-.06,.06]){
  test(detail+' '+side+' '+grade+' at 65°, 90° and 115° keeps all three sockets, returns and terrain aligned',()=>{
    const axis=new Vector3(.8,0,.6),origin=new Vector3(5,0,-12)
    const points=p.map(({x})=>origin.clone().addScaledVector(axis,x))
    const soil=(x,z)=>1+grade*((x-origin.x)*axis.x+(z-origin.z)*axis.z)
    for(const branchAngle of [65,90,115]){
      const model=buildStructure('roadJunction',points,{grade,detail,side,branchAngle,branchLength:3.9},soil)
      const walk=createWalkSurface(soil)
      try{
        const {plan,group}=model,j=plan.junction
        group.updateMatrixWorld(true)
        walk.add('junction',plan)
        const branch=plan.connectors[2]
        near(axis.dot(branch.direction),Math.cos(branchAngle*Math.PI/180))
        near(v(branch.position).setY(0).distanceTo(v(j.branchOrigin).setY(0)),3.9)
        const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0))
        for(const s of plan.surfaces){
          for(const q of s.points)assert.ok(q.y>soil(q.x,q.z)+.02799)
          // Probe both triangle interiors, not just the shared profile vertices.
          for(let k=2;k<s.points.length;k++){
            const mid=v(s.points[0]).multiplyScalar(.39).addScaledVector(s.points[k-1],.32).addScaledVector(s.points[k],.29)
            const floor=walk.sample(mid.x,mid.z)
            near(floor.floorY,mid.y)
            ray.ray.origin.set(mid.x,10,mid.z)
            const hits=ray.intersectObject(group)
            assert.ok(hits.length)
            near(hits[0].point.y,mid.y,1e-5)
            assert.equal(hits.filter(h=>Math.abs(h.point.y-mid.y)<1e-5).length,1)
          }
        }
        for(const socket of plan.connectors){
          const {points,options}=approachTo('road',socket,2.4)
          const arm=buildStructure('road',points,options,soil)
          try{
            const approach=createWalkSurface(soil)
            approach.add('extension',arm.plan)
            const n=new Vector3(-socket.direction.z,0,socket.direction.x)
            const {gutterWidth:g=0,shoulderWidth:w}=socket.road
            const offsets=[0,.18,socket.width/2-.003,...(g?[.64*g,g+.05,g+.155+w/2]:[w/2]).map(d=>socket.width/2+d)]
            for(const sign of [-1,1])for(const d of offsets){
              const {x,z}=v(socket.position).addScaledVector(n,sign*d)
              const a=walk.sample(x,z),b=approach.sample(x,z)
              assert.equal(a.id,'junction')
              assert.equal(b.id,'extension')
              assert.equal(a.role,b.role)
              near(a.floorY,b.floorY)
            }
          }finally{arm.dispose()}
        }
        const move=new Matrix4().makeRotationY(.43).setPosition(2000,3,-801)
        const data=describePlacement(plan,move),snap=createSnapIndex()
        snap.add('node',data)
        for(const {station,center,across} of data.junction.sections){
          const q=v(points[0]).addScaledVector(axis,station)
          q.y=soil(q.x,q.z)+.0818
          near(q.applyMatrix4(move).distanceTo(center),0)
          near(v(across).length(),1)
        }
        for(const q of [j.branchOrigin,j.branchCrown,j.branchTransition,branch.position]){
          near(walk.sample(q.x,q.z).floorY,q.y)
          const probe=v(q).applyMatrix4(move)
          near(probe.distanceTo(snap.nearest(probe,{types:['segment']}).position),0)
        }
      }finally{model.dispose()}
    }
  })
}

test('reversed grades and skew controls reject incompatible locks or collapsed returns',()=>{
  for(const options of [{grade:NaN},{grade:.25},{grade:.08,maxGrade:.05},{startY:1},{endY:2},
    {startY:1,endY:2,grade:.1},{startY:-1,endY:-.9},{branchAngle:49},{branchAngle:131},{branchLength:1.9,branchAngle:65}])
    assert.throws(()=>buildStructure('roadJunction',p,options))
})
