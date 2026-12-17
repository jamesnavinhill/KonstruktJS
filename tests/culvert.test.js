import test from 'node:test'
import assert from 'node:assert/strict'
import { BoxGeometry, Matrix4, Mesh, Raycaster, Vector3 } from 'three'
import { approachTo, buildStructure, createAssemblyRig, createDrainCut, createSnapIndex,
  createTerrainMesh, createWalkSurface, describePlacement, roadOnBridge } from 'konstruktjs'

const near=(x,y,e=1e-7)=>assert.ok(Math.abs(x-y)<e,x+' != '+y)
const line=[{x:-3,z:0},{x:3,z:0}]
const V=p=>new Vector3(p.x,p.y,p.z)
const build=(options,terrain,p=line)=>buildStructure('culvert',p,options,terrain)
const slot=(plan,id)=>plan.connectors.find(c=>c.id===id)

test('skew is a real open bore, normal clear width survives rotation and each LOD',()=>{
  for(const detail of ['full','low']) for(const skew of [0,27,-26]){
    const m=build({detail,skew,clearSpan:1.55,clearHeight:1.23,inlet:'right'},
      (x,z)=>.045*x-.025*z,[{x:1185,z:-305},{x:1191,z:-301}])
    const {plan}=m
    try {
      assert.equal(m.stats.batches,1)
      assert.equal(plan.passages.length,2)
      const a=slot(plan,'inlet'),b=slot(plan,'outlet')
      const axis=V(b.position).sub(V(a.position)).setY(0).normalize()
      near(axis.dot(V(b.direction)),1)
      near(a.position.y-b.position.y,plan.culvert.fall)
      near(plan.culvert.clearHeight,1.23)
      near(Math.min(...plan.passages.map(p=>p.height)),1.23)
      const lateral=new Vector3(axis.z,0,-axis.x)
      m.group.updateMatrixWorld(true)
      for(const offset of [-.745,0,.745]){
        const start=V(a.position).addScaledVector(lateral,offset).addScaledVector(axis,-.03)
        start.y+=.36
        const hits=new Raycaster(start,axis).intersectObjects(m.group.children)
        assert.equal(hits.length,0,'The passage is obstructed at '+offset)
      }
      const center=V(a.position).lerp(V(b.position),.5)
      center.y+=.32
      for(const side of [-1,1]){
        const hit=new Raycaster(center,lateral.clone().multiplyScalar(side)).intersectObjects(m.group.children)[0]
        near(hit.distance,1.55/2,1e-5)
      }
      const up=new Raycaster(center,new Vector3(0,1,0)).intersectObjects(m.group.children)[0]
      near(up.point.y,(plan.culvert.deckLine[0].y+plan.culvert.deckLine[1].y)/2-.28,1e-5)
      const rig=createAssemblyRig(m,{progress:.32})
      assert.ok(rig.placed>0 && rig.placed<m.stats.members)
      rig.setProgress(1)
      assert.equal(rig.placed,m.stats.members)
      rig.dispose()
    } finally {m.dispose()}
  }
})

test('channel and lane can flood independently under the measured soffit',()=>{
  const ground=x=>.06*x
  const m=build({clearHeight:2.05,skew:24,inlet:'right',fall:.026},ground)
  const d=m.plan.culvert, first=d.sections[0],last=d.sections.at(-1)
  const cut=createDrainCut(m.plan,ground)
  let water=null
  const walk=createWalkSurface({heightAt:cut,waterAt:()=>water})
  walk.add('crossing',m.plan)
  try {
    near(cut(2.97,0),ground(2.97))
    near(cut(0,4),ground(0))
    const y=(last.invert.y+first.invert.y)/2
    near(cut(0,0),y-d.bedThickness-.002)
    for(let i=0;i<=120;i++){
      const p=V(first.invert).lerp(V(last.invert),i/120)
      const hit=walk.sample(p.x,p.z,p.y)
      near(hit.floorY,p.y)
      assert.equal(hit.role,'channel-floor')
      assert.equal(hit.blocked,false)
      if(Math.abs(p.z)<2.09)near(hit.headroom,.08+ground(p.x)-.28-p.y)
      else if(Math.abs(p.z)>2.10)assert.equal(hit.headroom,Infinity)
    }
    const deck=walk.sample(0,0)
    near(deck.floorY,.08)
    assert.equal(deck.role,'carriageway')
    assert.equal(walk.sample(1.7,0,y).blocked,true)
    water=y+.21
    assert.equal(walk.sample(0,0,y).mode,'wade')
    assert.equal(walk.sample(0,0).mode,'walk')
    water=.31
    assert.equal(walk.sample(0,0,y).blocked,true)
    assert.equal(walk.sample(0,0).mode,'wade')
    assert.equal(walk.remove('crossing'),true)
    assert.equal(walk.sample(0,0,y).headroom,Infinity)
  } finally {m.dispose()}
})

