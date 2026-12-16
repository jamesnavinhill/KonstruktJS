import test from 'node:test'
import assert from 'node:assert/strict'
import { Matrix4, Raycaster, Vector3 } from 'three'
import { buildStructure, createAssemblyRig, createRainBarrelRig, describePlacement } from 'konstruktjs'

const axis=[{x:-.37,z:0},{x:.37,z:0}]
const v=p=>new Vector3().copy(p)
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,`${a} vs ${b}`)
const socket=(plan,id)=>plan.connectors.find(c=>c.id===id)

test('Downpipe and tap have open lips, a dark bore and stable ports in both detail levels',()=>{
  let reference
  for(const style of ['oak','steel']) for(const detail of ['full','low']){
    const b=buildStructure('rainBarrel',axis,{style,detail,fill:.68})
    const rig=createAssemblyRig(b,{progress:1})
    try{
      const {plan,stats}=b
      assert.equal(stats.batches,style==='oak'?3:4)
      assert.equal(stats.members,detail==='low'?31:style==='oak'?73:45)
      for(const group of [b.group,rig.group]){
        group.updateMatrixWorld(true)
        for(const [role,id] of [['downpipe','discharge'],['bibcock','outlet']]){
          const part=plan.parts.find(p=>p.role===role)
          const axisRay=(dx,dz,reach=.035)=>new Raycaster(v(part.to).add(new Vector3(dx,-.03,dz)),
            new Vector3(0,1,0),0,reach).intersectObject(group,true)[0]
          assert.ok(!axisRay(0,0),role+' centre must stay clear')
          const c=socket(plan,id)
          assert.deepEqual(c.position,part.to)
          assert.deepEqual(c.direction,{x:0,y:-1,z:0})
          close(c.width,2*part.radius)
          assert.ok(c.boreDiameter>0&&c.boreDiameter<c.width)
          for(let i=0;i<32;i++){
            const angle=2*Math.PI*i/32
            const ray=r=>axisRay(r*Math.cos(angle),r*Math.sin(angle))
            assert.ok(!ray(c.boreDiameter*.49))
            const rim=ray(c.width*.46)
            assert.equal(rim?.object.name,'metal',role+' rim')
            close(rim.distance,.03)
            assert.ok(rim.face.normal.y<-.999)
          }
          const side=new Raycaster(v(part.to).add(new Vector3(0,.005,0)),new Vector3(1,0,0),0,c.width)
            .intersectObject(group,true)[0]
          assert.equal(side?.object.name,'metal')
          assert.ok(side.face.normal.x<-.8)
          const color=side.object.geometry.attributes.color
          assert.ok(color.getX(side.face.a)<.12&&color.getY(side.face.a)<.12)
        }
        const inlet=socket(plan,'inlet')
        const top=new Raycaster(v(inlet.position).add(new Vector3(0,.01,0)),new Vector3(0,-1,0),0,.015)
          .intersectObject(group,true)[0]
        close(top.distance,.01)
      }
      assert.deepEqual(plan.connectors.map(c=>c.id),['inlet','outlet','discharge'])
      if(reference)assert.deepEqual(plan.connectors,reference)
      else reference=plan.connectors
    }finally{rig.dispose();b.dispose()}
  }
})

test('Rainwater ports follow the mounting frame and an omitted downpipe has no discharge',()=>{
  for(const pipe of [false,true]){
    const b=buildStructure('rainBarrel',[{x:2,z:5},{x:2.4,z:5.6}],{pipe},(x,z)=>.2*x-.15*z)
    try{
      const m=new Matrix4().makeRotationZ(.4).setPosition(5,2,-1)
      const placed=describePlacement(b.plan,m)
      assert.deepEqual(placed.connectors.map(c=>c.id),pipe?['inlet','outlet','discharge']:['inlet','outlet'])
      for(const c of placed.connectors){
        const src=socket(b.plan,c.id)
        close(v(c.position).distanceTo(v(src.position).applyMatrix4(m)),0)
        close(v(c.direction).distanceTo(v(src.direction).transformDirection(m)),0)
        assert.equal(c.boreDiameter,src.boreDiameter)
      }
      if(!pipe)assert.ok(!b.plan.parts.some(p=>p.role==='downpipe'||p.role==='ferrule'))
    }finally{b.dispose()}
  }
})

function span(d,yaw,offset=0){
  return [-1,1].map(s=>({x:offset+s*d*.5*Math.cos(yaw),z:s*d*.5*Math.sin(yaw)}))
}
function waterPoints(group){
  const water=group.children.find(c=>c.name==='water')
  if(!water?.visible)return []
  water.updateWorldMatrix(true,false)
  const p=water.geometry.attributes.position
  return Array.from({length:p.count},(_,i)=>new Vector3().fromBufferAttribute(p,i).applyMatrix4(water.matrixWorld))
}

