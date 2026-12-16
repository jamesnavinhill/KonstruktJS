import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Matrix4, Vector3 } from 'three'
import { planFenceSection,buildStructure,createAssemblyRig,prepareStructure } from '../src/index.js'

const path=l=>[{x:0,z:0},{x:l,z:0}]
const opts={layout:'bay',height:.803,rows:2,posts:'none'}
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-7,x+' ≠ '+y)

test('a short bay shares both bearing axes and all four mortises with the host',()=>{
  const points=path(1.72)
  const fit=planFenceSection(points,opts)
  assert.equal(fit.mortises.length,4)
  assert.equal(fit.clearWidth,1.52)
  assert.ok(fit.contacts.every(c=>c.external && Math.abs(c.gap)<1e-8))
  assert.deepEqual(fit.bearings.map(({position:{x,z}})=>({x,z})),points)
  assert.equal(fit.diagnostics.valid,true)
  assert.ok(!JSON.stringify(fit).includes('surface'))
  const model=buildStructure('post-rail',points,opts)
  assert.deepEqual(model.plan.joinery,fit)
  assert.deepEqual(model.plan.parts.map(p=>p.role),['rail','rail'])
  for(const s of fit.mortises) {
    const rail=model.plan.parts.find(p=>p.id===s.member)
    const tenon=rail.surface.flatMap(t=>t.points).filter(p=>Math.abs(p.x-s.position.x)<.099)
    assert.ok(tenon.length)
    near(Math.min(...tenon.map(p=>p.y)),s.position.y-s.height/2)
    assert.ok(tenon.every(p=>Math.abs(p.z-s.position.z)<=s.width/2 && Math.abs(p.y-s.position.y)<=s.height/2+1e-8))
  }
  for(const rail of model.plan.parts)near(rail.bounds.max.z,fit.infill.from.z)
  const rig=createAssemblyRig(model)
  rig.setProgress(.5)
  rig.dispose();model.dispose()
  assert.throws(()=>buildStructure('post-rail',points,{height:1.04,rows:2}),/2.3/)
})

test('the board face clears the straps in pedestrian and vehicle gates',()=>{
  for(const l of [1.26,3.24]){
    const points=path(l), options={layout:'gate',height:1.04,posts:'start'}
    const model=buildStructure('post-rail',points,options)
    const fit=planFenceSection(points,options)
    assert.deepEqual(fit,model.plan.joinery)
    assert.deepEqual(fit.bearings.map(b=>b.external),[false,true])
    assert.equal(model.plan.parts.filter(p=>p.role==='gate-post').length,1)
    assert.equal(fit.hinges.length,2)
    assert.equal(fit.contacts.length,20)
    assert.ok(fit.contacts.every(c=>Math.abs(c.gap)<1e-7))
    near(fit.clearWidth,l-.16)
    const {from,to}=fit.infill
    for(const p of model.plan.parts.filter(p=>p.material==='metal')){
      assert.ok(p.bounds.max.x<from.x||p.bounds.min.x>to.x)
    }
    for(const p of model.plan.parts.filter(p=>p.role==='gate-rail'))near(p.bounds.min.z,from.z)
    for(const socket of [...fit.hinges,fit.latch]){
      const {min,max}=model.plan.parts.find(p=>p.id===socket.id).bounds
      for(const k of ['x','y','z'])assert.ok(socket.position[k]>=min[k]-1e-9&&socket.position[k]<=max[k]+1e-9)
    }
    createAssemblyRig(model).dispose()
    model.dispose()
    const proto=prepareStructure('post-rail',points,options)
    const matrix=new Matrix4().makeRotationY(.8).setPosition(4,3,-2)
    const placed=proto.instantiate([{id:'slope',matrix}]).describe(0).joinery
    const toWorld=p=>new Vector3().copy(p).applyMatrix4(matrix)
    near(toWorld(fit.latch.position).distanceTo(placed.latch.position),0)
    near(toWorld(fit.infill.from).distanceTo(placed.infill.from),0)
    proto.dispose()
  }
})

test('rotated and graded sections preserve bearing coordinates and reject incompatible settings',()=>{
  const points=[{x:3,z:-2},{x:4.2,z:-.8}]
  const j=planFenceSection(points,opts,x=>x*.05+1)
  assert.ok(j.diagnostics.valid && j.contacts.every(c=>Math.abs(c.gap)<1e-8))
  j.bearings.forEach(({position:p},i)=>{near(p.y,p.x*.05+1);near(p.x,points[i].x);near(p.z,points[i].z)})
  assert.throws(()=>planFenceSection(path(1.19),opts),/rail bearings/)
  assert.throws(()=>planFenceSection(path(1),{layout:'gate'}),/clear width/)
  assert.throws(()=>planFenceSection(points,{...opts,rows:4}),/mortises/)
  assert.throws(()=>planFenceSection(points,{...opts,bay:2.5}),/centres/)
  assert.throws(()=>planFenceSection([...points,{x:6,z:0}]),/exactly two/)
})
