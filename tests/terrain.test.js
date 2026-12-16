import test from 'node:test'
import assert from 'node:assert/strict'
import { BoxGeometry, Matrix4, Mesh, Raycaster, Vector3 } from 'three'
import { buildStructure, createTerrainMesh, createWalkSurface, describePlacement, prepareStructure } from 'konstruktjs'

const span = [{x:-6,z:0},{x:6,z:0}]
const river = {heightAt:(x,z)=>Math.max(-3+.08*z, .58*Math.abs(x)-3), waterAt:x=>Math.abs(x)<5.4?0:null}
const near = (a,b) => assert.ok(Math.abs(a-b)<1e-5, a+' and '+b)
test('a stone arch has one walking floor and an independent ceiling, including rotated copies',()=>{
  const approach=[{x:-3,z:0},{x:3,z:0}]
  const canal={heightAt:x=>Math.abs(x)<1.8?-.8:0,waterAt:x=>Math.abs(x)<1.8?-.08:null}
  const opts={profile:'masonry',width:2,clearSpan:3.6,clearRise:.55,deckRise:.1}
  const matrix=new Matrix4().makeRotationY(.72).setPosition(12,2,-7)
  let baseline
  for(const detail of ['full','low']){
    const m=buildStructure('archBridge',approach,{...opts,detail},canal)
    const walk=createWalkSurface(canal,{bodyHeight:1.1})
    walk.add('arch',m.plan)
    const ray=new Raycaster(new Vector3(),new Vector3(0,1,0)), samples=[]
    for(let i=-16;i<=16;i++){
      const x=i/10
      const under=walk.sample(x,0,-.8)
      assert.equal(under.source,'terrain')
      ray.ray.origin.set(x,-.8,0)
      const hit=ray.intersectObject(m.group)[0]
      assert.ok(hit && Math.abs(under.headroom-hit.distance)<.012,'intrados at '+x)
      samples.push(under.headroom)
      const deck=walk.sample(x,0)
      assert.ok(m.plan.parts.some(p=>p.id===deck.partId && p.role==='paving'))
      assert.equal(deck.blocked,false)
    }
    if(baseline)assert.deepEqual(samples,baseline)
    baseline=samples
    assert.equal(walk.sample(0,0,-.8).blocked,false)
    assert.equal(walk.sample(1.6,0,-.8).blocked,true)
    assert.equal(walk.sample(2.2,0,0).headroom,0)
    const placed=describePlacement(m.plan,matrix)
    const moved=createWalkSurface(()=>1.2)
    moved.add('arch',placed)
    near(moved.sample(12,-7,1.2).headroom,walk.sample(0,0,-.8).headroom)
    near(placed.arch.deckCrownY,m.plan.arch.deckCrownY+2)
    near(placed.arch.crownY,m.plan.arch.crownY+2)
    m.dispose()
  }
})
test('a terrain provider can read the current gauge through its own methods',()=>{
  class Reach {
    bed=-3
    level=-.2
    heightAt(){return this.bed}
    waterAt(){return this.level}
  }
  const site=new Reach(), walk=createWalkSurface(site)
  const pier=buildStructure('boardwalk',span,{freeboard:.6},site)
  walk.add('pier',pier.plan)
  near(walk.sample(0,0).floorY,.4)
  near(walk.sample(0,0).groundY,-3)
  site.level=.8
  assert.equal(walk.sample(0,0).mode,'wade')
  pier.dispose()
})
test('a falling gauge opens the passage below a fixed low pier',()=>{
  let level=0
  const reach={heightAt:(x,z)=>Math.max(-3,.3-.6*x)+.04*z,waterAt:x=>x>.5?level:null}
  const pier=buildStructure('boardwalk',[{x:0,z:0},{x:8,z:0}],{
    width:1.6,deckRise:.18,freeboard:.63,maxGrade:.12
  },reach)
  const walk=createWalkSurface(reach)
  walk.add('pier',pier.plan)
  assert.equal(walk.sample(7,0).mode,'walk')
  assert.equal(walk.sample(7,2).mode,'swim')
  const under=walk.sample(7,0,-1)
  assert.equal(under.mode,'swim')
  assert.ok(under.blocked)
  level=-.72
  assert.equal(walk.sample(7,0,-1).blocked,false)
  level=.85
  assert.equal(walk.sample(7,0).mode,'wade')
  near(walk.sample(7,0).floorY,.63)
  pier.dispose()
})
function box(x,y,z,w,h,d) {
  const mesh = new Mesh(new BoxGeometry(w,h,d))
  mesh.position.set(x,y,z)
  const rock = createTerrainMesh(mesh)
  mesh.geometry.dispose()
  mesh.material.dispose()
  return rock
}
for(const kind of ['archBridge','suspensionBridge']) {
  test(kind+': clear a ridge hidden between the two dry landings',()=>{
    const terrain={heightAt:x=>2*Math.exp(-x*x/4)}
    const model=buildStructure(kind,span,{},terrain)
    const walk=createWalkSurface(terrain)
    walk.add('ridge',model.plan)
    assert.ok(model.plan.clearance.lift>0)
    assert.ok(walk.sample(0,0).floorY>2.21)
    for(let i=0;i<200;i++)assert.equal(walk.sample(-6+12*i/200,0).id,'ridge')
    model.dispose()
  })
  test(kind+': a moving river, drainage joints and two independent floors',()=>{
    let flood=0
    const site={...river,waterAt:x=>Math.abs(x)<5.4?flood:null}
    const model=buildStructure(kind,span,{gap:.06,deckRise:.24,freeboard:.52},site)
    const walk=createWalkSurface(site)
    const {indices,positions}=walk.add('crossing',describePlacement(model.plan))
    assert.ok(positions instanceof Float32Array && indices instanceof Uint32Array)
    const n=model.plan.surfaces.length
    assert.equal(indices.length,(2*n-1)*6)
    model.dispose()
    let last
    for(let i=0;i<=1200;i++){
      const s=walk.sample(-6+i/100,0,last)
      last=s.floorY
      assert.equal(s.source,'structure')
      assert.equal(s.id,'crossing')
      assert.equal(s.mode,'walk')
      assert.equal(s.blocked,false)
      if(s.waterY!==null)assert.ok(s.floorY>=.52-1e-7)
    }
    const under=walk.sample(0,0,-2.8)
    assert.equal(under.source,'terrain')
    assert.equal(under.mode,'swim')
    assert.equal(under.blocked,under.headroom<1.8+under.depth-1.05)
    const deck=walk.sample(0,0)
    near(under.headroom,deck.floorY-under.floorY-model.plan.surfaces[0].below)
    flood=deck.floorY+.23
    assert.equal(walk.sample(0,0).mode,'wade')
    flood+=1
    assert.equal(walk.sample(0,0).mode,'swim')
    assert.ok(walk.remove('crossing'))
    assert.equal(walk.sample(0,0).floorY,under.floorY)
  })

  test(kind+': account for a narrow rock shoulder, fixed sockets and stacked roofs',()=>{
    const wall=box(.037,.7,.62,.013,3,.18)
    const high=box(0,8,0,4,.45,4)
    const terrain={heightAt:()=>0,meshes:[wall,high],ceiling:1}
    const model=buildStructure(kind,span,{width:1.55},terrain)
    assert.ok(model.plan.clearance.lift>0)
    assert.ok(model.plan.surfaces.every(({points})=>terrain.meshes.every(m=>!m.intersects(points,{above:1.9,below:.14}))))
    assert.ok(model.plan.footings.length>0)
    for(const c of model.plan.connectors)near(c.position.y,model.plan.profile[c.id+'Y'])
    const pinned={width:1.55,startY:.8,endY:.9}
    assert.throws(()=>buildStructure(kind,span,pinned,terrain),/fixed bridge/)
    assert.throws(()=>buildStructure(kind,span,pinned,{heightAt:()=>0,waterAt:2}),/fixed bridge/)
    model.dispose()
  })
}

