import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { buildStructure, axisLimits } from 'konstruktjs'
import { axes } from '../src/workshop/index.js'
import { example } from '../demo/catalog.js'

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
