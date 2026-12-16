import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { buildStructure, axisLimits } from 'konstruktjs'
import { axes } from '../src/workshop/index.js'
import { example, terrain } from '../demo/catalog.js'

const field=(x,z)=>.054*x+.033*z+.019*Math.cos(z*5.2+x*1.14)
const axis=(l,r=.71)=>[-1,1].map(s=>({x:2.6+s*l*.5*Math.cos(r),z:4.7+s*l*.5*Math.sin(r)}))

function audit(model) {
  const {plan,group}=model
  const p=new Vector3(),u=new Vector3(),v=new Vector3(),n=new Vector3(),q=new Vector3()
  for(const mesh of group.children) {
    const {index,attributes:{position,normal,uv}}=mesh.geometry
    assert.ok(uv.array.every(Number.isFinite))
    for(const member of plan.parts.filter(p=>p.material===mesh.material.name)){
      const message=plan.kind+' '+member.id
      const end=(member.triangleStart+member.triangleCount)*3
      let volume=0
      for(let j=member.triangleStart*3;j<end;j+=3){
        const a=index.getX(j),b=index.getX(j+1),c=index.getX(j+2)
        p.fromBufferAttribute(position,a)
        u.fromBufferAttribute(position,b).sub(p)
        v.fromBufferAttribute(position,c).sub(p)
        const area=u.cross(v)
        assert.ok(area.lengthSq()>1e-20,message+' degenerate')
        volume+=area.dot(p)
        n.fromBufferAttribute(normal,a).add(q.fromBufferAttribute(normal,b)).add(q.fromBufferAttribute(normal,c))
        assert.ok(area.dot(n)>0,message+' winding')
      }
      if(member.role!=='pool-surround'&&member.role!=='liner')assert.ok(volume>-.000001,message+' negative volume '+volume)
    }
  }
  for(const {position:p,embed} of plan.footings){
    assert.ok(Math.abs(p.y-field(p.x,p.z))<1e-6&&embed>=0)
  }
}
test('Workshop supports the full footprint range and both detail levels on a rotated slope',()=>{
  for(const k of [...axes,'bedEdge']){
    const recipe=example(k)
    const range=axisLimits(k)??[1,8]
    for(const [length,detail] of [[range[0],'low'],[range[1],'full'],[recipe.points[1].x-recipe.points[0].x,'full']]){
      const model=buildStructure(k,axis(length),{...recipe.options,detail},field)
      try {audit(model)} finally {model.dispose()}
    }
  }
})
test('Rigid footprints reject folded paths. Flexible edging keeps a real closed loop.',()=>{
  assert.throws(()=>buildStructure('playTower',[...axis(1.7),{x:1,z:0}]),/two distinct/)
  assert.throws(()=>buildStructure('pavilion',axis(.9)),/axis/)
  assert.throws(()=>buildStructure('playTower',axis(1.8),{openings:['above']}),/openings/)
  assert.throws(()=>buildStructure('bench',axis(1.8),{detail:'maximum'}),/detail/)
  assert.throws(()=>buildStructure('lounge',axis(1.8),{fabric:'plaid'}),/fabric/)
  assert.throws(()=>buildStructure('ladder',axis(1.5),{endY:2e6}),/endY/)
  assert.throws(()=>buildStructure('bench',axis(1.8),{back:'no'}),/boolean/)
  const circle=Array.from({length:61},(_,i)=>({x:Math.cos(i*Math.PI/30)*3,z:Math.sin(i*Math.PI/30)*3}))
  const m=buildStructure('bedEdge',circle,{},field)
  assert.ok(m.plan.closed)
  audit(m)
  m.dispose()
})
test('Planting, climbing and rainwater attachments use absolute heights',()=>{
  const planter=buildStructure('planter',axis(1.5),{},field)
  assert.equal(planter.plan.planting.points.length,4)
  const soil=planter.plan.parts.find(p=>p.role==='soil')
  for(const p of planter.plan.planting.points)assert.ok(Math.abs(soil.bounds.max.y-p.y)<1e-7)
  const barrel=buildStructure('rainBarrel',axis(.74),{},field)
  assert.equal(barrel.plan.connectors[0].position.y,barrel.plan.parts.find(p=>p.role==='downpipe').from.y)
  assert.ok(barrel.plan.surfaces.some(s=>s.role==='clearance'))
  const arch=buildStructure('roseArch',axis(1.5),{},field)
  assert.equal(arch.plan.guides.length,3)
  for(const m of [planter,barrel,arch])m.dispose()
})

test('Play tower joists seat into the end frame and sandbox returns fit between the sleepers',()=>{
  const towerRecipe=example('playTower'),tower=buildStructure('playTower',towerRecipe.points,towerRecipe.options,terrain(towerRecipe.slope,'playTower'))
  const sandboxRecipe=example('sandbox'),sandbox=buildStructure('sandbox',sandboxRecipe.points,sandboxRecipe.options,terrain(sandboxRecipe.slope,'sandbox'))
  try {
    const towerLength=tower.plan.axisLength-.16
    const joist=tower.plan.parts.find(p=>p.role==='joist')
    const header=tower.plan.parts.find(p=>p.role==='long-header')
    const post=tower.plan.parts.find(p=>p.role==='tower-post')
    assert.ok(header.depth<post.depth)
    assert.ok(Math.abs(joist.bounds.min.x+towerLength/2)<1e-6)
    assert.ok(Math.abs(joist.bounds.max.x-towerLength/2)<1e-6)

    const returnBounds=sandbox.plan.parts.find(p=>p.role==='return').bounds
    const sleepers=sandbox.plan.parts.filter(p=>p.role==='sleeper')
    const sleeperMinZ=Math.min(...sleepers.map(p=>p.bounds.min.z))
    const sleeperMaxZ=Math.max(...sleepers.map(p=>p.bounds.max.z))
    const width=sandboxRecipe.options.width
    assert.ok(Math.abs(Math.max(Math.abs(returnBounds.min.x),Math.abs(returnBounds.max.x))-(sandbox.plan.axisLength/2-.02))<1e-6)
    assert.ok(Math.abs(returnBounds.min.z+(width/2-.11))<1e-6)
    assert.ok(Math.abs(returnBounds.max.z-(width/2-.11))<1e-6)
    assert.ok(Math.abs(sleeperMinZ+width/2)<1e-6)
    assert.ok(Math.abs(sleeperMaxZ-width/2)<1e-6)
  } finally {tower.dispose();sandbox.dispose()}
})