test('switching level of detail cannot rebuild supports against a later tide',()=>{
  const rows=[{id:'one',matrix:new Matrix4()}]
  for(const kind of ['archBridge','suspensionBridge','pavilion','boardwalk']){
    let level=0
    const site={heightAt:()=>-2,waterAt:()=>level,meshes:[]}
    const p=prepareStructure(kind,span,{},site)
    const full=p.instantiate(rows,'full').describe(0)
    level=1.6
    site.meshes.push(box(0,1,0,20,1,5))
    const low=p.instantiate(rows,'low').describe(0)
    assert.deepEqual(low.footings,full.footings)
    assert.deepEqual(low.surfaces,full.surfaces)
    p.dispose()
  }
})

test('an uphill stone flight meets a high bridge socket over an uneven shoulder',()=>{
  const path=[{x:0,z:0},{x:2,z:0}]
  const terrain={heightAt:(x,z)=>.16*x+.22*z+.1*Math.sin(x*3)}
  const step=buildStructure('stoneStairs',path,{endY:1.04},terrain)
  near(step.plan.endY,1.04)
  const walk=createWalkSurface(terrain)
  walk.add('access',step.plan)
  near(walk.sample(2,0).floorY,1.04)
  assert.throws(()=>buildStructure('stoneStairs',path,{endY:.18},terrain),/socket/)
  assert.throws(()=>buildStructure('stoneStairs',path,{endY:1.2,rise:.83},terrain),/rise/)
  step.dispose()
})

