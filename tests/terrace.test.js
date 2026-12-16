import test from 'node:test'
import assert from 'node:assert/strict'
import { Matrix4, Vector3 } from 'three'
import { buildStructure, describePlacement } from 'konstruktjs'
import { terracePlan, walkRoute, views } from '../demo/elbe.js'
import { catalog, example } from '../demo/catalog.js'

const straight=[{x:-3.8,z:0},{x:3.8,z:0}]
const curve=Array.from({length:90},(_,i)=>({x:i/10,z:Math.cos(i/30)+Math.sin(i*31)*.009}))
const closed=Array.from({length:61},(_,i)=>({x:4*Math.cos(i*Math.PI/30),z:4*Math.sin(i*Math.PI/30)}))
const ground=(x,z)=>.136*x-.07*z+.018*Math.sin(z*1.1)

function audit(model) {
  const {group,plan,stats}=model
  const p=new Vector3(),q=new Vector3(),r=new Vector3(),cross=new Vector3(),base=new Vector3()
  let triangles=0
  for(const mesh of group.children) {
    const g=mesh.geometry, pos=g.attributes.position
    const read=(point,i)=>point.fromBufferAttribute(pos,g.index?.getX(i)??i)
    let count=0
    for(const part of plan.parts.filter(p=>p.material===mesh.name)) {
      assert.equal(part.triangleStart,count,part.id)
      assert.ok(part.triangleCount>0,part.id)
      let volume=0
      read(base,count*3)
      for(let j=count*3;j<(count+part.triangleCount)*3;j+=3) {
        read(p,j).sub(base);read(q,j+1).sub(base);read(r,j+2).sub(base)
        cross.crossVectors(q.sub(p),r.sub(p))
        assert.ok(cross.lengthSq()>1e-20,'Degenerate '+part.id)
        volume+=p.dot(cross)
      }
      assert.ok(volume>0,'Inverted or flat '+part.id)
      count+=part.triangleCount
    }
    assert.equal(count*3,g.index?.count??pos.count)
    triangles+=count
  }
  assert.equal(triangles,stats.triangles)
}

test('terrace stairs close the wall at the landing and expose a walkable route in both detail levels',()=>{
  const path=[{x:-1.6,z:0},{x:1.55,z:1.1}]
  for(const railing of ['none','pipe','iron','cross'])for(const wings of [0,1.35,3.5]){
    const options={railing,wings,rise:1.47,targetRiser:.16}
    const m=buildStructure('terraceStairs',path,options,ground),{plan}=m
    const light=buildStructure('terraceStairs',path,{...options,detail:'low'},ground)
    const {steps,riser}=plan.stair
    assert.deepEqual(plan.surfaces,light.plan.surfaces)
    assert.equal(plan.surfaces.length,steps)
    assert.deepEqual(plan.connectors,light.plan.connectors)
    for(const [i,t] of plan.surfaces.entries()) {
      const expected=plan.connectors[0].position.y+(i+1)*riser
      assert.ok(t.points.every(p=>Math.abs(p.y-expected)<1e-8&&p.y>ground(p.x,p.z)))
    }
    assert.equal(plan.connectors[1].position.y,plan.deckY)
    assert.equal(plan.rails.length,railing==='none'?0:2)
    assert.equal(plan.parts.some(p=>p.role==='wing'),wings>0)
    assert.ok(m.stats.batches<=3)
    audit(m);audit(light)
    m.dispose();light.dispose()
  }
  assert.throws(()=>buildStructure('terraceStairs',curve),/two|straight/)
})

test('terrace rails keep their post seats, two lattice planes and closed seam on an incline',()=>{
  for(const style of ['pipe','iron','lattice','cross'])for(const path of [straight,curve,closed]) {
    const model=buildStructure('terraceRail',path,{style,seed:27},ground)
    const {plan,stats}=model
    assert.equal(plan.closed,path===closed)
    assert.equal(plan.footings.length,plan.rail.bays.length+Number(!plan.closed))
    for(const {position:p,embed} of plan.footings) {
      assert.ok(Math.abs(ground(p.x,p.z)-p.y)<1e-7)
      assert.ok(embed>0)
    }
    assert.ok(stats.batches<=2)
    if(style==='lattice')assert.deepEqual(new Set(plan.parts.filter(p=>p.role==='lath').map(p=>p.layer)),new Set([-1,1]))
    audit(model)
    const low=buildStructure('terraceRail',path,{style,detail:'low',seed:27},ground)
    assert.deepEqual(low.plan.rail,plan.rail)
    assert.ok(low.stats.triangles<stats.triangles)
    const at=describePlacement(plan,new Matrix4().makeTranslation(3,1,-1))
    assert.equal(at.footings[0].position.y,plan.footings[0].position.y+1)
    model.dispose();low.dispose()
  }
  assert.throws(()=>buildStructure('terraceRail',[{x:0,z:0},{x:5,z:0},{x:.24,z:.05}]),/fold|turn|overlap/)
  assert.throws(()=>buildStructure('terraceRail',straight,{style:'missing'}),/rail/i)
})

