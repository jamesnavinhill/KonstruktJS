import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Euler, Group, Matrix4, Vector3 } from 'three'
import { buildStructure, describePlacement, prepareStructure, spanBetween, approachTo } from 'konstruktjs'
import { playground } from '../demo/playground.js'

const A=[{x:-1,z:0},{x:1,z:0}]
const local=(x,z)=>.054*x+.01*z
const vec=p=>new Vector3(p.x,p.y,p.z)
const pose=(i=0)=>new Matrix4().makeRotationFromEuler(new Euler(.34,.86,.27)).setPosition(5+i*4,-1,13)
const eq=(a,b)=>assert.ok(vec(a).distanceTo(vec(b))<1e-8,JSON.stringify([a,b]))

test('Repeated objects share geometry, preserve tilted local up and select the right site',()=>{
  let samples=0
  const p=prepareStructure('playTower',A,{width:2},(x,z)=>{samples++;return local(x,z)})
  const rows=Array.from({length:72},(_,i)=>({id:'deck-'+i,matrix:pose(i)}))
  const before=samples
  const batch=p.instantiate(rows)
  assert.equal(samples,before)
  assert.equal(batch.stats.batches,p.stats.batches)
  assert.equal(batch.group.children.length,p.stats.batches)
  assert.equal(batch.stats.instances,72)
  assert.equal(batch.group.children[0].geometry,p.resources()[0].geometry)
  const near=p.resources()[0].geometry
  const far=p.instantiate(rows.slice(0,8),'low')
  assert.ok(far.stats.triangles/8<p.stats.triangles)
  assert.notEqual(far.group.children[0].geometry,near)
  const matrix=pose(9)
  rows[9].matrix.identity()
  const data=batch.describe(9,part=>part.role==='tower-post')
  assert.equal(data.id,'deck-9')
  assert.equal(data.colliders.length,4)
  eq(data.connectors[0].position,vec(p.plan.connectors[0].position).applyMatrix4(matrix))
  eq(data.connectors[0].direction,vec(p.plan.connectors[0].direction).transformDirection(matrix))
  for(const [i,s] of data.footings.entries())eq(s.position,vec(p.plan.footings[i].position).applyMatrix4(matrix))
  const first=p.plan.parts.find(q=>q.role==='tower-post')
  eq(vec(first.bounds.min).applyMatrix4(matrix),new Vector3(-.5,-.5,-.5).applyMatrix4(data.colliders[0].matrix))
  let count=0
  near.addEventListener('dispose',()=>count++)
  const scene=new Group()
  scene.add(batch.group,far.group)
  const guest=new Group(),swap=new Group()
  const owned=batch.group.children[0]
  let buffer=0
  owned.addEventListener('dispose',()=>buffer++)
  batch.group.add(guest)
  swap.add(owned)
  batch.dispose()
  assert.equal(buffer,1)
  assert.equal(guest.parent,batch.group)
  assert.equal(swap.children.length,0)
  assert.equal(scene.children.length,1)
  assert.equal(count,0)
  assert.throws(()=>batch.describe(0),/disposed/)
  p.dispose();p.dispose()
  assert.equal(scene.children.length,0)
  assert.equal(count,1)
  assert.throws(()=>p.instantiate(rows),/disposed/)
})

test('Position offsets retained by a generator at large local coordinates also reach instance matrices',()=>{
  const points=[{x:1002,z:4096},{x:1006,z:4096}]
  const p=prepareStructure('gabion',points,{detail:'low'})
  const rows=[{id:'one',matrix:new Matrix4().makeTranslation(-1002,0,-4096)}]
  const b=p.instantiate(rows)
  const expected=p.bounds.clone().applyMatrix4(rows[0].matrix)
  for(const key of ['min','max'])assert.ok(expected[key].distanceTo(b.bounds[key])<.001)
  assert.ok(!new Box3().setFromObject(b.group).isEmpty())
  p.dispose()
})

test('A placement uses one rigid local coordinate system and unique IDs',()=>{
  const p=prepareStructure('bench',A)
  const a={id:'a',matrix:pose()}
  assert.throws(()=>p.instantiate([a,a]),/unique/)
  assert.throws(()=>p.instantiate([]),RangeError)
  assert.throws(()=>describePlacement(p.plan,new Matrix4().makeScale(1,2,1)),/rigid/)
  assert.throws(()=>describePlacement(p.plan,new Matrix4().makeScale(-1,1,1)),/rigid/)
  assert.throws(()=>describePlacement(p.plan,new Matrix4().makeTranslation(NaN,0,0)),TypeError)
  p.dispose()
})

test('Connected play modules meet at the two actual platform heights, including transverse connections',()=>{
  for(const detail of ['full','low']){
    const play=playground(local,detail)
    const port=(model,id)=>play.models.get(model).plan.connectors.find(p=>p.id===id)
    const joins=[['lookout','end','span','start'],['landing','start','span','end'],
      ['lookout','start','ladder','end'],['lookout','right','net','end'],['landing','right','slide','end']]
    for(const [a,b,c,d] of joins) {
      const first=port(a,b),second=port(c,d)
      eq(first.position,second.position)
      eq(first.direction,vec(second.direction).negate())
      assert.ok(first.width>=second.width)
    }
    const a=port('lookout','end'),b=port('landing','start')
    assert.ok(b.position.y-a.position.y>.57)
    assert.throws(()=>spanBetween('archBridge',a,port('landing','right')),/face/)
    assert.throws(()=>spanBetween('archBridge',a,{...b,position:{...b.position,x:101}}),/100 m/)
    for(const [kind,d] of [['slide',.5],['ladder',4],['climbingNet',6]])
      assert.throws(()=>approachTo(kind,a,d),/run/)
    assert.throws(()=>spanBetween('suspensionBridge',a,b,{width:1.55}),/width/)
    assert.throws(()=>approachTo('ladder',a,.8,{width:2}),/wider/)
    assert.ok(play.models.get('span').plan.parts.every(p=>p.role!=='backstay'))
    play.dispose()
    assert.equal(play.group.children.length,0)
  }
})

test('Sockets, guide curves and garden clearance surfaces stay in the same frame',()=>{
  const m=buildStructure('clothesline',A,{rows:4},local)
  const out=describePlacement(m.plan,pose())
  assert.equal(out.guides.length,4)
  assert.equal(out.surfaces[0].role,'clearance')
  for(const [i,g] of out.guides.entries()) {
    eq(g.points[0],out.connectors[i].position)
    eq(g.points.at(-1),out.connectors[i+4].position)
  }
  m.dispose()
})