test('a dry rock shelf produces a continuous approach and an overlapping rock blocks its buried shelf',()=>{
  const site={heightAt:()=>0,meshes:[box(0,0,0,2,2,8)]}
  const model=buildStructure('boardwalk',span,{},site)
  const walk=createWalkSurface(site)
  walk.add('access',model.plan)
  let feet
  for(let i=0;i<=120;i++){
    const here=walk.sample(-6+i/10,0,feet)
    if(i>0)assert.ok(Math.abs(here.floorY-feet)<.01401)
    assert.equal(here.blocked,false)
    assert.equal(here.id,'access')
    feet=here.floorY
  }
  model.dispose()
  const overlap=createWalkSurface({heightAt:()=>-2,meshes:[
    box(0,0,0,8,4,8),box(0,2,0,8,6,8),box(0,4.5,0,8,.1,8)
  ]})
  assert.ok(overlap.sample(0,0,2).blocked)
  near(overlap.sample(0,0).floorY,5)
})

test('a dry deck overhead reserves space for the actual framing and rising swimmers',()=>{
  const dry=createWalkSurface()
  const low=buildStructure('boardwalk',span,{deckRise:1.9})
  dry.add('route',low.plan)
  assert.ok(dry.sample(0,0,0).headroom<1.65)
  assert.equal(dry.sample(0,0,0).blocked,true)
  low.dispose()
  let level=1.3
  const swim=createWalkSurface({heightAt:()=>-2,waterAt:()=>level})
  const high=buildStructure('archBridge',span,{startY:2,endY:2,rise:.2})
  swim.add('span',high.plan)
  assert.ok(swim.sample(0,0,0).blocked)
  level=0
  assert.equal(swim.sample(0,0,0).blocked,false)
  high.dispose()
})

test('the clearance prism distinguishes an underpass from a low edge',()=>{
  const lower=box(0,.35,0,1.3,1.9,2), upper=box(0,3.8,0,1.1,.4,2)
  const site={heightAt:()=>0,meshes:[upper],ceiling:1}
  const under=buildStructure('boardwalk',span,{deckRise:.3},site)
  near(under.plan.clearance.lift,0)
  const narrow=buildStructure('boardwalk',span,{deckRise:.3}, {...site,meshes:[lower,upper]})
  assert.ok(narrow.plan.clearance.lift>1 && narrow.plan.clearance.lift<1.5)
  const pier=buildStructure('boardwalk',span,{deckRise:.3,headroom:2}, {...site,meshes:[lower,upper]})
  assert.ok(pier.plan.clearance.lift>3)
  for(const s of pier.plan.surfaces)
    for(const rock of [lower,upper])assert.equal(rock.intersects(s.points,{above:1.9,below:.12}),false)
  const walk=createWalkSurface(site)
  walk.add('under',under.plan)
  near(walk.sample(0,0,.3).headroom,3.3)
  near(walk.sample(0,0,.3).floorY,.3)
  const tunnel=createWalkSurface({heightAt:()=>0,meshes:[box(0,1.55,0,2,.3,2)]})
  assert.ok(tunnel.sample(0,0,0).blocked)
  assert.ok(createWalkSurface({...site,meshes:[lower]}).sample(0,0,0).blocked)
  under.dispose();narrow.dispose();pier.dispose()
})

