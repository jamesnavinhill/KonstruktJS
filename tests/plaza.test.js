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
function hitsAt(model,x,z) {
  model.group.updateMatrixWorld(true)
  const ray=new Raycaster(new Vector3(x,15,z),new Vector3(0,-1,0))
  return ray.intersectObject(model.group)
}
function noZFight(model,x,z) {
  const hits=hitsAt(model,x,z)
  assert.ok(hits.length)
  const coincident=hits.filter(hit=>Math.abs(hit.point.y-hits[0].point.y)<1e-6)
  assert.equal(coincident.length,1,'paving faces overlap at '+x+','+z)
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

test('parterre leaves four real soil sectors between radial paving and concentric rings',()=>{
  const m=buildStructure('plaza',points,{shape:'parterre',width:4})
  try{
    const p=m.plan.plaza,probe=read(m)
    assert.equal(p.sectors,4)
    assert.equal(p.pedestal,true)
    assert.equal(p.beds.length,4)
    assert.ok(p.outline.length>=48)
    assert.equal(p.hole.length,0)
    assert.equal(m.plan.connectors.length,4)
    for(const [i,c] of m.plan.connectors.entries()){
      assert.equal(c.id,'radial-'+i)
      near(Math.hypot(c.position.x-p.center.x,c.position.z-p.center.z),p.connectorRadius)
      near(c.width,p.pathWidth)
      near(Math.hypot(c.direction.x,c.direction.z),1)
      const inside=probe(c.position.x-c.direction.x*1e-5,c.position.z-c.direction.z*1e-5)
      assert.equal(inside.source,'structure')
      assert.equal(probe(c.position.x+c.direction.x*1e-5,c.position.z+c.direction.z*1e-5).source,'terrain')
    }
    for(const bed of p.beds){
      assert.ok(bed.outline.length>=12)
      assert.ok(bed.outline.every(v=>[v.x,v.y,v.z].every(Number.isFinite)))
      const area=bed.outline.reduce((sum,v,i)=>{
        const q=bed.outline[(i+1)%bed.outline.length]
        return sum+v.x*q.z-q.x*v.z
      },0)/2
      assert.ok(area>0)
    }
    const angle=Math.PI/4,r=(p.centerRadius+p.bedOuterRadius)/2
    const bed=probe(p.center.x+r*Math.cos(angle),p.center.z+r*Math.sin(angle))
    assert.equal(bed.source,'terrain')
    assert.equal(bed.id,null)
    const disk=probe(p.center.x+p.diskRadius*.63,p.center.z+p.diskRadius*.24)
    assert.equal(disk.source,'structure')
    const spoke=probe(p.center.x+(p.diskRadius+p.centerRadius)/2,p.center.z)
    assert.equal(spoke.source,'structure')
    const ring=probe(p.center.x+(p.diskRadius+p.centerRadius)/2*Math.cos(angle),
      p.center.z+(p.diskRadius+p.centerRadius)/2*Math.sin(angle))
    assert.equal(ring.source,'structure')
    const outerRadius=p.bedOuterRadius+(p.radius-p.bedOuterRadius)*.43
    const outer=probe(p.center.x+outerRadius*Math.cos(angle+.037),
      p.center.z+outerRadius*Math.sin(angle+.037))
    assert.equal(outer.source,'structure')
    noZFight(m,p.center.x+(p.diskRadius+p.centerRadius)/2*Math.cos(angle+.037),
      p.center.z+(p.diskRadius+p.centerRadius)/2*Math.sin(angle+.037))
    noZFight(m,p.center.x+(p.centerRadius+p.bedOuterRadius)/2*Math.cos(.031),
      p.center.z+(p.centerRadius+p.bedOuterRadius)/2*Math.sin(.031))
    noZFight(m,p.center.x+(p.bedOuterRadius+p.radius*.92)/2*Math.cos(angle+.029),
      p.center.z+(p.bedOuterRadius+p.radius*.92)/2*Math.sin(angle+.029))
    for(const [distance,a] of [
      [p.radius*.94,0],
      [(p.centerRadius+p.radius*.24)/2,Math.PI/4],
      [p.centerRadius-p.pathWidth*.24,0],
      [p.centerRadius*.42,Math.PI/4]
    ]){
      const floor=probe(p.center.x+distance*Math.cos(a),p.center.z+distance*Math.sin(a))
      assert.equal(floor.source,'structure')
      assert.equal(floor.id,'court')
    }
    for(const role of ['pedestal-base','pedestal-shaft','pedestal-cap'])
      assert.ok(m.plan.parts.some(part=>part.role===role))
    assert.equal(m.stats.batches,1)
  }finally{m.dispose()}
})

test('parterre follows rotated terrain, keeps beds unsurveyed, and reduces low detail',()=>{
  const angle=.43,length=4.5,axis={x:Math.cos(angle),z:Math.sin(angle)}
  const p=[{x:-axis.x*length/2,z:-axis.z*length/2},{x:axis.x*length/2,z:axis.z*length/2}]
  const mound={x:.92*Math.cos(angle+Math.PI/6),z:.92*Math.sin(angle+Math.PI/6)}
  const ground=(x,z)=>4+.118*x-.052*z+(Math.hypot(x-mound.x,z-mound.z)<.10?.48:0)
  const options={shape:'parterre',width:4.2,sectors:6,clearance:.05}
  const full=buildStructure('plaza',p,{...options,detail:'full'},ground)
  const low=buildStructure('plaza',p,{...options,detail:'low'},ground)
  const rig=createAssemblyRig(full)
  try{
    const probe=read(full,ground),lowProbe=read(low,ground),plaza=full.plan.plaza
    near(plaza.center.y,4.05)
    assert.equal(plaza.beds.length,6)
    const theta=angle+Math.PI/6,r=.92
    const soil=probe(plaza.center.x+r*Math.cos(theta),plaza.center.z+r*Math.sin(theta))
    assert.equal(soil.source,'terrain')
    near(soil.floorY,ground(plaza.center.x+r*Math.cos(theta),plaza.center.z+r*Math.sin(theta)))
    const radial=full.plan.connectors[2]
    near(radial.position.y,ground(radial.position.x,radial.position.z)+.05)
    assert.equal(full.plan.connectors.length,6)
    for(const c of full.plan.connectors){
      near(c.position.x-plaza.center.x,c.direction.x*plaza.connectorRadius)
      near(c.position.z-plaza.center.z,c.direction.z*plaza.connectorRadius)
      for(const modelProbe of [probe,lowProbe]){
        assert.equal(modelProbe(c.position.x-c.direction.x*1e-5,c.position.z-c.direction.z*1e-5).source,'structure')
        assert.equal(modelProbe(c.position.x+c.direction.x*1e-5,c.position.z+c.direction.z*1e-5).source,'terrain')
      }
      near(c.paving.crossSlope,.118*(-c.direction.z)-.052*c.direction.x)
    }
    assert.deepEqual(full.plan.connectors,low.plan.connectors)
    assert.deepEqual(plaza.beds,low.plan.plaza.beds)
    for(let i=0;i<plaza.sectors;i++){
      const pathAngle=angle+i*Math.PI*2/plaza.sectors
      for(const modelProbe of [probe,lowProbe]){
        const joined=modelProbe(plaza.center.x+(plaza.radius-.04)*Math.cos(pathAngle),
          plaza.center.z+(plaza.radius-.04)*Math.sin(pathAngle))
        assert.equal(joined.source,'structure')
        const rim=modelProbe(plaza.center.x+(plaza.radius-.04)*Math.cos(pathAngle+Math.PI/plaza.sectors+.037),
          plaza.center.z+(plaza.radius-.04)*Math.sin(pathAngle+Math.PI/plaza.sectors+.037))
        assert.equal(rim.source,'structure')
      }
    }
    assert.ok(low.stats.members<full.stats.members)
    assert.ok(low.stats.triangles<full.stats.triangles)
    for(const mesh of full.group.children){
      const positions=mesh.geometry.attributes.position.array
      const normals=mesh.geometry.attributes.normal.array
      assert.ok([...positions].every(Number.isFinite))
      assert.ok([...normals].every(Number.isFinite))
      assert.ok(mesh.geometry.boundingBox.min.y<=mesh.geometry.boundingBox.max.y)
    }
    rig.setProgress(.5)
    assert.ok(rig.placed>0&&rig.placed<full.stats.members)
    rig.setProgress(1)
    assert.equal(rig.placed,full.stats.members)
  }finally{rig.dispose();full.dispose();low.dispose()}
})

test('parterre validates its sector count and pedestal option',()=>{
  for(const options of [
    {sectors:2},{sectors:8.5},{sectors:9},{pedestal:'yes'},{detail:'medium'}
  ])assert.throws(()=>buildStructure('plaza',points,{shape:'parterre',...options}))
  const m=buildStructure('plaza',points,{shape:'parterre',width:4,pedestal:false})
  try{
    assert.equal(m.plan.plaza.pedestal,false)
    assert.ok(!m.plan.parts.some(part=>part.role.startsWith('pedestal-')))
  }finally{m.dispose()}
})

test('parterre surveys its central circle and caps a wide low-detail build',()=>{
  const mound=(x,z)=>Math.hypot(x,z)<.14?.6:0
  const raised=buildStructure('plaza',points,{shape:'parterre',width:4,clearance:.05},mound)
  try{
    near(raised.plan.plaza.center.y,.65)
    const floor=read(raised,mound)(0,0)
    assert.equal(floor.source,'structure')
    assert.ok(floor.floorY>raised.plan.plaza.center.y)
  }finally{raised.dispose()}

  const wide=buildStructure('plaza',[{x:-8,z:0},{x:8,z:0}],
    {shape:'parterre',width:16,sectors:8,settSize:.09,detail:'low',pedestal:false})
  try{
    assert.ok(wide.stats.triangles<35000)
    assert.ok(wide.stats.members<3000)
    const xs=wide.plan.plaza.outline.map(p=>p.x),zs=wide.plan.plaza.outline.map(p=>p.z)
    near(wide.bounds.max.x-wide.bounds.min.x,Math.max(...xs)-Math.min(...xs),.01)
    near(wide.bounds.max.z-wide.bounds.min.z,Math.max(...zs)-Math.min(...zs),.01)
  }finally{wide.dispose()}
})
