import test from 'node:test'
import assert from 'node:assert/strict'
import { Matrix4, Vector3 } from 'three'
import { buildStructure, createGateRig, describePlacement } from 'konstruktjs'

const points=[{x:-3.85,z:.34},{x:-1.6,z:-.2},{x:0,z:-.35},{x:3.85,z:0}]
const slope=(x,z)=>.085*x+.015*z
const near=(a,b,e=1e-6)=>assert.ok(Math.abs(a-b)<e,a+' != '+b)

test('a dressed arch, its clear opening and the leaves reference one surveyed sill',()=>{
  for(const side of ['left','right'])for(const gate of ['none','single','double']) {
    const m=buildStructure('gardenPortal',points,{gate,side,openingWidth:1.55,openingHeight:2.4},slope)
    const {plan}=m,{portal}=plan
    assert.equal(new Set(plan.parts.map(p=>p.id)).size,plan.parts.length)
    near(new Vector3().copy(portal.from).distanceTo(portal.to),portal.width)
    assert.equal(portal.width,1.55)
    assert.ok(plan.crowns.length>0&&plan.balustrade.bays.length>0)
    assert.ok(m.stats.batches<=3)
    const matrix=new Matrix4().makeRotationZ(.13).setPosition(82,5,200)
    const report=describePlacement(plan,matrix)
    assert.equal(report.openings.length,1)
    near(new Vector3().copy(portal.position).applyMatrix4(matrix).distanceTo(report.openings[0].position),0)
    near(new Vector3().copy(plan.crowns[0].to).applyMatrix4(matrix).distanceTo(report.crowns[0].to),0)
    if(gate==='none'){
      assert.ok(!plan.parts.some(p=>p.role==='fan-ray'))
    }else{
      const g=plan.gates[0]
      near(g.width,portal.width)
      assert.ok(g.clearance>.04)
      assert.ok(plan.fasteners.every(s=>plan.parts.some(p=>p.id===s.support&&p.role==='jamb')))
      assert.ok(plan.parts.some(p=>p.role==='fan-ray'))
      const liners=plan.parts.filter(p=>p.role==='hinge-lining')
      assert.equal(liners.length,g.leaves.length)
      for(const [i,liner] of liners.entries()) {
        near(liner.to.y,portal.springY-.04)
        assert.ok(liner.from.y<slope(liner.from.x,liner.from.z))
        assert.ok(liner.bounds.max.y<portal.springY-.012)
        assert.ok(!g.leaves[i].partIds.includes(liner.id))
      }
      for(const part of plan.parts)if(g.leaves.some(l=>l.id===part.parent)){
        assert.ok(part.bounds.max.y<portal.springY-.012,part.id)
      }
      const rig=createGateRig(m);near(rig.clearWidth,0)
      rig.setAngles(90)
      assert.ok(rig.clearWidth>.9)
      assert.throws(()=>rig.setAngles(91),RangeError)
      const open=buildStructure('gardenPortal',points,{side,gate,openingWidth:1.55,openingHeight:2.4,gateAngle:90},slope)
      for(const [i,l] of rig.leaves.entries())near(new Vector3().copy(l.tip).distanceTo(open.plan.gates[0].leaves[i].tip),0)
      open.dispose();rig.dispose()
    }
    m.dispose()
  }
})
test('overlapping gate and parapet material ranges form one indexed batch each',()=>{
  for(const parapet of ['pipe','turned','panel','cross','iron','none','lattice']) {
    const m=buildStructure('gardenPortal',points,{parapet,door:'oak',detail:'low',gateAngle:0},slope)
    assert.ok(m.stats.batches<=3)
    const r=createGateRig(m)
    const ids=r.leaves.map(l=>l.group.children[0].geometry.uuid)
    for(let i=0;i<60;i++)r.setAngles(90*Math.cos(i),90*Math.sin(i))
    assert.deepEqual(r.leaves.map(l=>l.group.children[0].geometry.uuid),ids)
    r.dispose();m.dispose()
  }
})