test('the host road shares the lip and never obscures the lower portal in a Y-up placement',()=>{
  const m=build({width:3.7,skew:-17,paving:false,startY:3.1,endY:3.55,inletY:1.2,outletY:1.06})
  const matrix=new Matrix4().makeRotationY(.46).setPosition(18,6,-76)
  const placed=describePlacement(m.plan,matrix)
  const cut=createDrainCut(placed,()=>8.9)
  const input=roadOnBridge(placed)
  const road=buildStructure(input.kind,input.points,input.options)
  try {
    near(placed.culvert.fall,.14)
    near(slot(placed,'inlet').position.y,7.2)
    near(slot(placed,'outlet').position.y,7.06)
    assert.equal(m.plan.surfaces.some(s=>s.role==='carriageway'),false)
    for(const entries of [[['road',road.plan],['box',placed]],[['box',placed],['road',road.plan]]]){
      const walk=createWalkSurface(cut)
      for(const [id,p] of entries)walk.add(id,p)
      const deck=walk.sample(18,-76)
      near(deck.floorY,9.325)
      assert.equal(deck.id,'road')
      assert.equal(deck.headroom,Infinity)
      const bed=walk.sample(18,-76,7.13)
      near(bed.floorY,7.13)
      near(bed.headroom,9.325-.28-7.13)
      walk.remove('road')
      near(walk.sample(18,-76,7.13).headroom,bed.headroom)
    }
    const snap=createSnapIndex()
    snap.add('box',placed)
    near(snap.nearest({x:18,y:9.325,z:-76}).position.y,9.325)
    assert.equal(snap.nearest(slot(placed,'outlet').position).connector.id,'outlet')
    for(const c of placed.connectors.slice(0,2)){
      const r=approachTo('road',c,3,{profile:'country'})
      const lane=buildStructure(r.kind,r.points,r.options,()=>c.position.y-.065)
      near(lane.plan.connectors[1].position.y,c.position.y)
      near(lane.plan.road.width,3.7)
      lane.dispose()
    }
    assert.throws(()=>createDrainCut(describePlacement(m.plan,new Matrix4().makeRotationX(.2)),()=>0),/upright/)
  } finally {road.dispose();m.dispose()}
})

test('pin either end of the drain and omit both wings without moving the banks',()=>{
  for(const inlet of ['left','right'])for(const wingLength of [0,.9]){
    const m=build({inlet,wingLength,inletY:-1.6,fall:.023,skew:15})
    try {
      const outletY=slot(m.plan,'outlet').position.y
      const next=build({inlet,wingLength,outletY,fall:.023,skew:15,detail:'low'})
      try {
        near(slot(next.plan,'inlet').position.y,-1.6)
        assert.equal(next.plan.parts.filter(p=>p.role==='wing-wall').length,wingLength?4:0)
        assert.deepEqual(next.plan.culvert.soffit,m.plan.culvert.soffit)
        assert.ok(next.stats.triangles<m.stats.triangles)
        assert.equal(next.plan.culvert.sections.length,wingLength?4:2)
      } finally {next.dispose()}
    } finally {m.dispose()}
  }
})

test('incompatible elevations, folded plans, buried portals and overconstrained cuts fail clearly',()=>{
  for(const o of [{skew:57},{clearSpan:4.01},{inlet:'east'},{clearHeight:.25},{width:0},{paving:'no'},
      {inletY:-1.2,outletY:-1.1},{inletY:-2,outletY:-2.2,fall:0},{fall:-.2},{inletY:.05},
      {wingLength:.05},{startY:4,endY:1},{outletY:'-2'}])assert.throws(()=>build(o))
  assert.throws(()=>build({},undefined,[...line,{x:4,z:0}]),/two road/)
  const rock=new Mesh(new BoxGeometry(.1,.18,.18))
  rock.position.set(.21,-1.04,-.73)
  assert.throws(()=>build({},{heightAt:()=>0,meshes:[createTerrainMesh(rock)]}),/terrain mesh/)
  rock.geometry.dispose()
  rock.material.dispose()
})
