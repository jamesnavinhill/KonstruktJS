import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from '../src/stonecraft/stairs.js'

const line=[{x:-3,z:0},{x:3,z:0}]
const sloped=[{x:-3,z:.35},{x:3,z:-.35}]
const ground=(x,z)=>.13*x+.08*z+.012*Math.sin(1.7*x-z)
const close=(a,b,tol=1e-7)=>assert.ok(Math.abs(a-b)<tol,`${a} != ${b}`)
function lateral(point,path) {
  const [a,b]=path,L=Math.hypot(b.x-a.x,b.z-a.z)
  const dx=(b.x-a.x)/L,dz=(b.z-a.z)/L
  return -(point.x-a.x)*dz+(point.z-a.z)*dx
}

function triangles(result) {
  return result.plan.parts.reduce((sum,p)=>sum+p.triangleCount,0)
}

test('the legacy single terrace remains the default layout',()=>{
  const options={rise:1.32,targetRiser:.16,wings:1.1,railing:'pipe',seed:27}
  const original=build('terraceStairs',line,options,ground)
  const explicit=build('terraceStairs',line,{...options,layout:'single'},ground)
  assert.deepEqual(explicit.plan,original.plan)
  for(const [i,mesh] of original.group.children.entries())
    assert.deepEqual(explicit.group.children[i].geometry.attributes.position.array,mesh.geometry.attributes.position.array)
})

test('double terraces share a fitted rise, walkable court and upper landing in both detail tiers',()=>{
  const options={layout:'double',width:1.65,courtWidth:2.6,rise:1.38,targetRiser:.16,seed:43}
  const full=build('terraceStairs',sloped,options,ground)
  const low=build('terraceStairs',sloped,{...options,detail:'low'},ground)
  const {plan}=full, lite=low.plan, t=plan.terrace
  assert.equal(t.layout,'double')
  assert.equal(t.courtWidth,2.6)
  assert.equal(t.flightWidth,1.65)
  assert.deepEqual(plan.connectors,lite.connectors)
  assert.deepEqual(plan.surfaces,lite.surfaces)
  assert.deepEqual(t,lite.terrace)
  assert.deepEqual(plan.stair,lite.stair)
  assert.equal(plan.rails.length,3)
  assert.deepEqual(plan.rails.map(r=>r.role).sort(),['inner-stair','inner-stair','upper-court'])
  assert.deepEqual(t.flights.map(f=>f.id),['left','right'])
  assert.equal(typeof t.lowerCourt.floorY,'undefined')
  assert.deepEqual(JSON.parse(JSON.stringify(t)),t)
  assert.ok(triangles(low)<triangles(full))

  const bottomLeft=plan.connectors.find(c=>c.id==='bottom-left')
  assert.ok(bottomLeft)
  for(const surface of plan.surfaces.filter(s=>s.flight)) {
    const part=plan.parts.find(p=>p.id===surface.id)
    assert.ok(part.step>=0)
    const expected=bottomLeft.position.y+(part.step+1)*plan.stair.riser
    for(const p of surface.points) {
      close(p.y,expected)
      assert.ok(p.y>ground(p.x,p.z),`${surface.flight} step ${part.step} intersects terrain`)
      assert.ok(Math.abs(lateral(p,sloped))>t.courtWidth/2-.001,'flight surface intrudes into the clear court')
    }
  }
  for(const role of ['court-floor','upper-landing']) {
    const surface=plan.surfaces.find(s=>s.role===role)
    assert.equal(surface.points.length,4)
    assert.ok(surface.id)
  }
  for(const connector of ['bottom-left','bottom-right','top-left','top-right','bottom','top','court'])
    assert.ok(plan.connectors.some(c=>c.id===connector),connector)
  for(const footing of plan.footings) {
    close(footing.position.y,ground(footing.position.x,footing.position.z))
    assert.ok(footing.embed>0)
  }
  for(const part of plan.parts) {
    assert.ok(part.id&&part.role&&part.triangleCount>0)
    assert.ok(part.bounds.min.x<=part.bounds.max.x&&part.bounds.min.y<=part.bounds.max.y)
  }
  for(const mesh of full.group.children)
    assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite),mesh.name)
})

test('court width, stair surface and rail toggles stay bounded and stable',()=>{
  const narrow=build('terraceStairs',line,{layout:'double',courtWidth:1.2,railing:'none'})
  assert.equal(narrow.plan.terrace.courtWidth,1.6)
  assert.equal(narrow.plan.rails.length,0)
  assert.ok(!narrow.plan.parts.some(p=>p.role==='rail'))
  const wide=build('terraceStairs',line,{layout:'double',courtWidth:9})
  assert.equal(wide.plan.terrace.courtWidth,5)
  assert.throws(()=>build('terraceStairs',line,{layout:'double',width:4.2,courtWidth:5,wings:4}),/16 m/)
  assert.throws(()=>build('terraceStairs',[{x:0,z:0},{x:1.8,z:0}],{layout:'double'}),/2–8 m/)
  assert.throws(()=>build('terraceStairs',line,{layout:'paired'}),/single or double/)
  assert.throws(()=>build('terraceStairs',line,{layout:'double'},()=>NaN),/heightAt/)
})