test('Water stays inside the actual stave profile as diameter, yaw, level and LOD change',()=>{
  for(const detail of ['full','low'])for(const style of ['oak','steel'])
    for(const d of [.5,.74,1.3])for(const yaw of [0,.083,1.11,2.1]){
      const model=buildStructure('rainBarrel',span(d,yaw),{style,detail,height:.56,fill:.68})
      const rig=createRainBarrelRig(model)
      try{
        const {plan,group}=model
        const part=plan.parts.find(p=>p.role===(style==='oak'?'stave':'drum'))
        const n=plan.barrel.sides
        // Sample the compiled inner wall, independent of the water calculator.
        const center=new Vector3(0,plan.barrel.base.y,0)
        const direction=new Vector3(Math.cos(yaw+Math.PI/n),0,Math.sin(yaw+Math.PI/n))
        const wall=group.getObjectByName(part.material)
        wall.updateWorldMatrix(true,false)
        for(const fill of [.1,.16,.34,.52,.68,.78,.85,.94]){
          rig.setFill(fill)
          const line=rig.waterline
          assert.equal(line.length,n)
          const loc=v(rig.waterCenter)
          close(loc.y,center.y+fill*.56)
          const ray=new Raycaster(loc,direction,0,1)
          const hit=ray.intersectObject(wall,false)[0]
          assert.ok(hit,'inner wall visible from the water')
          close(hit.distance,v(line[0]).lerp(v(line[1]),.5).distanceTo(loc))
          const vertices=waterPoints(rig.group)
          assert.ok(vertices.length>0)
          for(const p of vertices){
            const r=Math.hypot(p.x,p.z)
            const a=(Math.atan2(p.z,p.x)-yaw)*n/(Math.PI*2)
            close(a,Math.round(a))
            const inside=hit.distance/Math.cos(Math.PI/n)
            assert.ok(r>=inside&&r<=inside+.003,'water tucks into the shell')
          }
        }
      }finally{rig.dispose();model.dispose()}
    }
})

test('The live water view matches a static build and never changes or owns the source',()=>{
  for(const style of ['oak','steel'])for(const detail of ['full','low'])for(const fill of [0,.78]){
    const path=span(1.3,.28,95000)
    const ground=(x,z)=>3.2-.17*z
    const make=level=>buildStructure('rainBarrel',path,{style,detail,fill:level},ground)
    const source=make(fill),snapshot=structuredClone(source.plan)
    const rig=createRainBarrelRig(source),liquid=rig.group.getObjectByName('water')
    let dropped=0,materials=0
    liquid.geometry.addEventListener('dispose',()=>dropped++)
    for(const m of source.group.children)m.material.addEventListener('dispose',()=>materials++)
    assert.equal(rig.fill,fill)
    try{
      for(const value of [0,.061,.14,.5,.94,.06,.75,.22,0]){
        const reference=make(value)
        try{
          rig.setFill(value)
          assert.deepEqual(rig.waterCenter,reference.plan.barrel.waterCenter)
          assert.deepEqual(rig.waterline,reference.plan.waterline??[])
          const expected=waterPoints(reference.group),actual=waterPoints(rig.group)
          assert.equal(actual.length,expected.length)
          for(const [i,p] of expected.entries())close(actual[i].distanceTo(p),0)
          assert.equal(liquid,rig.group.getObjectByName('water'))
        }finally{reference.dispose()}
      }
      for(const invalid of [-1,.941,NaN,Infinity,'0.5'])assert.throws(()=>rig.setFill(invalid),RangeError)
      assert.equal(rig.fill,0)
      assert.deepEqual(source.plan,snapshot)
    }finally{
      rig.dispose();rig.dispose()
      assert.equal(dropped,1);assert.equal(materials,0)
      assert.throws(()=>rig.setFill(.4),/disposed/)
      source.dispose()
    }
  }
  assert.throws(()=>createRainBarrelRig(null),TypeError)
})

test('An initially empty barrel releases only its own surface when a host swaps the water material',()=>{
  const source=buildStructure('rainBarrel',axis,{fill:0})
  const rig=createRainBarrelRig(source),water=rig.group.getObjectByName('water')
  const owned=water.material,host=owned.clone()
  let ownedDisposals=0,hostDisposals=0
  owned.addEventListener('dispose',()=>ownedDisposals++)
  host.addEventListener('dispose',()=>hostDisposals++)
  try{
    water.material=host
    rig.setFill(.8)
    rig.dispose();rig.dispose()
    assert.equal(ownedDisposals,1)
    assert.equal(hostDisposals,0)
  }finally{host.dispose();source.dispose()}
})

test('Placed waterlines and stream fitting frames survive a change of up axis',()=>{
  const b=buildStructure('rainBarrel',span(.89,.71),{fill:.48})
  try{
    const m=new Matrix4().makeRotationX(.52).setPosition(7,22,-9)
    const p=describePlacement(b.plan,m)
    const center=v(p.barrel.waterCenter)
    close(center.distanceTo(v(b.plan.barrel.waterCenter).applyMatrix4(m)),0)
    for(const q of p.waterline)close(v(q).sub(center).dot(p.barrel.up),0)
    close(v(p.barrel.up).dot(socket(p,'discharge').direction),-1)
    assert.notEqual(p.barrel.innerRadii,b.plan.barrel.innerRadii)
  }finally{b.dispose()}
})
