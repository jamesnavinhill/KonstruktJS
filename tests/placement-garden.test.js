import test from 'node:test'
import assert from 'node:assert/strict'
import { Matrix4, Raycaster, Vector3 } from 'three'
import { buildStructure, createGateRig, createSnapIndex, createWalkSurface, describePlacement } from 'konstruktjs'

const move=new Matrix4().makeRotationY(.52).setPosition(154,8,-75)
const point=p=>new Vector3(p.x,p.y,p.z)
const average=points=>points.reduce((s,p)=>s.add(point(p)),new Vector3()).divideScalar(points.length)
const near=(a,b,tolerance=1e-7)=>assert.ok(Math.abs(a-b)<tolerance,`${a} vs ${b}`)
const equalPoint=(a,b)=>near(point(a).distanceTo(point(b)),0)
const line=[{x:-3,z:0},{x:3,z:0}]

test('stone planting cells and their fill stay disjoint after placement on a slope',()=>{
  for(const soil of [false,true]){
    const m=buildStructure('bondedWall',line,{shape:'backed',cells:3,soil,height:1.55,bedHeight:.52},
      (x,z)=>.075*x-.02*z)
    try{
      const data=describePlacement(m.plan,move)
      const surfaces=data.surfaces.filter(s=>s.role==='planting')
      assert.equal(surfaces.length,soil?3:0)
      assert.equal(data.bond.cells.length,3)
      assert.deepEqual(data.planting,surfaces[0])
      for(const [i,c] of data.bond.cells.entries()){
        const source=m.plan.bond.cells[i]
        for(const [j,p] of c.outline.entries()){
          equalPoint(p,point(source.outline[j]).applyMatrix4(move))
          if(!soil)continue
          near(p.y,c.soilY)
          equalPoint(p,surfaces[i].points[j])
          equalPoint(c.floor[j],point(source.floor[j]).applyMatrix4(move))
          assert.ok(c.floor[j].y<c.soilY)
        }
        if(!soil){assert.equal(c.floor,null);assert.equal(c.soilY,null)}
      }
    }finally{m.dispose()}
  }
})

test('a rotated gazebo keeps its threshold, water sample, approach and eaves together',()=>{
  for(const shape of ['square','hexagon','octagon']){
    const g=buildStructure('gazebo',[{x:-1,z:.5},{x:0,z:3}],{shape,baseRise:.44},
      {heightAt:(x,z)=>.035*z-.01*x,waterAt:.41})
    try{
      const data=describePlacement(g.plan,move),w=data.gazebo,v=g.plan.gazebo
      const walk=createWalkSurface()
      walk.add('g',data)
      const snap=createSnapIndex()
      snap.add('g',data)
      near(w.deckY,v.deckY+8)
      near(w.waterY,8.41)
      near(w.entrance.landing.elevation,v.entrance.landing.elevation+8)
      near(Math.sin(w.orientation),w.entrance.direction.z)
      const entry=w.entrance.threshold
      equalPoint(entry,point(v.entrance.threshold).applyMatrix4(move))
      equalPoint(entry,data.connectors.find(c=>c.id==='entrance').position)
      assert.equal(snap.nearest(entry).type,'connector')
      for(const [i,s] of w.sections.entries()){
        equalPoint(s.deckBearing,point(v.sections[i].deckBearing).applyMatrix4(move))
        near(Math.cos(s.angle),point(s.footing).sub(point(w.center)).setY(0).normalize().x)
        near(s.ridge.y,w.ridgeY)
      }
      for(const s of [...w.steps,w.entrance.landing]){
        const mid=average(s.points),hit=walk.sample(mid.x,mid.z)
        near(hit.floorY,mid.y)
        assert.ok(!hit.blocked)
      }
      assert.equal(walk.sample(w.center.x,w.center.z).role,'deck')
      assert.notEqual(w.entrance.openingPostIds,v.entrance.openingPostIds)
      assert.notEqual(w.accessClearance.points,v.accessClearance.points)
    }finally{g.dispose()}
  }
})

