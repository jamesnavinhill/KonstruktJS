import test from 'node:test'
import assert from 'node:assert/strict'
import { Matrix4, Vector3 } from 'three'
import { approachTo, buildStructure, createSnapIndex, describePlacement, roadOnBridge } from 'konstruktjs'

const p=(x,z,y=0)=>({x,y,z})
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-7,`${x} differs from ${y}`)
const close=(a,b)=>{for(const k of ['x','y','z'])near(a[k],b[k])}
const only=(...types)=>({types})

test('a rotated T-junction keeps the two snap axes separate across the crown',()=>{
  const junction=buildStructure('roadJunction',[p(-3.2,0),p(3.2,0)],{side:'left'})
  const m=new Matrix4().makeRotationY(.445).setPosition(75000,2,-6500)
  const data=describePlacement(junction.plan,m)
  const snap=createSnapIndex()
  snap.add('tee',data)
  junction.dispose()
  const {center,branchOrigin,branchCrown}=data.junction
  const arm=data.connectors[2]
  for(const sample of [center,branchOrigin,branchCrown,arm.position]){
    const hit=snap.nearest(sample,only('segment'))
    close(hit.position,sample)
  }
  for(const socket of data.connectors)assert.deepEqual(snap.nearest(socket.position).connector,socket)
  const midpoint=new Vector3().copy(arm.position).lerp(data.connectors[1].position,.5)
  assert.equal(snap.nearest(midpoint),null,'No diagonal shortcuts between arms')
  assert.equal(snap.nearest(center,only('crossing')),null,'The two axes are one source')
})

test('the two culvert axes snap at different heights without an intersection',()=>{
  const node=buildStructure('culvert',[p(-3,0),p(3,0)],{skew:-18,startY:.1,endY:.1})
  const snap=createSnapIndex()
  snap.add('box',node.plan)
  const {sections}=node.plan.culvert
  const y=(sections[0].invert.y+sections.at(-1).invert.y)/2
  close(snap.nearest(p(0,0,.1)).position,p(0,0,.1))
  close(snap.nearest(p(0,0,y)).position,p(0,0,y))
  assert.equal(snap.nearest({x:0,z:0},only('crossing')),null)
  node.dispose()
})

test('a placed timber bank exposes its actual cap and waterline',()=>{
  const wall=buildStructure('revetment',[p(-2,0),p(0,-.56),p(2,0)],{waterSide:'left',height:1.04},
    {heightAt:()=>-1.6,waterAt:-.12})
  const frame=describePlacement(wall.plan,new Matrix4().makeTranslation(3,5,7))
  const snap=createSnapIndex()
  snap.add('revetment',frame)
  near(frame.footings[0].waterY,4.88)
  for(const sample of frame.guides[0].points)close(snap.nearest(sample,only('segment')).position,sample)
  wall.dispose()
})

test('connector snapshots survive model disposal, placement and edits to returned hits',()=>{
  const pier=buildStructure('boardwalk',[p(0,0),p(7,0)],{width:1.75,railing:'both'},
    {heightAt:()=>-.9,waterAt:-.15})
  const m=new Matrix4().makeRotationY(.72).setPosition(91502,13,-7658)
  const frame=describePlacement(pier.plan,m), snap=createSnapIndex()
  const end=structuredClone(frame.connectors[0])
  snap.add('pier',frame)
  pier.dispose()
  frame.connectors[0].position.x+=.6
  const cursor={...end.position,x:end.position.x+.06}
  const picked=snap.nearest(cursor)
  assert.equal(picked.type,'connector')
  assert.deepEqual(picked.connector,end)
  picked.connector.position.z=120
  picked.position.y=0
  assert.deepEqual(snap.nearest(cursor).connector,end)
  const r=approachTo('shoreRamp',snap.nearest(cursor).connector,4)
  const ramp=buildStructure(r.kind,r.points,r.options,()=>13)
  try {
    close(ramp.plan.connectors[1].position,end.position)
    snap.add('entry',ramp.plan)
    const mid={x:(r.points[0].x+r.points[1].x)/2,z:(r.points[0].z+r.points[1].z)/2}
    const hit=snap.nearest(mid)
    assert.equal(hit.type,'segment')
    near(hit.position.y,(ramp.plan.profile.startY+end.position.y)/2)
    assert.equal(snap.nearest(mid,{exclude:'entry'}),null)
    assert.equal(snap.remove('entry'),true)
    assert.equal(snap.remove('entry'),false)
    assert.equal(snap.nearest(mid),null)
    snap.clear()
    assert.equal(snap.nearest(cursor),null)
  } finally {ramp.dispose()}
})

