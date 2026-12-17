import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Matrix4, Raycaster, Vector3 } from 'three'
import { buildStructure, createGateRig, describePlacement } from 'konstruktjs'

const points=[{x:-3.85,z:.34},{x:-1.6,z:-.2},{x:0,z:-.35},{x:3.85,z:0}]
const slope=(x,z)=>.085*x+.015*z
const near=(a,b,tol=1e-7)=>assert.ok(Math.abs(a-b)<tol,`${a} != ${b}`)

function geometry(model) {
  return model.group.children.map(mesh=>({name:mesh.name,positions:[...mesh.geometry.attributes.position.array]}))
}

const EPS=2e-5,MIN_AREA=1e-6,NORMAL_DOT=.99999
const area=poly=>{
  let sum=0
  for(let i=0,j=poly.length-1;i<poly.length;j=i++)sum+=poly[j][0]*poly[i][1]-poly[i][0]*poly[j][1]
  return sum/2
}
const project=(p,drop)=>drop===0?[p.y,p.z]:drop===1?[p.x,p.z]:[p.x,p.y]
function overlap(subject,clip) {
  let output=subject
  if(area(clip)<0)clip=clip.slice().reverse()
  for(let i=0;i<clip.length;i++) {
    const a=clip[i],b=clip[(i+1)%clip.length],input=output
    output=[]
    if(!input.length)break
    const side=p=>(b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0])
    let prev=input.at(-1),dPrev=side(prev)
    for(const cur of input) {
      const d=side(cur),insidePrev=dPrev>=-1e-10,inside=d>=-1e-10
      if(insidePrev!==inside) {
        const t=dPrev/(dPrev-d)
        output.push([prev[0]+(cur[0]-prev[0])*t,prev[1]+(cur[1]-prev[1])*t])
      }
      if(inside)output.push(cur)
      prev=cur;dPrev=d
    }
  }
  return output
}
function triangles(model,part) {
  const mesh=model.group.children.find(m=>m.name===part.material)
  const pos=mesh.geometry.attributes.position,index=mesh.geometry.index
  const result=[]
  for(let i=part.triangleStart*3;i<(part.triangleStart+part.triangleCount)*3;i+=3) {
    const v=[0,1,2].map(j=>new Vector3().fromBufferAttribute(pos,index?index.getX(i+j):i+j).applyMatrix4(mesh.matrixWorld))
    const n=v[1].clone().sub(v[0]).cross(v[2].clone().sub(v[0])).normalize()
    result.push({v,n,box:new Box3().setFromPoints(v).expandByScalar(EPS/2)})
  }
  return result
}
function exposed(a,b,meshes,ray) {
  if(a.n.dot(b.n)<NORMAL_DOT||!a.box.intersectsBox(b.box))return false
  const d=a.n.dot(a.v[0])
  if(b.v.some(p=>Math.abs(a.n.dot(p)-d)>EPS))return false
  const weights=a.n.toArray().map(Math.abs),drop=weights.indexOf(Math.max(...weights))
  const poly=overlap(a.v.map(p=>project(p,drop)),b.v.map(p=>project(p,drop)))
  if(poly.length<3||Math.abs(area(poly))<MIN_AREA*weights[drop])return false
  const c=poly.reduce(([u,v],[x,y])=>[u+x/poly.length,v+y/poly.length],[0,0])
  c.splice(drop,0,0)
  const p=new Vector3(...c)
  p.setComponent(drop,(d-a.n.dot(p))/a.n.getComponent(drop))
  ray.far=.02
  ray.set(p.addScaledVector(a.n,.0001),a.n)
  return !ray.intersectObjects(meshes,false).length
}
function assertNoExposedPair(model,roleA,roleB) {
  model.group.updateMatrixWorld(true)
  const partsA=model.plan.parts.filter(p=>p.role===roleA),partsB=model.plan.parts.filter(p=>p.role===roleB)
  const meshes=model.group.children,ray=new Raycaster()
  for(const a of partsA)for(const ta of triangles(model,a))for(const b of partsB)for(const tb of triangles(model,b))
    assert.equal(exposed(ta,tb,meshes,ray),false,`${a.id} × ${b.id}`)
}

