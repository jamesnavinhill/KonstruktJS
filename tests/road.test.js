import test from 'node:test'
import assert from 'node:assert/strict'
import { BoxGeometry, Matrix4, Mesh, Raycaster, Vector3 } from 'three'
import { approachTo, buildStructure, createTerrainMesh, createWalkSurface, describePlacement, roadOnBridge } from 'konstruktjs'

const line=[{x:-7,z:0},{x:7,z:0}]
const arc=[-1,-.5,0,.5,1].map(t=>({x:t*7,z:1.55*(t*t-.5)}))
const near=(a,b,tol=1e-7)=>assert.ok(Math.abs(a-b)<tol,`${a} vs ${b}`)
const roles=m=>new Set(m.plan.parts.map(p=>p.role))
const at=(row,d)=>({x:row.center.x+row.across.x*d,z:row.center.z+row.across.z*d})

test('cross sections put the gutter below the crown and each kerb on the bed',()=>{
  const model=buildStructure('road',line,{width:3,crossfall:.03,kerbHeight:.135,gutterWidth:.2,shoulderWidth:.5})
  const walk=createWalkSurface()
  try {
    assert.equal(model.stats.batches,1)
    assert.deepEqual(roles(model),new Set(['roadbed','carriageway','gutter','kerb','shoulder']))
    assert.equal(model.plan.road.overallWidth,4.71)
    const {indices}=walk.add('street',model.plan)
    assert.equal(indices.length,model.plan.surfaces.length*6)
    const y=walk.sample(0,0).floorY, edge=y-.045
    for (const sign of [-1,1]) {
      const probe=(d,role,h)=>{
        const hit=walk.sample(0,sign*d)
        assert.equal(hit.role,role)
        near(hit.floorY,h)
        assert.equal(hit.blocked,false)
        assert.equal(model.plan.parts.find(p=>p.id===hit.partId).role,role)
      }
      probe(1.25,'carriageway',y-.0375)
      probe(1.628,'gutter',edge-.018)
      probe(1.77,'kerb',edge+.135)
      probe(2.105,'shoulder',edge-.01)
      assert.equal(walk.sample(0,sign*2.36).id,null)
    }
  } finally {model.dispose()}
})

test('bends and cross slopes keep full and low road surfaces aligned with the actual triangles',()=>{
  const ground=(x,z)=>.085*x+.071*z+.028*Math.sin(x*1.1)
  for(const profile of ['street','country','path']){
    const full=buildStructure('road',arc,{profile,seed:77},ground)
    const low=buildStructure('road',arc,{profile,seed:77,detail:'low'},ground)
    try{
      assert.deepEqual(low.plan.surfaces,full.plan.surfaces)
      assert.deepEqual(low.plan.connectors,full.plan.connectors)
      assert.deepEqual(low.plan.parts.map(p=>p.id),full.plan.parts.map(p=>p.id))
      assert.ok(low.stats.triangles<full.stats.triangles)
      if(profile!=='street') assert.deepEqual(roles(full),new Set(['roadbed','carriageway','shoulder']))
      const route=full.plan.road
      const walk=createWalkSurface(ground)
      walk.add('lane',full.plan)
      full.group.updateMatrixWorld(true)
      const ray=new Raycaster(new Vector3(0,10,0),new Vector3(0,-1,0))
      for(let i=1;i<route.sections.length;i++){
        const a=route.sections[i-1],b=route.sections[i]
        assert.ok(Math.abs(a.center.y-b.center.y)<=route.maxGrade*(b.station-a.station)+1e-8)
        for(const lane of [-.49,-.41,0,.32,.49]){
          const d=route.overallWidth*lane, u=at(a,d),v=at(b,d)
          const x=u.x*.45+v.x*.55,z=u.z*.45+v.z*.55
          const hit=walk.sample(x,z)
          assert.equal(hit.id,'lane')
          assert.ok(hit.floorY>=ground(x,z)+.02)
          if (i%11===1){
            ray.ray.origin.set(x,10,z)
            const actual=ray.intersectObject(full.group,true)[0]
            near(actual.point.y,hit.floorY,1e-5)
          }
        }
      }
    } finally {full.dispose();low.dispose()}
  }
})

