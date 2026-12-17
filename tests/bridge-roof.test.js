import test from 'node:test'
import assert from 'node:assert/strict'
import { BoxGeometry, Mesh, Raycaster, Vector3 } from 'three'
import { buildStructure, createSnapIndex, createTerrainMesh, createWalkSurface, describePlacement, spanBetween } from 'konstruktjs'

const span=[{x:-3.4,z:0},{x:3.4,z:0}]
const point=p=>new Vector3(p.x,p.y,p.z)
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7)

test('timber spans meet two raised decks without clipping through either landing',()=>{
  const hill=x=>.04*x
  const tower=x=>buildStructure('playTower',[{x:x-1,z:0},{x:x+1,z:0}],{width:2.5,roof:'none'},hill)
  const l=tower(-3),r=tower(3)
  const left=l.plan.connectors[1],right=r.plan.connectors[0]
  try{
    for(const detail of ['full','low'])for(const style of ['covered','deck','truss']){
      const recipe=spanBetween('timberBridge',left,right,{detail,style,supportBents:0})
      const m=buildStructure(recipe.kind,recipe.points,recipe.options,{heightAt:hill,waterAt:-.1})
      try{
        const walk=createWalkSurface(hill)
        walk.add('left',l.plan)
        walk.add('span',m.plan)
        walk.add('right',r.plan)
        assert.equal(m.plan.footings.length,0)
        assert.equal(m.plan.profile.fitLift,0)
        assert.ok(m.bounds.min.x>=left.position.x-1e-6&&m.bounds.max.x<=right.position.x+1e-6)
        for(const [i,host] of [left,right].entries()){
          const slot=m.plan.connectors[i]
          near(point(host.position).distanceTo(point(slot.position)),0)
          near(point(host.direction).dot(point(slot.direction)),-1)
          for(const z of [-.54,0,.54]){
            const ahead=walk.sample(host.position.x+host.direction.x*.003,z)
            const behind=walk.sample(host.position.x-host.direction.x*.003,z)
            assert.equal(ahead.id,'span')
            assert.equal(behind.id,i?'right':'left')
            assert.ok(Math.abs(ahead.floorY-behind.floorY)<.001)
          }
        }
        const snap=createSnapIndex()
        snap.add('span',describePlacement(m.plan))
        const slot=snap.nearest(left.position).connector
        assert.equal(slot.timberBridge.style,style)
        slot.timberBridge.width=0
        assert.ok(m.plan.connectors[0].timberBridge.width>0)
      }finally{m.dispose()}
    }
    const recipe=spanBetween('timberBridge',left,right)
    assert.throws(()=>spanBetween('timberBridge',left,right,{width:2}),/width/)
    assert.throws(()=>spanBetween('timberBridge',left,right,{stairs:true}),/stairs/)
    assert.throws(()=>buildStructure(recipe.kind,recipe.points,recipe.options,{heightAt:hill,waterAt:1.32}),/fixed bridge/)
    assert.throws(()=>buildStructure(recipe.kind,recipe.points,recipe.options,x=>Math.abs(x)<.15?2:0),/fixed bridge/)
    const shelf=new Mesh(new BoxGeometry(.45,.17,.4))
    shelf.position.set(0,4.16,0)
    try{
      const terrain={heightAt:hill,ceiling:2,meshes:[createTerrainMesh(shelf)]}
      assert.throws(()=>buildStructure(recipe.kind,recipe.points,recipe.options,terrain),/pitched roof/)
      const truss=spanBetween('timberBridge',left,right,{style:'truss'})
      buildStructure(truss.kind,truss.points,truss.options,terrain).dispose()
    }finally{shelf.geometry.dispose();shelf.material.dispose()}
  }finally{l.dispose();r.dispose()}
})

test('height callbacks and site objects detect the same hill under free spans',()=>{
  const hill=(x,z)=>Math.abs(x)<.3&&Math.abs(z)<.35?1.32:0
  const a=buildStructure('timberBridge',span,{},hill)
  const b=buildStructure('timberBridge',span,{},{heightAt:hill})
  try{
    assert.ok(a.plan.profile.fitLift>1)
    assert.deepEqual(a.plan.connectors,b.plan.connectors)
    assert.deepEqual(a.plan.footings,b.plan.footings)
  }finally{a.dispose();b.dispose()}
})

test('the pitched cover stays closed across every ridge, eave and bay joint',()=>{
  for(const detail of ['full','low']){
    const m=buildStructure('timberBridge',span,{detail,bay:1.7},x=>.085*x)
    try{
      m.group.updateMatrixWorld(true)
      const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0))
      for(const x of [-3.35,-1.778,-1.719,-1.682,-.83,-.008,.042,.078,.47,1.633,1.705,2.1,3.376]){
        for(const z of [-1.04,-.83,-.4,-.157,-.083,.011,.1,.152,.27,.68,.94,1.063]){
          ray.ray.origin.set(x,8,z)
          const hit=ray.intersectObject(m.group,true)[0]
          assert.ok(hit&&hit.point.y>.085*x+2.25,'open roof at '+x+', '+z)
        }
      }
      const sides=m.plan.parts.filter(p=>p.role==='portal-post')
      for(const p of sides)assert.ok(Math.abs(p.from.z)+.079<=m.plan.width/2,'post outside deck')
    }finally{m.dispose()}
  }
})

test('cross planks use the actual curved edge sections, including both landings',()=>{
  const arc=[{x:-3,z:.34},{x:0,z:-.28},{x:3,z:.34}]
  const m=buildStructure('timberBridge',arc,{style:'deck',camber:0,deckRise:.6,gap:.009},x=>.12*x)
  try{
    const walk=createWalkSurface()
    walk.add('deck',m.plan)
    for(const slot of m.plan.connectors){
      const p=slot.position
      for(const t of [-.97,0,.97]){
        const sample=walk.sample(p.x-t*slot.direction.z,p.z+t*slot.direction.x)
        assert.equal(sample.id,'deck')
        assert.ok(Math.abs(sample.floorY-p.y)<1e-6)
      }
    }
  }finally{m.dispose()}
})
