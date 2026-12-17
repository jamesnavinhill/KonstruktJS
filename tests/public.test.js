import test from 'node:test'
import assert from 'node:assert/strict'
import { Group } from 'three'
import { buildStructure, createFinishes, describePlacement, kinds } from 'konstruktjs'
import { catalog, example, modelOptions, terrain } from '../demo/catalog.js'

const path=[{x:-3.9,z:0},{x:3.9,z:0}]
test('every public kind has a working example and a traceable assembly',()=>{
  assert.deepEqual(new Set(catalog.map(c=>c.kind)),new Set(kinds))
  for(const kind of kinds) {
    const input=example(kind)
    const {points,options,slope}=structuredClone(input)
    const {group,plan,bounds,stats,dispose}=buildStructure(kind,points,modelOptions({kind,points,options}),terrain(slope,kind,points))
    assert.deepEqual({kind,points,options,slope},input)
    assert.equal(plan.kind,kind)
    const site=describePlacement(plan)
    assert.ok(site.colliders.length>0,kind)
    assert.ok(site.colliders.every(c=>c.matrix.determinant()>0),kind)
    assert.equal(site.waterline.length,plan.waterline?.length??0)
    assert.ok(Array.isArray(plan.anchors)&&plan.anchors.length>=2)
    assert.equal(plan.closed,false)
    assert.ok(group.isGroup && !bounds.isEmpty())
    assert.equal(stats.members,plan.parts.length)
    assert.ok(stats.members>0&&stats.batches>0&&stats.batches<=5&&stats.triangles>0)
    assert.equal(new Set(plan.parts.map(p=>p.id)).size,plan.parts.length,kind)
    for(const part of plan.parts) {
      assert.ok(part.id && part.role && part.material,kind)
      for(const axis of ['x','y','z']) {
        const a=part.bounds.min[axis], b=part.bounds.max[axis]
        assert.ok(Number.isFinite(a)&&Number.isFinite(b)&&a<=b,kind+' '+part.id)
      }
    }
    for(const mesh of group.children) {
      const {geometry:g}=mesh
      for(const key of ['position','normal','uv','color']){
        const attr=g.attributes[key]
        assert.equal(attr?.count,g.attributes.position.count,kind+' '+key)
        assert.ok(attr.array.every(Number.isFinite),kind+' '+key)
      }
    }
    dispose()
  }
})
test('host materials and shared finishes outlive a disposed model',()=>{
  const a=buildStructure('pergola',path), b=buildStructure('pergola',path)
  const scene=new Group(), finishes=createFinishes({size:128})
  scene.add(a.group,b.group)
  finishes.apply(a.group)
  finishes.apply(b.group)
  const mesh=a.group.children[0]
  assert.equal(mesh.material.map,b.group.children[0].material.map)
  const color=mesh.material.color.clone()
  finishes.apply(a.group)
  assert.ok(color.equals(mesh.material.color))
  let released=0, textures=0, foreign=0
  mesh.geometry.addEventListener('dispose',()=>released++)
  mesh.material.addEventListener('dispose',()=>released++)
  mesh.material.map.addEventListener('dispose',()=>textures++)
  mesh.material=mesh.material.clone()
  mesh.material.addEventListener('dispose',()=>foreign++)
  a.dispose()
  a.dispose()
  assert.equal(released,2)
  assert.equal(foreign,0)
  assert.equal(scene.children.length,1)
  assert.equal(textures,0)
  b.dispose()
  finishes.dispose()
  assert.equal(textures,1)
})
test('a panel gate can be posed without changing the fence footprint',()=>{
  const a=buildStructure('picket',path,{gate:true,gateWidth:1.5})
  const b=buildStructure('picket',path,{gate:true,gateWidth:1.5,gateAngle:90})
  assert.equal(a.plan.gates[0].leafMode,'closed')
  assert.equal(b.plan.gates[0].swingDeg,90)
  assert.ok(b.bounds.max.z>a.bounds.max.z+1)
  assert.equal(a.stats.pathLength,b.stats.pathLength)
  a.dispose();b.dispose()
})
test('clipped hedge width is resolved before path preparation',()=>{
  const ring=Array.from({length:41},(_,i)=>({x:4*Math.cos(i*Math.PI/20),z:4*Math.sin(i*Math.PI/20)}))
  const a=buildStructure('hedge',ring,{width:100})
  const b=buildStructure('hedge',ring,{width:1.6})
  assert.deepEqual(a.plan.anchors,b.plan.anchors)
  assert.ok(a.bounds.equals(b.bounds))
  a.dispose()
  b.dispose()
})
test('bad inputs fail before returning an invalid group',()=>{
  assert.throws(()=>buildStructure('unknown',path),RangeError)
  assert.throws(()=>buildStructure('stairs',[]),RangeError)
  assert.throws(()=>buildStructure('ramp',[path[0],path[0]]),RangeError)
  assert.throws(()=>buildStructure('pergola',[path[0],{x:Infinity,z:0}]),TypeError)
  assert.throws(()=>buildStructure('paving',path,{rows:NaN}),TypeError)
  assert.throws(()=>buildStructure('pergola',path,{width:'2'}),TypeError)
  assert.throws(()=>buildStructure('picket',path,{},()=>Infinity),/heightAt/)
  assert.throws(()=>createFinishes({size:8192}),RangeError)
  assert.throws(()=>createFinishes().apply(new Group(),{relief:NaN}),/Relief/)
  assert.throws(()=>buildStructure('pergola',path,{plinth:'none'},x=>x),/terrain grade/)
})