test('a grade-limited loop closes in height, tangent and travel with no free socket',()=>{
  const path=Array.from({length:65},(_,i)=>({x:10*Math.cos(i*Math.PI/32),z:10*Math.sin(i*Math.PI/32)}))
  const ground=(x,z)=>Math.max(0,1.25-Math.hypot(x-10,z-.7))
  const m=buildStructure('road',path,{profile:'path',maxGrade:.065},ground)
  try {
    const {sections}=m.plan.road
    assert.ok(m.plan.closed)
    assert.deepEqual(m.plan.connectors,[])
    for (const key of ['center','across']) assert.deepEqual(sections[0][key],sections.at(-1)[key])
    const walk=createWalkSurface(ground)
    walk.add('loop',m.plan)
    for (let i=1;i<sections.length;i++) {
      const a=sections[i-1],b=sections[i]
      assert.ok(Math.abs(a.center.y-b.center.y)<.065*(b.station-a.station)+1e-7)
      near(walk.sample(b.center.x,b.center.z).floorY,b.center.y)
    }
  } finally {m.dispose()}
  assert.throws(()=>buildStructure('road',path,{profile:'path',endY:2}),/closed/i)
})

test('the bridge recipe seats one 80 mm wearing course on a sloped, unpaved arch',()=>{
  const options={profile:'masonry',width:5.373,clearSpan:3.78,clearRise:1.621,
    startY:.09,endY:.19,springYStart:-4.17,springYEnd:-4.02,paving:false}
  const bridge=buildStructure('archBridge',[{x:-4.3,z:0},{x:4.3,z:0}],options)
  const placement=new Matrix4().makeRotationY(.51).setPosition(86521,4,23601)
  try {
    for(const frame of [bridge.plan,describePlacement(bridge.plan,placement)]) {
      const recipe=roadOnBridge(frame)
      const road=buildStructure(recipe.kind,recipe.points,recipe.options)
      try {
        assert.deepEqual(roles(road),new Set(['carriageway']))
        assert.equal(road.plan.surfaces.length,frame.arch.deckPanels.length)
        for(const [i,s] of road.plan.surfaces.entries()){
          near(s.below,.08)
          for(const [j,p] of s.points.entries())
            for(const dim of ['x','y','z']) near(p[dim],frame.arch.deckPanels[i].points[j][dim])
        }
        const walk=createWalkSurface(()=>frame===bridge.plan?-4.9:-.9)
        walk.add('road',road.plan)
        walk.add('arch',frame)
        for(const {x,y,z} of frame.arch.deckLine) {
          const top=walk.sample(x,z)
          assert.equal(top.id,'road')
          near(top.floorY,y)
          assert.equal(top.blocked,false)
        }
        const crown=frame.arch.deckLine[Math.floor(frame.arch.deckLine.length/2)]
        const swimmer=walk.sample(crown.x,crown.z,crown.y-4.9)
        assert.ok(!swimmer.blocked && swimmer.headroom>2.3 && swimmer.headroom<2.5)
      } finally {road.dispose()}
    }
    assert.throws(()=>roadOnBridge(bridge.plan,{width:2}),/dimensions/)
    assert.throws(()=>roadOnBridge({...bridge.plan,arch:{paving:true}}),/paving/)
  } finally {bridge.dispose()}
})

test('a raised road is solid fill, and water can overtop it after placement',()=>{
  const valley=x=>Math.abs(x)<4?-4:0
  const m=buildStructure('road',line,{profile:'country',startY:.16,endY:.16},valley)
  let water=-.2
  const walk=createWalkSurface({heightAt:valley,waterAt:()=>water})
  try {
    walk.add('causeway',m.plan)
    assert.equal(walk.sample(0,0,-4).blocked,true)
    assert.equal(walk.sample(0,0).mode,'walk')
    water=.48
    assert.equal(walk.sample(0,0,.16).mode,'wade')
    water=1.6
    assert.equal(walk.sample(0,0,.16).mode,'swim')
  } finally {m.dispose()}
})

test('low rock eaves and incompatible street sockets fail before mesh allocation',()=>{
  const rock=new Mesh(new BoxGeometry(.008,.1,.16))
  rock.position.set(1.307,2.4,.37)
  const site={heightAt:()=>0,ceiling:.45,meshes:[createTerrainMesh(rock)]}
  assert.throws(()=>buildStructure('road',line,{headroom:2.5},site),/headroom/)
  const low=buildStructure('road',line,{headroom:2},site)
  const socket=low.plan.connectors[1]
  const r=approachTo('road',socket,2,{profile:'country'})
  assert.equal(r.options.endY,socket.position.y)
  assert.equal(r.options.width,socket.width)
  assert.equal(r.options.crossfall,low.plan.road.crossfall)
  assert.throws(()=>approachTo('road',socket,2,{width:5}),/width|wider/)
  assert.throws(()=>approachTo('road',socket,2,{crossfall:.03}),/crossfall/)
  assert.throws(()=>approachTo('road',socket,2,{profile:'bridge'}),/ground profile/)
  low.dispose()
  rock.geometry.dispose()
  rock.material.dispose()
})