test('wood grain follows the true slope of each lath and brace',()=>{
  for(const style of ['lattice','cross']) {
    const m=buildStructure('terraceRail',curve,{style},ground)
    const uv=m.group.getObjectByName('wood').geometry.attributes.uv
    const boards=m.plan.parts.filter(p=>p.role===(style==='lattice'?'lath':'cross-brace'))
    assert.ok(boards.length>0)
    for(const board of boards) {
      const i=board.triangleStart*3
      const length=new Vector3().copy(board.from).distanceTo(board.to)
      assert.ok(Math.abs((uv.getX(i+2)-uv.getX(i+1))-length)<1e-6)
      assert.equal(uv.getY(i+2),uv.getY(i+1))
      assert.ok(uv.getY(i)>uv.getY(i+1))
    }
    m.dispose()
  }
})

test('the terrace walk clears the open gate and lands between columns',()=>{
  const site=terracePlan()
  try {
    const {stair,gate,temple,upper}=site
    const top=stair.plan.connectors.find(c=>c.id==='top')
    const entry=temple.plan.connectors.find(c=>c.id==='entrance')
    const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' != '+b)
    near(top.position.y,upper+.015)
    near(temple.plan.stepHeights[0],upper+.165)
    near(top.position.x,entry.position.x)
    near(top.direction.z,-entry.direction.z)
    near(gate.plan.portal.position.x,entry.position.x)
    assert.ok(gate.plan.gates[0].clearWidth>1.5&&entry.width>1)
    for(const col of temple.plan.columns)assert.ok(Math.abs(col.position.x)-col.radius>.4)
    const {duration,pose}=walkRoute(site)
    let prev=pose(0)
    near(prev.gate,0)
    for(let i=1;i<=duration*30;i++) {
      const next=pose(i/30),[x,y,z]=next.eye
      assert.ok([...next.eye,...next.look].every(Number.isFinite))
      near(x,entry.position.x)
      assert.ok(z<=prev.eye[2]&&prev.eye[2]-z<.065)
      assert.ok(y>=prev.eye[1]-1e-8&&y-prev.eye[1]<.05)
      if(z<=gate.plan.portal.position.z+1.1)near(next.gate,1)
      prev=next
    }
    near(prev.eye[1],temple.plan.deckY+1.57)
    near(prev.eye[2],temple.plan.rotunda.center.z)
    assert.ok(prev.look[2]>prev.eye[2])
    for(const kind of new Set(Object.values(views).map(view=>view[4]))) {
      const {points,options}=site.recipes[kind]
      const fields=catalog.find(c=>c.kind===kind).fields
      for(const [key,value] of Object.entries(options)) {
        const f=fields.find(field=>field.key===key)
        assert.ok(f,kind+' / '+key)
        if(f.min!==undefined) {
          assert.ok(value>=f.min&&value<=f.max,kind+' / '+key)
          const ticks=(value-f.min)/f.step
          near(ticks,Math.round(ticks))
        }
      }
      const level=['arcade','rotunda'].includes(kind)?upper:0
      const loaded=buildStructure(kind,points,{...example(kind).options,...options},()=>level)
      const reference=site.structures.find(s=>s.plan.kind===kind)
      assert.deepEqual(loaded.stats,reference.stats)
      for(const mesh of loaded.group.children) {
        const original=reference.group.getObjectByName(mesh.name).geometry
        assert.ok(mesh.geometry.attributes.position.array.every((v,i)=>v===original.attributes.position.array[i]),kind)
      }
      loaded.dispose()
    }
  } finally {for(const item of site.structures)item.dispose()}
})
