import test from 'node:test'
import assert from 'node:assert/strict'
import { Matrix4, Raycaster, Vector3 } from 'three'
import { buildStructure, createWalkSurface, createAssemblyRig, createDrainCut,
  createSnapIndex, describePlacement, drainAlongRoad } from 'konstruktjs'

const route=[{x:-3,z:.45},{x:0,z:-.45},{x:3,z:.45}]
const line=[{x:0,z:0},{x:4,z:0}]
const near=(x,y,e=1e-7)=>assert.ok(Math.abs(x-y)<e,`${x} differs from ${y}`)
const land=(x,z)=>.075*x+.11*Math.cos(2*x)+.03*z

test('the channel has one continuous invert with minimum fall through dips and crests',()=>{
  for (const outlet of ['auto','start','end']) {
    const m=buildStructure('drain',route,{outlet,depth:.19,minFall:.018},land)
    try {
      const d=m.plan.drain
      const end=outlet==='auto'?'start':outlet
      assert.equal(d.outlet,end)
      const rows=end==='start'?d.sections.slice().reverse():d.sections
      for(const [i,r] of rows.entries()){
        assert.ok(r.center.y-r.invert.y>=d.depth-1e-9)
        if (!i) continue
        const a=rows[i-1]
        assert.ok(a.invert.y-r.invert.y>=.018*Math.abs(a.station-r.station)-1e-8)
      }
      near(d.fall,rows[0].invert.y-rows.at(-1).invert.y)
      const discharge=m.plan.connectors.find(c=>c.id==='outlet')
      assert.deepEqual(discharge.position,rows.at(-1).invert)
      near(discharge.width,d.clearWidth)
      assert.ok(m.stats.batches<=2)
      const snap=createSnapIndex()
      snap.add('channel',m.plan)
      assert.equal(snap.nearest(discharge.position).connector.id,'outlet')
    } finally {m.dispose()}
  }
})

test('grates and slots have genuine gaps but support travel, open channels expose the bed',()=>{
  for(const detail of ['full','low']) for(const cover of ['grate','slot','open']){
    const m=buildStructure('drain',line,{cover,detail})
    const cut=createDrainCut(m.plan,()=>0)
    const walk=createWalkSurface(cut)
    walk.add('run',m.plan)
    m.group.updateMatrixWorld(true)
    const down=new Raycaster(new Vector3(0,2,0),new Vector3(0,-1,0))
    const rig=createAssemblyRig(m)
    try{
      rig.setProgress(.5)
      assert.ok(rig.placed>0 && rig.placed<rig.total)
      rig.setProgress(1)
      assert.equal(rig.placed,m.stats.members)
      const {width,clearWidth,bedThickness}=m.plan.drain
      for(const [x,z] of [[.77,width/2+.001],[4.01,0],[-.01,0]])near(cut(x,z),0)
      let holes=0,bars=0
      for(let j=1;j<=200;j++){
        const x=.001+j*.005
        down.ray.origin.x=x
        const hit=down.intersectObject(m.group,true)[0]
        const base=.016-.22-.01*x
        assert.ok(hit)
        if(hit.point.y<0){holes++;near(hit.point.y,base,2e-6)}
        else{bars++;near(hit.point.y,.016,2e-6)}
        near(cut(x,0),base-bedThickness-.002)
        const floor=walk.sample(x,0)
        near(floor.floorY,cover==='open'?base:.016)
        assert.equal(floor.role,cover==='open'?'channel-floor':'drain-cover')
        assert.equal(floor.blocked,false)
        assert.equal(walk.sample(x,width/2-.01).role,'drain-rim')
      }
      if(cover==='grate')assert.ok(holes>40&&bars>20)
      else assert.equal(holes,200)
      if(cover==='slot'){
        down.ray.origin.z=clearWidth/4
        near(down.intersectObject(m.group,true)[0].point.y,.016,1e-6)
      }
    }finally{rig.dispose();m.dispose()}
  }
})

