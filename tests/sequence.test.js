import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Group, Matrix4, Vector3 } from 'three'
import { buildStructure, createAssemblyRig, describePlacement, kinds } from 'konstruktjs'
import { catalog, example, modelOptions, terrain } from '../demo/catalog.js'
import { presets, variant } from '../demo/presets.js'

test('Every generator assembles reversibly in its original batch budget',()=>{
  assert.deepEqual(new Set(catalog.map(c=>c.kind)),new Set(kinds))
  for(const kind of kinds) for(const [id] of presets[kind]??[['original']]) {
    const e=variant(example(kind),id)
    const model=buildStructure(kind,e.points,modelOptions(e),terrain(e.slope,kind,e.points))
    const rig=createAssemblyRig(model)
    try {
      assert.equal(model.group.userData.staticSubtree,true,kind)
      assert.equal(model.group.userData.staticShadow,true,kind)
      assert.equal(rig.group.userData.staticSubtree,undefined,kind)
      assert.equal(rig.group.userData.staticShadow,undefined,kind)
      const meshes=rig.group.children
      assert.equal(meshes.length,model.stats.batches,kind)
      assert.equal(rig.total,model.stats.members)
      assert.equal(rig.steps.length,rig.total)
      let until=0
      for(const s of rig.steps.slice().sort((a,b)=>a.start-b.start)){
        assert.ok(s.start<=until+1e-10,kind+' lost its build cadence')
        until=Math.max(until,s.start+s.duration)
      }
      assert.equal(until,1)
      assert.equal(rig.progress,0)
      assert.equal(rig.placed,0)
      assert.ok(meshes.every(m=>m.geometry.drawRange.count===0),kind)
      rig.setProgress(.3)
      const early=meshes.map(m=>m.geometry.drawRange.count)
      const snapshot=meshes.map(m=>m.geometry.attributes.position.array.slice())
      rig.setProgress(.81)
      assert.ok(meshes.every((m,i)=>m.geometry.drawRange.count>=early[i]))
      assert.equal(rig.placed,rig.steps.filter(s=>s.start+s.duration<=.81).length)
      rig.setProgress(.3)
      assert.deepEqual(meshes.map(m=>m.geometry.drawRange.count),early)
      for(const [i,m] of meshes.entries())assert.deepEqual(m.geometry.attributes.position.array,snapshot[i],kind)
      // Inspect every triangle while the assembly index is still in use.
      rig.setProgress(.99999)
      assert.ok(rig.placed<rig.total,kind)
      for(const [i,m] of meshes.entries()){
        const g=m.geometry, original=model.group.children[i].geometry
        assert.notEqual(g,original)
        assert.equal(m.material,model.group.children[i].material)
        assert.equal(g.drawRange.count,g.index.count)
        assert.equal(g.index.count,original.index?.count??original.attributes.position.count)
        const source=original.index?.array
        const order=new Map()
        for(let j=0;j<g.index.count;j+=3){
          const a=source?source.subarray(j,j+3):[j,j+1,j+2]
          const key=a.join(',')
          order.set(key,(order.get(key)??0)+1)
        }
        for(let j=0;j<g.index.count;j+=3){
          const key=g.index.array.subarray(j,j+3).join(',')
          assert.ok(order.get(key)>0,kind)
          order.set(key,order.get(key)-1)
        }
        assert.equal(original.drawRange.count,Infinity)
      }
      rig.setProgress(1)
      assert.equal(rig.placed,rig.total,kind)
      assert.ok(new Box3().setFromObject(rig.group).equals(model.bounds),kind)
      for(const [i,m] of meshes.entries()){
        const g=m.geometry, original=model.group.children[i].geometry
        assert.deepEqual(g.attributes.position.array,original.attributes.position.array)
        if(original.index)assert.deepEqual(g.index.array,original.index.array)
        else assert.ok(g.index.array.every((v,j)=>v===j))
      }
      rig.setProgress(.3)
      for(const [i,m] of meshes.entries())assert.deepEqual(m.geometry.attributes.position.array,snapshot[i],kind)
      rig.setProgress(0)
      assert.ok(meshes.every(m=>m.geometry.drawRange.count===0))
    }finally{rig.dispose();model.dispose()}
  }
})

const line=[{x:0,z:0},{x:6,z:0}]
test('Assembly uses the authored direction, attaches wood cuts and orders supports before finishes',()=>{
  for(const kind of ['boardwalk','pavilion','suspensionBridge','steppingLogs','ropeRail','deadHedge']){
    const m=buildStructure(kind,line.toReversed(),{},(x,z)=>.01*x)
    const rig=createAssemblyRig(m,{timing:p=>p.role==='stump'||p.role==='branch'?{lift:.127}:undefined})
    const steps=role=>m.plan.parts.flatMap((p,i)=>p.role===role?[rig.steps[i].start]:[])
    const before=(a,b)=>assert.ok(Math.max(...steps(a))<Math.min(...steps(b))&&steps(a).length&&steps(b).length,kind)
    if(kind==='boardwalk'){
      before('pile','board')
      const boards=m.plan.parts.map((p,i)=>[p,rig.steps[i]]).filter(([p])=>p.role==='board').sort((a,b)=>a[1].start-b[1].start)
      assert.ok(boards[0][0].bounds.min.x>boards.at(-1)[0].bounds.min.x)
    }
    if(kind==='pavilion')before('column','roof-plane')
    if(kind==='suspensionBridge')before('tower','plank')
    for(const [i,p] of m.plan.parts.entries())if(['cut-end','twig','fork'].includes(p.role))
      assert.deepEqual(rig.steps[i],rig.steps[m.plan.parts.findIndex(q=>q.id===p.parent)])
    rig.dispose();m.dispose()
  }
})

