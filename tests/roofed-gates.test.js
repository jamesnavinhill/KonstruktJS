import test from 'node:test'
import assert from 'node:assert/strict'
import { Matrix4, Raycaster, Vector3 } from 'three'
import { buildStructure, createAssemblyRig, createGateRig, describePlacement } from 'konstruktjs'

const near=(x,y,e=1e-6)=>assert.ok(Math.abs(x-y)<e,`${x} differs from ${y}`)
const grade=(x,z)=>.074*x-.128*z
const rotate=new Matrix4().makeRotationY(.5).setPosition(91502,8,-7021)

test('four independent supports meet one header and leave room for a swinging wooden leaf',()=>{
  const ends=[{x:-1,z:.1},{x:1,z:.4}]
  for(const gate of ['single','double','none'])for(const detail of ['full','low']){
    const m=buildStructure('arborGate',ends,{gate,detail,depth:1.12},grade)
    const assembly=createAssemblyRig(m)
    try{
      const {parts,arborGate:info,footings}=m.plan
      const {header:h}=info
      assert.equal(footings.length,4)
      assert.equal(parts.filter(p=>p.role==='arbor-rafter').length,info.rafters)
      for(const {position:p,id,embed} of footings){
        near(p.y,grade(p.x,p.z))
        const post=parts.find(p=>p.id===id)
        near(post.from.y,p.y-embed)
        assert.ok(post.to.y>=h.y && post.to.y<=h.y+.04)
      }
      const placed=describePlacement(m.plan,rotate)
      near(placed.arborGate.header.y,h.y+8)
      if(gate==='none')assert.equal(m.plan.gates.length,0)
      else{
        const rig=createGateRig(m)
        try{
          near(rig.describe().openings[0].clearWidth,0)
          for(const angle of [90,-90]){
            rig.setAngles(angle,angle)
            const p=rig.describe(rotate)
            assert.ok(p.openings[0].clearWidth>.7*info.clearWidth)
            near(p.arborGate.header.y,h.y+8)
          }
          assert.throws(()=>rig.setAngles(91))
        }finally{rig.dispose()}
      }
      assembly.setProgress(.63)
      assert.ok(assembly.placed>0&&assembly.placed<assembly.total)
    }finally{assembly.dispose();m.dispose()}
  }
})
test('roof tiles bear on the portal crown and stay with the wall during a swing',()=>{
  const path=[{x:-3,z:0},{x:3,z:0}]
  for(const gate of ['none','single','double'])for(const side of ['left','right']){
    const m=buildStructure('gardenPortal',path,{gate,side,roof:'clay'},grade)
    try{
      const {parts,canopy,portal,sections}=m.plan
      const rows=parts.filter(p=>p.role==='pan-tile')
      assert.equal(rows.length,canopy.rows*canopy.columns*2)
      const seat=parts.find(p=>p.role==='canopy-seat')
      const support=sections[portal.section]
      assert.ok(seat.bounds.min.y<support.topY&&seat.bounds.max.y>support.topY)
      assert.ok(m.stats.batches<=3)
      m.group.updateMatrixWorld(true)
      const ray=new Raycaster(new Vector3(0,8,0),new Vector3(0,-1,0))
      for(const sign of [-1,1])for(let i=0;i<17;i++){
        ray.ray.origin.x=canopy.span*((i+.41)/17-.5)
        ray.ray.origin.z=canopy.depth*.39*sign
        const hits=ray.intersectObject(m.group,true)
        assert.ok(hits[0].point.y>seat.bounds.max.y-.001)
      }
      if(gate!=='none'){
        const rig=createGateRig(m)
        try{
          rig.setAngles(83)
          const placed=rig.describe(rotate)
          near(placed.canopy.ridge.y,canopy.ridge.y+8)
          assert.ok(placed.openings[0].clearWidth>0)
        }finally{rig.dispose()}
      }
    }finally{m.dispose()}
  }
  assert.throws(()=>buildStructure('gardenPortal',path,{roof:'clay',parapet:'iron'}),/crown/)
  assert.throws(()=>buildStructure('arborGate',path),/front posts/)
})