test('intersections use interpolated heights and ignore grade-separated paths',()=>{
  const snap=createSnapIndex()
  snap.add('hill',[p(-4,0,0),p(4,0,.8)])
  snap.add('path',[p(0,-2,.21),p(0,2,.61)])
  snap.add('viaduct',[p(-1,-1,4),p(1,1,4)])
  const hit=snap.nearest(p(.04,.03,.4))
  assert.equal(hit.type,'crossing')
  assert.equal(hit.id,'hill')
  assert.equal(hit.otherId,'path')
  close(hit.position,p(0,0,.405))
  near(hit.distance,.05)
  const upper=snap.nearest(p(.04,.03,4))
  assert.equal(upper.type,'segment')
  assert.equal(upper.id,'viaduct')
  near(upper.position.y,4)
  assert.equal(snap.nearest(p(.04,.03,4),only('crossing')),null)
  assert.equal(snap.nearest(p(0,0,1.8)),null)
  snap.remove('path')
  assert.equal(snap.nearest(p(0,0,.4),only('crossing')),null)
  const direct=snap.nearest({x:1.5,z:.1},only('segment'))
  near(direct.t,5.5/8)
  close(direct.position,p(1.5,0,.55))
})

test('the measured road and a towpath underneath make two independent snap targets',()=>{
  const bridge=buildStructure('archBridge',[p(-4.3,0),p(4.3,0)],{
    profile:'masonry',width:5.373,clearSpan:3.78,clearRise:1.621,
    startY:.09,endY:.09,springYStart:-4.17,springYEnd:-4.17,paving:false})
  const r=roadOnBridge(bridge.plan), deck=buildStructure(r.kind,r.points,r.options)
  const snap=createSnapIndex()
  snap.add('street',deck.plan)
  snap.add('bank',[p(0,-6,-4.9),p(0,6,-4.9)])
  try {
    assert.equal(snap.nearest({x:0,z:0},only('crossing')),null)
    assert.equal(snap.nearest(p(.01,.02,-4.88)).id,'bank')
    assert.equal(snap.nearest(p(.02,.01,.09)).id,'street')
    assert.equal(snap.nearest(p(0,0,.09),{radius:0}).id,'street')
    assert.equal(snap.nearest({x:0,z:0}).id,'street')
    snap.add('alley',[p(-.05,-5,.09),p(-.05,5,.09)])
    const hit=snap.nearest(p(-.08,0,.09))
    assert.equal(hit.type,'crossing')
    close(hit.position,p(-.05,0,.09))
  } finally {deck.dispose();bridge.dispose()}
})

test('end planes, ring seams, parallel lines and explicit snap priorities',()=>{
  const wall=buildStructure('vineyardWall',[p(1,2),p(9,2)],{height:1.6})
  const snap=createSnapIndex()
  snap.add('wall',wall.plan)
  const axis=wall.plan.endPlanes.start.axisPoint
  const picked=snap.nearest(axis)
  assert.equal(picked.type,'endpoint')
  assert.equal(picked.end,'start')
  wall.dispose()
  snap.clear()
  snap.add('boundary',[p(0,0),p(5,0),p(5,5),p(0,5),p(0,0)])
  assert.equal(snap.nearest(p(0,0),only('endpoint')),null)
  snap.add('parallel',[p(.25,.05),p(4.75,.05)])
  assert.equal(snap.nearest(p(.19,0)).type,'endpoint')
  assert.equal(snap.nearest(p(.19,0),only('segment')).id,'boundary')
  assert.equal(snap.nearest(p(.19,0),only('crossing')),null)
  assert.equal(snap.nearest(p(.19,0),{radius:.05,types:['endpoint']}),null)
})

test('a remote tilted survey and a crowded region preserve source identities',()=>{
  const m=new Matrix4().makeRotationZ(.13).setPosition(95000,170,-76000)
  const map=(x,y,z)=>new Vector3(x,y,z).applyMatrix4(m)
  const snap=createSnapIndex()
  for(let i=0;i<500;i++)snap.add('route-'+i,[map(i,0,-8),map(i,0,8)])
  snap.add('cross',[map(-1,0,0),map(500,0,0)])
  for(const i of [0,5,120,351,499]){
    const target=map(i,0,0),hit=snap.nearest(target)
    assert.equal(hit.type,'crossing')
    assert.equal(hit.otherId,'route-'+i)
    close(hit.position,target)
  }
})

test('invalid edits leave the existing index intact',()=>{
  const snap=createSnapIndex()
  const line=[p(1,0),p(4,0)]
  snap.add('a',line)
  assert.throws(()=>snap.add('a',line))
  assert.throws(()=>snap.add('',line))
  assert.throws(()=>snap.add('b',[{x:1,z:0},p(4,0)]))
  assert.throws(()=>snap.add('b',[p(1,0),p(1,0,3)]))
  assert.throws(()=>snap.add('b',{connectors:[]}))
  assert.throws(()=>snap.nearest({x:NaN,z:1}))
  assert.throws(()=>snap.nearest(p(1,0),{types:['unknown']}))
  assert.throws(()=>snap.nearest(p(1,0),{radius:-1}))
  assert.throws(()=>createSnapIndex({crossingTolerance:-1}))
  assert.equal(snap.nearest(p(1,0)).id,'a')
})