test('anchoring on a transformed rock persists across visual and structure detail changes',()=>{
  const ledge=box(0,1,0,14,2,4)
  const site={heightAt:()=>-1,waterAt:2.55,meshes:[ledge]}
  const p=prepareStructure('pavilion',[{x:-3,z:0},{x:3,z:0}],{freeboard:.48,width:3},site)
  const coords=[{id:'p',matrix:new Matrix4().makeRotationY(.5).setPosition(15,4,7)}]
  const low=p.instantiate(coords,'low'), full=p.instantiate(coords,'full')
  const base=low.describe(0)
  assert.deepEqual(base.footings,full.describe(0).footings)
  assert.deepEqual(base.surfaces,full.describe(0).surfaces)
  assert.ok(base.footings.length>=4)
  for(const foot of base.footings)near(foot.position.y,6)
  const walk=createWalkSurface({heightAt:()=>6,waterAt:6.55})
  walk.add('refuge',base)
  near(walk.sample(15,7).floorY,7.03)
  const rail=buildStructure('terraceRail',span,{},site)
  for(const foot of rail.plan.footings)near(foot.position.y,2)
  rail.dispose();p.dispose()
})

test('stone routes and exposed treads are walkable. Clear zones and land between stones are not decks',()=>{
  const walk=createWalkSurface(()=>-1)
  for(const kind of ['paving','ramp','platform','hillside','stoneStairs','stepping','stairs','steppingLogs','terraceStairs','rotunda']) {
    const model=buildStructure(kind,[{x:-2,z:0},{x:2,z:0}],{},x=>.13*x)
    const data=walk.add(kind,model.plan)
    assert.ok(data.indices.length>0)
    const points=model.plan.surfaces[0].points
    const mean=k=>points.reduce((s,p)=>s+p[k],0)/points.length
    const hit=walk.sample(mean('x'),mean('z'))
    assert.equal(hit.id,kind,kind)
    if(kind==='stepping'||kind==='steppingLogs')assert.equal(walk.sample(-1.9999,1).source,'terrain')
    walk.clear()
    model.dispose()
  }
  const furniture=buildStructure('table',[{x:0,z:0},{x:1.55,z:0}])
  assert.throws(()=>walk.add('decor',furniture.plan),/walkable/)
  furniture.dispose()
})

test('oblique end sections include both exact connector centres',()=>{
  const points=Array.from({length:101},(_,i)=>({x:i/10-5,z:.7*Math.sin(i*.05+1)+.005*(i%3)}))
  const deck=buildStructure('boardwalk',points,{width:.75,pattern:'along',maxGrade:.14},()=>0)
  const walk=createWalkSurface()
  walk.add('deck',deck.plan)
  for (const p of [points[0],points.at(-1),...deck.plan.connectors.map(c=>c.position)]) {
    assert.equal(walk.sample(p.x,p.z).id,'deck')
  }
  deck.dispose()
})

test('malformed terrain and unknown water are rejected before use',()=>{
  assert.throws(()=>buildStructure('pavilion',span,{},{}),/heightAt/)
  assert.throws(()=>createWalkSurface({heightAt:()=>0,meshes:[{}]}),/createTerrainMesh/)
  assert.throws(()=>createWalkSurface(()=>0,{bodyHeight:NaN}),/bodyHeight/)
  assert.throws(()=>buildStructure('pavilion',span,{freeboard:-1},river),/freeboard/)
  assert.throws(()=>buildStructure('archBridge',span,{headroom:-3},river),/headroom/)
  assert.throws(()=>createWalkSurface({heightAt:()=>0,waterAt:()=>undefined}).sample(0,0),/waterAt/)
  assert.throws(()=>createWalkSurface().sample(0,NaN),/finite/)
  assert.throws(()=>createWalkSurface().add('bad',{surfaces:[{role:'deck',points:[]}]}),/polygon/)
})
