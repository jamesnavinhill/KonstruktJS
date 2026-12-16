import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Raycaster, Vector3 } from 'three'
import { buildStructure, createWalkSurface, describePlacement } from 'konstruktjs'

const line = [{x:0,z:0},{x:8,z:0}]
const close = (a,b) => assert.ok(Math.abs(a-b) < 1e-6, a + ' != ' + b)
const vec = ({x,y,z}) => new Vector3(x,y,z)
const river = {heightAt:(x,z)=>.26-.6*x-.1*z, waterAt:x=>x>.53?-.09:null}

function checkSupports(plan,heightAt) {
  const feet = plan.frame.knoten.filter(p=>p.rolle==='fundament')
  assert.equal(plan.footings.length,feet.length)
  const parts = new Map(plan.parts.map(p=>[p.id,p]))
  const seen = new Set()
  for (const {id,position:{x,y,z},embed} of plan.footings) {
    const part = parts.get(id)
    assert.ok(part.role==='pile' || part.role==='upright')
    close(y,heightAt(x,z))
    close(part.from.y,y-embed)
    close(part.from.x,x)
    close(part.from.z,z)
    assert.ok(embed>=.12-1e-6)
    seen.add([x,z].join(','))
  }
  assert.equal(seen.size,feet.length)
}

function checkWalk(plan,grade) {
  for (const [i,{points:p}] of plan.surfaces.entries()) {
    if (i || plan.closed) {
      const prev = plan.surfaces.at(i-1).points
      for (const [a,b] of [[prev[1],p[0]],[prev[2],p[3]]]) {
        close(a.x,b.x)
        close(a.z,b.z)
        if (plan.kind==='boardwalk') close(a.y,b.y)
      }
    }
    // Both possible triangle diagonals must stay convex and within grade.
    for (let j=0;j<4;j++) {
      const [a,b,c] = [0,1,2].map(k=>vec(p[(j+k)%4]))
      const n = b.sub(a).cross(c.sub(a))
      assert.ok(n.y < -1e-7 && Math.hypot(n.x,n.z) <= -n.y*(grade+1e-7))
    }
  }
}

test('Both plank patterns clear a sloping riverbed and seat each offset pile',()=>{
  for (const pattern of ['across','along']) {
    const m = buildStructure('boardwalk',line,{pattern,railing:'none'},river)
    const {plan} = m
    checkWalk(plan,.14)
    checkSupports(plan,river.heightAt)
    assert.equal(plan.footings.length,10)
    assert.deepEqual(describePlacement(plan).footings,plan.footings)
    close(plan.connectors[0].position.y, .26+.08+.85)
    close(plan.connectors[1].position.y, -.09+.45)
    const ray = new Raycaster(new Vector3(0,5,.03),new Vector3(0,-1,0))
    for (const {role,id,points:[a,b]} of plan.surfaces) {
      assert.equal(role,'deck')
      if (pattern==='across') assert.ok(plan.parts.some(p=>p.id===id && p.role==='board'))
      ray.ray.origin.x = (a.x+b.x)/2
      const hit = ray.intersectObject(m.group)[0]
      close(hit.point.y,(a.y+b.y)/2)
      if (river.waterAt(hit.point.x)!==null) assert.ok(hit.point.y >= -.09+.45-1e-6)
    }
    m.dispose()
  }
})

test('A wet rim alone controls a level pier without a spike at the water mask',()=>{
  for (const points of [line,[...line].reverse()]) {
    const m = buildStructure('boardwalk',points,{maxGrade:0,freeboard:.32,deckRise:.24},{
      heightAt:()=>-8,waterAt:(x,z)=>z>.78 && x>1.92 && x<6?0:null
    })
    for (const y of m.plan.surface) close(y,.32)
    checkWalk(m.plan,0)
    m.dispose()
  }
})

test('Grade limiting carries over a curved seam and does not duplicate its frame',()=>{
  const loop = Array.from({length:81},(_,i)=>({x:6*Math.cos(i*Math.PI/40),z:6*Math.sin(i*Math.PI/40)}))
  const terrain = {heightAt:(x,z)=>-.8+.25*z,waterAt:x=>x>4.5?.24:null}
  const m = buildStructure('boardwalk',loop,{maxGrade:.08,deckRise:.35},terrain)
  assert.ok(m.plan.closed)
  assert.deepEqual(m.plan.connectors,[])
  checkWalk(m.plan,.08)
  checkSupports(m.plan,terrain.heightAt)
  close(m.plan.surface[0],m.plan.surface.at(-1))
  m.dispose()
})