test('Workshop joints keep exposed member faces clear and preserve their member counts',()=>{
  const make=kind=>{
    const r=example(kind)
    return buildStructure(kind,r.points,r.options,terrain(r.slope,kind))
  }
  const models=Object.fromEntries(['table','clothesline','lounge','raisedBed','planter','rainBarrel','slide','parasol'].map(k=>[k,make(k)]))
  models.poolCoping=buildStructure('poolCoping',[{x:-3,z:0},{x:3,z:0}],
    {width:3.1,depth:.36,radius:.52,height:.15,slabLength:.62},terrain(0,'poolCoping'))
  try {
    const counts={table:17,clothesline:22,lounge:39,raisedBed:41,planter:26,rainBarrel:73,slide:10,parasol:55,poolCoping:36}
    for(const [kind,count] of Object.entries(counts))assert.equal(models[kind].plan.parts.length,count,kind+' member count')

    const legs=models.table.plan.parts.filter(p=>p.role==='splayed-leg')
    for(let i=0;i<legs.length;i+=2)assert.ok(legs[i].bounds.max.x<legs[i+1].bounds.min.x,'table leg planes stay separate')

    const standards=models.clothesline.plan.parts.filter(p=>p.role==='standard')
    const shoes=models.clothesline.plan.parts.filter(p=>p.role==='concrete-shoe')
    for(let i=0;i<standards.length;i++)assert.ok(Math.abs(standards[i].from.y-shoes[i].from.y-.12)<1e-6)
    const braces=models.clothesline.plan.parts.filter(p=>p.role==='brace')
    assert.ok(Math.abs(Math.abs(braces[0].from.x-braces[1].from.x)-.03)<1e-6)

    const length=models.lounge.plan.axisLength,rail=models.lounge.plan.parts.find(p=>p.role==='seat-rail')
    assert.ok(Math.abs(Math.max(Math.abs(rail.bounds.min.x),Math.abs(rail.bounds.max.x))-(length/2-.074))<1e-6)
    const loungeLegs=models.lounge.plan.parts.filter(p=>p.role==='leg')
    const crosspieces=models.lounge.plan.parts.filter(p=>p.role==='crosspiece')
    for(const leg of loungeLegs){
      const joint=crosspieces.find(p=>p.bounds.min.x<=leg.bounds.max.x&&p.bounds.max.x>=leg.bounds.min.x&&
        Math.abs(p.bounds.min.y-leg.bounds.max.y)<1e-6)
      assert.ok(joint,'lounge leg bears against the crosspiece underside')
    }

    for(const kind of ['raisedBed','planter']){
      const m=models[kind],side=kind==='planter'?.041:.052,L=m.plan.axisLength,w=example(kind).options.width
      for(const p of m.plan.parts.filter(p=>p.role==='plank'))
        assert.ok(Math.abs(Math.max(Math.abs(p.bounds.min.x),Math.abs(p.bounds.max.x))-L/2)<1e-6,kind+' full-length side plank')
      for(const p of m.plan.parts.filter(p=>p.role==='end-plank'))
        assert.ok(Math.abs(Math.max(Math.abs(p.bounds.min.z),Math.abs(p.bounds.max.z))-(w/2-side))<1e-6,kind+' end planks fit between sides')
    }

    const barrel=models.rainBarrel.plan.parts,ferrule=barrel.find(p=>p.role==='ferrule'),pipe=barrel.find(p=>p.role==='downpipe')
    assert.ok(Math.abs(pipe.from.y-ferrule.to.y-.01)<1e-6)

    const slide=models.slide,bedPoints=slide.plan.surfaces.filter(s=>s.role==='slide').flatMap(s=>s.points)
    for(const leg of slide.plan.parts.filter(p=>p.role==='slide-leg')){
      const nearest=bedPoints.reduce((best,p)=>Math.hypot(p.x-leg.to.x,p.z-leg.to.z)<Math.hypot(best.x-leg.to.x,best.z-leg.to.z)?p:best,bedPoints[0])
      assert.ok(nearest.y-leg.to.y>.01&&nearest.y-leg.to.y<.025,'slide leg seats into its support runner')
    }

    for(const strut of models.parasol.plan.parts.filter(p=>p.role==='strut'))
      assert.ok(Math.abs(Math.hypot(strut.from.x,strut.from.z)-.047)<1e-6,'parasol braces start around the pole')

    const coping=models.poolCoping.plan.parts,liner=coping.find(p=>p.role==='liner'),slab=coping.find(p=>p.role==='radius-slab')
    assert.ok(Math.abs(liner.bounds.max.y-slab.bounds.min.y-.003)<1e-6,'liner overlaps beneath the coping')
    const waterlineX=Math.max(...models.poolCoping.plan.waterline.map(p=>p.x))
    assert.ok(Math.abs(waterlineX-liner.bounds.max.x)<1e-6,'waterline follows the new liner edge')
  } finally {for(const model of Object.values(models))model.dispose()}
})