test('Deck patterns change the bearing order and gates start after their posts',()=>{
  for(const [kind,settings,order] of [
    ['boardwalk',{pattern:'along'},['pile','joist','sleeper','board','railing']],
    ['boardwalk',{pattern:'across'},['pile','bearer','joist','board','railing']],
    ['post-rail',{gate:true},['gate-post','gate-stile','gate-rail','gate-latch']]
  ]){
    const model=buildStructure(kind,[{x:-5,z:0},{x:5,z:0}],settings)
    const rig=createAssemblyRig(model)
    let last=-1
    for(const role of order){
      const starts=model.plan.parts.flatMap((p,i)=>p.role===role?[rig.steps[i].start]:[])
      assert.ok(starts.length&&Math.min(...starts)>last,kind+' '+role)
      last=Math.max(...starts)
    }
    rig.dispose();model.dispose()
  }
})

test('Timing, host transforms, disposal and bad input leave the static model intact',()=>{
  const m=buildStructure('picket',line)
  m.group.position.set(13,17,-2)
  m.group.rotation.z=.42
  const source=m.group.children[0]
  const rest=source.geometry.attributes.position.array.slice()
  const host=new Group()
  let releases=0,foreign=0
  source.material.addEventListener('dispose',()=>foreign++)
  source.geometry.addEventListener('dispose',()=>foreign++)
  const rig=createAssemblyRig(m,{progress:.5,lift:.8,timing:(p,s)=>({start:0,duration:1,lift:s.lift})})
  const copy=rig.group.children[0]
  host.add(rig.group)
  copy.geometry.addEventListener('dispose',()=>releases++)
  assert.ok(rig.group.position.equals(m.group.position))
  assert.ok(rig.group.quaternion.equals(m.group.quaternion))
  assert.equal(rig.progress,.5)
  const attr=copy.geometry.attributes.position
  for(let i=1;i<rest.length;i+=3)assert.ok(Math.abs(attr.array[i]-rest[i]-.2)<1e-5)
  const version=attr.version
  rig.setProgress(.5)
  assert.equal(version,attr.version)
  for(const x of [NaN,Infinity,-.1,1.1,'0']){
    assert.throws(()=>rig.setProgress(x))
    assert.throws(()=>createAssemblyRig(m,{progress:x}))
  }
  assert.equal(rig.progress,.5)
  assert.deepEqual(source.geometry.attributes.position.array,rest)
  assert.throws(()=>createAssemblyRig(null))
  for(const options of [null,{lift:Infinity},{lift:Number.MAX_VALUE},{timing:1},{timing:()=>({duration:0})},
    {timing:()=>({start:.9,duration:.2})},{timing:()=>({lift:NaN})}])assert.throws(()=>createAssemblyRig(m,options))
  const p=m.plan.parts[0]
  p.triangleStart++
  assert.throws(()=>createAssemblyRig(m),/range/i)
  p.triangleStart--
  rig.dispose();rig.dispose()
  assert.equal(releases,1)
  assert.equal(foreign,0)
  assert.equal(host.children.length,0)
  assert.throws(()=>rig.setProgress(.1),/disposed/)
  m.dispose()
  assert.equal(foreign,2)
})
test('Pool lining seats from bottom to top and wound slats follow the roll',()=>{
  const m=buildStructure('pool',[{x:-3,z:1},{x:4,z:3}],{cover:'slatted',progress:.49})
  const rig=createAssemblyRig(m)
  const starts=match=>m.plan.parts.flatMap((p,i)=>match(p)?[rig.steps[i].start]:[])
  const band=starts(p=>p.role==='waterline-band')
  const upper=starts(p=>p.role==='lining'&&p.bounds.min.y>m.plan.pool.waterY)
  assert.equal(upper.length,4)
  assert.equal(band.length,4)
  assert.ok(Math.max(...band)<Math.min(...upper))
  let flat=0, wound=0, previous=-1
  for(const [i,p] of m.plan.parts.entries()){
    if(p.role!=='cover-slat')continue
    const step=rig.steps[i]
    assert.ok(step.start>previous)
    previous=step.start
    if(p.from.y>m.plan.cover.tip.y+1e-6){
      assert.equal(step.lift,0)
      wound++
    }else{
      assert.ok(step.lift>0)
      flat++
    }
  }
  assert.ok(wound&&flat)
  rig.dispose()
  m.dispose()
})

test('A pool placement transforms the leading slat, winding axis origin and travel direction once',()=>{
  const pool=buildStructure('pool',[{x:-3,z:1},{x:4,z:3}],{cover:'slatted',progress:.49})
  const m=new Matrix4().makeRotationZ(.5).setPosition(870,-5,83)
  const placed=describePlacement(pool.plan,m), local=pool.plan.cover
  for(const name of ['tip','drum','direction']){
    const p=new Vector3().copy(local[name])
    if(name==='direction')p.transformDirection(m)
    else p.applyMatrix4(m)
    assert.ok(p.distanceTo(placed.cover[name])<1e-8)
  }
  assert.equal(placed.cover.radius,local.radius)
  pool.dispose()
})