test('portal stations follow the authored wall, both directions, including leaf pivots and stepped crowns',()=>{
  const ends=[{x:0,z:0},{x:8,z:6}]
  for(const direction of [1,-1])for(const at of [1.5,2.7,5,7.3,8.5]){
    const path=direction===1?ends:[...ends].reverse()
    const base=path[0]
    const g=buildStructure('gardenPortal',path,{openingAt:at,openingWidth:1.28,gate:'single',
      side:direction===1?'right':'left',parapet:'none',wingProfile:'stepped'},(x,z)=>x*.027-z*.015)
    const rig=createGateRig(g)
    try{
      const {portal,portalWings:w,gates,sections}=g.plan
      near(portal.position.x,base.x+direction*.8*at)
      near(portal.position.z,base.z+direction*.6*at)
      near(gates[0].at,at)
      near(gates[0].requestedAt,at)
      near(portal.center,at)
      near(point(portal.from).distanceTo(point(portal.to)),1.28)
      near((w.central.from+w.central.to)/2,at)
      for(const [i,s] of sections.entries()){
        near(s.fromStation,i===0?0:sections[i-1].toStation)
        assert.ok(s.toStation-s.fromStation>.649999)
      }
      near(sections.at(-1).toStation,10)
      rig.setAngles(42)
      const placed=describePlacement(g.plan,move).portalWings
      for(const [a,b] of [[w.central,placed.central],...w.wings.map((wing,i)=>[wing,placed.wings[i]])]){
        near(a.topY+8,b.topY)
        for(const [j,p] of a.corners.entries())equalPoint(point(p).applyMatrix4(move),b.corners[j])
      }
    }finally{rig.dispose();g.dispose()}
  }
  for(const openingAt of [-2,NaN,Infinity,'left',9.55])
    assert.throws(()=>buildStructure('gardenPortal',ends,{openingAt}),/passage|openingAt/)
  assert.throws(()=>buildStructure('vineyardWall',ends,{openingAt:3}),/passage/)
})

test('walk clearance follows the portal stones, the two lift gates and the upper deck after placement',()=>{
  for(const detail of ['low','full'])for(const mode of ['passage','sluice'])for(const lift of mode==='passage'?[0]:[0,.4]){
    const m=buildStructure('vault',line,{mode,detail,...(mode==='sluice'?{gateLift:lift}:{})},x=>x*.035)
    try{
      const data=describePlacement(m.plan,move),v=data.vault
      const walk=createWalkSurface(()=>8,{bodyHeight:.3})
      walk.add('passage',data)
      for(const f of m.plan.footings)near(f.position.y,f.position.x*.035)
      for(const p of v.passages){
        const gate=v.gates.find(g=>g.openingId===p.id)
        const z=point(v.zAxis)
        for(const t of [0,.03,.17,.27,.54,p.depth-.06,p.depth]){
          const a=point(p.portals[0]).addScaledVector(z,t)
          const hit=walk.sample(a.x,a.z,p.floorY)
          assert.equal(hit.role,gate?'channel-floor':'floor')
          near(hit.floorY,p.floorY)
          const underGate=!!gate&&t===.17
          near(hit.headroom,underGate?lift:p.clearHeight)
          assert.equal(hit.blocked,underGate&&lift===0)
        }
        if(gate){
          const q=average(gate.blockingPlane)
          near(q.y,gate.bottomY)
          assert.equal(walk.sample(q.x,q.z).role,'deck')
        }
        const solid=point(p.center).addScaledVector(point(v.xAxis),p.clearSpan/2+.1)
        assert.equal(walk.sample(solid.x,solid.z,p.floorY).blocked,true)
      }
      // A dense transverse sweep detects sub-centimetre daylight seams
      // between the radial blocks, including the two halves of the key.
      m.group.updateMatrixWorld(true)
      const raw=m.plan.vault
      const up=new Vector3(0,1,0)
      for(const p of raw.passages)for(const edge of [1,-1])for(let i=-25;i<=25;i++){
        const origin=point(p.center).addScaledVector(point(raw.xAxis),i*p.clearSpan/53)
          .addScaledVector(point(raw.zAxis),edge*(p.depth/2-.06)).setY(p.springY-.02)
        const ceiling=new Raycaster(origin,up).intersectObjects(m.group.children)[0]
        assert.ok(ceiling)
        assert.ok(ceiling.point.y<=p.crownY+.00002)
        const world=origin.clone().applyMatrix4(move)
        near(walk.sample(world.x,world.z,v.floorY).headroom,ceiling.point.y-p.floorY,2e-5)
      }
    }finally{m.dispose()}
  }
})