test('level portal walls keep their previous geometry and roof settings',()=>{
  const options={gate:'double',door:'iron',openingWidth:1.55,openingHeight:2.4,height:2.95,seed:27}
  const baseline=buildStructure('gardenPortal',points,options,slope)
  const explicit=buildStructure('gardenPortal',points,{...options,wingProfile:'level'},slope)
  assert.deepEqual(explicit.stats,baseline.stats)
  assert.deepEqual(geometry(explicit),geometry(baseline))
  assert.equal(explicit.plan.portalWings,undefined)
  const roof=buildStructure('gardenPortal',points,{...options,gate:'single',roof:'clay',parapet:'none'},slope)
  const roofExplicit=buildStructure('gardenPortal',points,{...options,gate:'single',roof:'clay',parapet:'none',wingProfile:'level'},slope)
  assert.deepEqual(geometry(roofExplicit),geometry(roof))
  roof.dispose();roofExplicit.dispose();baseline.dispose();explicit.dispose()
})

test('stepped wings drop from the arch wall and preserve the working gate opening',()=>{
  const options={gate:'double',door:'iron',openingWidth:1.55,openingHeight:2.4,height:2.95,
    wingProfile:'stepped',wingDrop:.65,seed:17}
  const model=buildStructure('gardenPortal',points,options,slope)
  const {plan}=model,profile=plan.portalWings
  assert.equal(profile.profile,'stepped')
  assert.equal(profile.requestedDrop,.65)
  assert.equal(profile.nominalWallHeight,2.95)
  near(profile.wingWallHeight,2.3)
  near(profile.effectiveDrop,.65)
  assert.equal(profile.wings.length,2)
  assert.deepEqual(profile.wings.map(w=>w.side),['left','right'])
  assert.ok(profile.wings.every(w=>profile.central.topY-w.topY>.4))
  for(const section of [profile.central,...profile.wings]) {
    assert.equal(section.corners.length,4)
    assert.ok(section.corners.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)&&Number.isFinite(p.z)))
    assert.ok(section.corners.every(p=>p.y===section.topY))
  }
  assert.deepEqual(JSON.parse(JSON.stringify(profile)),profile)
  assert.ok(plan.parts.some(p=>p.role==='voussoir'))
  assert.ok(plan.parts.some(p=>p.role==='keystone'))
  assert.ok(plan.parts.some(p=>p.role==='impost'))
  assert.equal(plan.portal.width,1.55)
  assert.equal(plan.gates.length,1)
  assert.equal(plan.gates[0].leaves.length,2)
  assert.ok(plan.fasteners.every(s=>plan.parts.some(p=>p.id===s.support&&p.role==='jamb')))
  const rig=createGateRig(model)
  rig.setAngles(90,-90)
  assert.ok(rig.clearWidth>.9)
  const placed=describePlacement(plan,new Matrix4().makeTranslation(12,3,-4))
  assert.equal(placed.openings.length,1)
  assert.ok(placed.connectors.every(c=>Number.isFinite(c.position.x)))
  rig.dispose();model.dispose()
})

test('stepped profile limits and one-leaf or open gate variants remain valid',()=>{
  assert.throws(()=>buildStructure('gardenPortal',points,{wingProfile:'castle'}),/level or stepped/)
  assert.throws(()=>buildStructure('gardenPortal',points,{wingProfile:'stepped',wingDrop:.1}),/0.2 and 1.2/)
  assert.throws(()=>buildStructure('gardenPortal',points,{wingProfile:'stepped',wingDrop:1.3}),/0.2 and 1.2/)
  for(const gate of ['none','single']) {
    const model=buildStructure('gardenPortal',points,{gate,wingProfile:'stepped',wingDrop:.55,openingWidth:1.4},slope)
    assert.equal(model.plan.portalWings.wings.length,2)
    assert.equal(model.plan.gates.length,gate==='none'?0:1)
    model.dispose()
  }
})

test('gate imposts and stepped parapet bearings have no exposed coplanar faces on sloped ground',()=>{
  for(const detail of ['full','low'])for(const wingProfile of ['level','stepped']) {
    const model=buildStructure('gardenPortal',points,{gate:'double',door:'iron',openingWidth:1.55,openingHeight:2.4,
      height:2.95,wingProfile,wingDrop:.65,detail},slope)
    assertNoExposedPair(model,'pier-step','coping')
    assertNoExposedPair(model,'impost','hinge-lining')
    for(const liner of model.plan.parts.filter(p=>p.role==='hinge-lining'))
      assert.ok(liner.bounds.max.y<model.plan.portal.springY-.012,liner.id)
    model.dispose()
  }
})