test('a snapped extension matches the entire transverse profile at either end',()=>{
  for (const profile of ['street','country','path']) {
    const model=buildStructure('road',line,{profile,width:3.4,crossfall:.037,shoulderWidth:.43,kerbHeight:.152,gutterWidth:.245})
    const walk=createWalkSurface()
    walk.add('original',model.plan)
    try {
      for (const slot of describePlacement(model.plan).connectors) {
        const r=approachTo('road',slot,4)
        const extension=buildStructure(r.kind,r.points,r.options)
        try {
          const other=createWalkSurface()
          other.add('extension',extension.plan)
          near(extension.plan.road.overallWidth,model.plan.road.overallWidth)
          for(let i=-49;i<=49;i++){
            const x=slot.position.x, z=i*model.plan.road.overallWidth/100
            const a=walk.sample(x,z), b=other.sample(x,z)
            assert.equal(a.role,b.role)
            near(a.floorY,b.floorY)
          }
        } finally {extension.dispose()}
      }
    } finally {model.dispose()}
  }
})

test('a level junction clears its whole footprint and rejects a rock over the spur',()=>{
  const ends=[{x:-3.2,z:0},{x:3.2,z:0}]
  const ground=(x,z)=>.075*x+Math.max(0,z*.13)
  const m=buildStructure('roadJunction',ends,{side:'right'},ground)
  try {
    near(m.plan.connectors[0].position.y,m.plan.connectors[1].position.y)
    for(const surface of m.plan.surfaces)for(const p of surface.points)
      assert.ok(p.y>=ground(p.x,p.z)+.028-1e-7)
    assert.throws(()=>buildStructure('roadJunction',ends,{levelY:.09},ground),/level/)
    // This cliff lies outside the turn. It should not lift the junction.
    const extra=buildStructure('roadJunction',ends,{},(x,z)=>x>2.6&&z>3?5:0)
    try {assert.ok(extra.plan.junction.center.y<.1)} finally {extra.dispose()}
  } finally {m.dispose()}
  const rock=new Mesh(new BoxGeometry(.06,.12,.17))
  rock.position.set(.37,1.3,3.98)
  try{
    const site={heightAt:()=>0,ceiling:.45,meshes:[createTerrainMesh(rock)]}
    assert.throws(()=>buildStructure('roadJunction',ends,{},site),/headroom/)
  } finally {rock.geometry.dispose();rock.material.dispose()}
  for(const options of [{branchLength:.1},{cornerRadius:3.2},{branchProfile:'street'},{side:'both'},
      {branchWidth:6},{branchShoulderWidth:0},{branchCrossfall:.25},{levelY:NaN}])
    assert.throws(()=>buildStructure('roadJunction',ends,options))
  assert.throws(()=>buildStructure('roadJunction',[ends[0],{x:0,z:.6},ends[1]]),/two street ends/)
})

test('placed road profiles, fixed grades, and invalid input',()=>{
  const model=buildStructure('road',line,{startY:.8,endY:1.1,maxGrade:.1})
  const matrix=new Matrix4().makeRotationY(Math.PI/2).setPosition(3,8,2)
  try {
    near(model.plan.connectors[0].position.y,.8)
    near(model.plan.connectors[1].position.y,1.1)
    for (const {center,station} of model.plan.road.sections) near(center.y,.8+.3*station/14)
    const placed=describePlacement(model.plan,matrix)
    near(placed.road.sections[0].center.y,8.8)
    near(placed.road.sections[0].across.x,1)
    near(placed.road.sections[0].across.z,0)
  } finally {model.dispose()}
  for(const options of [{width:.7},{width:8.1},{maxGrade:-.01},{crossfall:.1},{maxGrade:null},
    {profile:'bogus'},{shoulderWidth:.025},{kerbHeight:0},{gutterWidth:0},{blockLength:.1},
    {startY:-1},{startY:.1,endY:2,maxGrade:.04},{profile:'bridge'}])
    assert.throws(()=>buildStructure('road',line,options))
  assert.throws(()=>buildStructure('road',[{x:0,z:0},{x:4,z:0},{x:4,z:1},{x:0,z:1}],{width:3}),/fold|turn|bend/)
})