test('Inside bends respect the grade on the actual staggered planks',()=>{
  const loop = Array.from({length:61},(_,i)=>({x:4*Math.cos(i*Math.PI/30),z:4*Math.sin(i*Math.PI/30)}))
  const waterAt = (x,z)=>x+.3*z<-.9 || x+.3*z>2.9 ? null : .1*Math.sin(.45*x+70)-.12*z+.3
  const m = buildStructure('boardwalk',loop,{
    pattern:'along',width:3,plankWidth:.3,plankGap:.04,bay:3.2,deckRise:.24,maxGrade:.14
  },{heightAt:(x,z)=>-1+.35*Math.sin(1.6*x)+.25*Math.sin(.6*z)+.035*z,waterAt})
  const {index,attributes:{position}} = m.group.children[0].geometry
  const vertex = i => new Vector3().fromBufferAttribute(position,index.getX(i))
  const walk = createWalkSurface(()=>-100)
  walk.add('bend',m.plan)
  for (const p of m.plan.parts.filter(p=>p.component==='rail')) {
    const mid = vec(p.from).lerp(vec(p.to),.5)
    assert.equal(walk.sample(mid.x,mid.z).id,'bend')
  }
  let wet = 0
  for (const p of m.plan.parts.filter(p=>p.role==='board')) {
    let top = 0
    for (let i=3*p.triangleStart;i<3*(p.triangleStart+p.triangleCount);i+=3) {
      const a = vertex(i), b = vertex(i+1), c = vertex(i+2)
      const normal = b.clone().sub(a).cross(c.clone().sub(a)).normalize()
      if (normal.y <= 1e-5) continue
      top++
      assert.ok(Math.hypot(normal.x,normal.z) < .1401*normal.y)
      for (const {x,y,z} of [a,b,c]) {
        const water = waterAt(x,z)
        if (water===null) continue
        assert.ok(y>=water+.45-1e-6)
        wet++
      }
    }
    // Two upward triangles per section, eight in total, plus four end caps.
    assert.equal(top,(p.triangleCount-4)/4)
  }
  assert.ok(wet>0)
  m.dispose()
})

test('A sheer bank keeps the deep pile continuous below the opposite foot',()=>{
  const heightAt = (x,z)=>z<0?-13:-.25
  const m = buildStructure('boardwalk',line,{deckRise:.2},{heightAt,waterAt:0})
  const {plan} = m
  checkSupports(plan,heightAt)
  assert.equal(plan.footings.length,10)
  assert.ok(plan.parts.some(p=>p.role==='splice'))
  assert.ok(plan.frame.diagnose.maxSchlankheit<=18.01)
  for (const {position:{x,y,z},embed} of plan.footings) {
    const pile = plan.parts.filter(p=>p.role==='pile' && p.from.x===x && p.from.z===z)
    close(pile[0].from.y,y-embed)
    for (let i=1;i<pile.length;i++) close(pile[i-1].to.y,pile[i].from.y)
    close(pile.at(-1).to.y,plan.frame.knoten.find(p=>p.rolle==='auflager' && p.x===x && p.z===z).y)
  }
  m.dispose()
  assert.throws(()=>buildStructure('boardwalk',line,{},{heightAt:()=>-1e5,waterAt:0}), /30 m/)
})

test('Dry sites preserve the legacy profile unless maxGrade is requested',()=>{
  const heightAt = (x,z)=>x*.23+z*.03
  const a = buildStructure('boardwalk',line,{},heightAt)
  const b = buildStructure('boardwalk',line,{},{heightAt,waterAt:()=>null})
  const c = buildStructure('boardwalk',line,{maxGrade:.10},heightAt)
  assert.deepEqual(a.plan.surface,b.plan.surface)
  assert.deepEqual(a.group.children[0].geometry.attributes.position.array,b.group.children[0].geometry.attributes.position.array)
  checkWalk(c.plan,.10)
  close(c.plan.surface.at(-1),heightAt(8,.8)+.85)
  for (const m of [a,b,c]) m.dispose()
  for (const key of ['maxGrade','freeboard']) {
    assert.throws(()=>buildStructure('boardwalk',line,{[key]:-1},river),new RegExp(key))
  }
})

test('Timber stair panels cover the tread noses and landing in both travel directions',()=>{
  for (const rise of [1.25,-1.25]) {
    const m = buildStructure('stairs',line,{rise})
    const {plan} = m
    checkWalk(plan,0)
    checkSupports(plan,()=>0)
    for (const [i,s] of plan.connectors.entries()) {
      close(s.position.x,line[i].x)
      close(s.position.y,i?plan.surface.at(-1):plan.surface[0])
      close(s.direction.x,i?1:-1)
    }
    for (const {id,role,points} of plan.surfaces) {
      assert.equal(role,'tread')
      const part = plan.parts.find(p=>p.id===id)
      close(part.bounds.max.y,points[0].y)
    }
    for (const [i,{x}] of plan.centerline.entries()) {
      const p = plan.surfaces.find(({points:[a,b]})=>x>=a.x-1e-8 && x<=b.x+1e-8)
      close(p.points[0].y,plan.surface[i])
    }
    m.dispose()
  }
})
