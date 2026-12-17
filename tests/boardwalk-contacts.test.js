import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { buildStructure } from 'konstruktjs'

const samePoint=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)<1e-6

test('boardwalk braces seat cleanly across widths, elevations, grade, rotation, and detail',()=>{
  const angle=.57,length=7,origin={x:4,z:-6}
  const points=[0,length].map(s=>({x:origin.x+Math.cos(angle)*s,z:origin.z+Math.sin(angle)*s}))
  const grade=(x,z)=>.11*x-.065*z
  const cases=[{width:.8,deckRise:.8},{width:1.75,deckRise:1.75},{width:3.2,deckRise:2.4}]
  for(const dimensions of cases)for(const detail of ['full','low']){
    const model=buildStructure('boardwalk',points,{...dimensions,detail,railing:'none'},grade)
    try{
      assert.equal(model.group.children.length,1)
      assert.ok(model.plan.frame.diagnose.ok)
      assert.ok(model.plan.surfaces.length>0)
      assert.ok(Math.abs(model.plan.width-dimensions.width)<1e-9)
      const top=grade(points[0].x,points[0].z)+dimensions.deckRise
      assert.ok(Math.abs(model.plan.surface[0]-top)<1e-5)

      const joints=new Map(model.plan.frame.knoten.map(node=>[node.id,node]))
      for(const brace of model.plan.frame.mitglieder.filter(member=>member.rolle==='laengsstrebe')){
        for(const [end,nodeId,otherId] of [['schnittVon','von','bis'],['schnittBis','bis','von']]){
          const cut=brace[end]
          if(!cut)continue
          const node=joints.get(brace[nodeId]),other=joints.get(brace[otherId])
          const run=new Vector3(other.x-node.x,other.y-node.y,other.z-node.z).normalize()
          const inset=new Vector3(cut.punkt.x-node.x,cut.punkt.y-node.y,cut.punkt.z-node.z)
          assert.ok(Math.abs(inset.length()-.0045)<1e-6,'the capped end remains inside its post')
          assert.ok(inset.normalize().distanceTo(run)<1e-6)
        }
      }
      const transverse=model.plan.frame.mitglieder.filter(member=>member.rolle==='querstrebe')
      const bearers=model.plan.parts.filter(part=>part.role==='bearer')
      if(dimensions.width>1){
        assert.ok(transverse.length>0&&bearers.length>0)
        for(const brace of transverse){
          assert.ok(brace.breite<.14,'the housed brace cheek is narrower than its bearer')
          assert.equal(brace.hoehe,brace.staerke)
          const a=joints.get(brace.von)
          const b=joints.get(brace.bis)
          const part=model.plan.parts.find(item=>item.role==='brace'
            && ((samePoint(item.from,a)&&samePoint(item.to,b))||(samePoint(item.from,b)&&samePoint(item.to,a))))
          assert.ok(part,'the planned transverse brace was compiled')
          assert.ok(Math.abs(part.breite-brace.breite)<1e-6)
          assert.ok(Math.abs(part.hoehe-brace.hoehe)<1e-6)
        }
      }
    }finally{
      model.dispose()
    }
  }
})
