import test from 'node:test'
import assert from 'node:assert/strict'
import { Matrix4, Vector3 } from 'three'
import { buildStructure, describePlacement } from 'konstruktjs'
import { catalog, example, terrain } from '../demo/catalog.js'
import { assembly,canAssemble } from '../demo/sequence.js'

test('Assembly studies replay on whole members and keep source geometry intact',()=>{
  let n=0
  for(const {kind} of catalog) {
    const e=example(kind)
    const model=buildStructure(kind,e.points,e.options,terrain(e.slope,kind))
    try {
      if(!canAssemble(model))continue
      const sequence=assembly(model)
      const meshes=sequence.group.children
      assert.equal(meshes.length,model.stats.batches)
      sequence.set(.3)
      const early=meshes.map(m=>m.geometry.drawRange.count)
      sequence.set(.81)
      assert.ok(meshes.every((m,i)=>m.geometry.drawRange.count>=early[i]))
      sequence.set(.3)
      assert.deepEqual(meshes.map(m=>m.geometry.drawRange.count),early)
      sequence.set(1)
      for(const [i,m] of meshes.entries()){
        const g=m.geometry, original=model.group.children[i].geometry
        assert.notEqual(g,original)
        assert.equal(g.drawRange.count,g.index.count)
        assert.equal(g.index.count,original.index?.count??original.attributes.position.count)
        assert.deepEqual(g.attributes.position.array,original.attributes.position.array)
        assert.equal(original.drawRange.count,Infinity)
      }
      sequence.dispose()
      n++
    }finally{model.dispose()}
  }
  assert.ok(n>=47)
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