test('a rotated distant placement keeps the same trench and sockets in both detail levels',()=>{
  const models=['full','low'].map(detail=>buildStructure('drain',route,{detail,cover:'grate'},land))
  const matrix=new Matrix4().makeRotationY(.49).setPosition(91502,8,-7021)
  try {
    assert.ok(models[0].stats.triangles>models[1].stats.triangles)
    const [a,b]=models.map(m=>describePlacement(m.plan,matrix))
    assert.deepEqual(a.surfaces,b.surfaces)
    assert.deepEqual(a.connectors,b.connectors)
    assert.deepEqual(a.drain,b.drain)
    const cut=createDrainCut(a,()=>10)
    for(const {invert:p} of a.drain.sections)near(cut(p.x,p.z),p.y-a.drain.bedThickness-.002)
    assert.throws(()=>createDrainCut(describePlacement(models[0].plan,new Matrix4().makeRotationX(.3)),()=>0),/upright/)
  } finally {models.forEach(m=>m.dispose())}
})

test('channel and road share every edge in both directions after placement',()=>{
  const rotate=new Matrix4().makeRotationY(.42).setPosition(91502,8,-7021)
  for(const detail of ['full','low']) for(const profile of ['street','country','path']){
    const road=buildStructure('road',route,{width:2.1,profile,detail,shoulderWidth:.35},(x,z)=>.06*x+.02*z)
    try{
      const placed=describePlacement(road.plan,rotate)
      for(const side of ['left','right']){
        const recipe=drainAlongRoad(placed,side,{width:.42,detail})
        const m=buildStructure(recipe.kind,recipe.points,recipe.options)
        const sign=side==='right'?1:-1
        const s=placed.road
        try{
          const walk=createWalkSurface()
          walk.add('lane',placed)
          walk.add('channel',m.plan)
          const channel=m.plan.drain
          assert.equal(channel.sections.length,s.sections.length)
          for(const [i,row] of s.sections.entries()){
            const edge=channel.sections[i]
            const x=row.center.x+row.across.x*sign*s.overallWidth/2
            const z=row.center.z+row.across.z*sign*s.overallWidth/2
            near(edge.center.x-edge.across.x*sign*channel.width/2,x)
            near(edge.center.z-edge.across.z*sign*channel.width/2,z)
            near(edge.center.y,row.center.y-s.crossfall*s.width/2-.04*s.shoulderWidth)
            near(walk.sample(x,z).floorY,edge.center.y)
            assert.equal(walk.sample(edge.center.x,edge.center.z).role,'drain-cover')
          }
        }finally{m.dispose()}
      }
      assert.throws(()=>drainAlongRoad(placed,'end'),/edge/)
    }finally{road.dispose()}
  }
})

test('inlet and outlet remain independent of the water level after building',()=>{
  const channel=buildStructure('drain',line,{cover:'open',depth:.26,minFall:.025})
  let level=null
  const site={heightAt:createDrainCut(channel.plan,()=>0),waterAt:()=>level}
  const walk=createWalkSurface(site)
  walk.add('channel',channel.plan)
  const {position:p}=channel.plan.connectors.find(c=>c.id==='outlet')
  try{
    near(channel.plan.drain.fall,.1)
    near(walk.sample(p.x,p.z).floorY,p.y)
    assert.equal(walk.sample(p.x,p.z).mode,'walk')
    level=p.y+.15
    assert.equal(walk.sample(p.x,p.z).mode,'wade')
    level=p.y+1.3
    assert.equal(walk.sample(p.x,p.z).mode,'swim')
    near(walk.sample(p.x,p.z).floorY,p.y)
  }finally{channel.dispose()}
})

test('invalid covers, dimensions, abrupt steps, reverse falls and closed drainage paths are rejected',()=>{
  for(const options of [{depth:.05},{width:.25},{minFall:-.01},{cover:'closed'},{blockLength:2},{outlet:'middle'}])
    assert.throws(()=>buildStructure('drain',line,options))
  assert.throws(()=>buildStructure('drain',line,{},x=>x>2?1:0),/step/)
  assert.throws(()=>buildStructure('drain',[...route,{x:2,z:5},{x:-2,z:5},route[0]]),/separate|fold/)
  assert.throws(()=>createDrainCut({},()=>0))
})
