import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Vector3 } from 'three'
import { buildWireRun, planWireRun, createAssemblyRig } from 'konstruktjs'

const anchors=[
  {id:'roof',mount:'roof',position:{x:-5,y:3.24,z:-2},normal:{x:.26,y:1,z:.48}},
  {id:'corner',mount:'pole',position:{x:0,y:0,z:.9},height:4.7},
  {id:'wall',mount:'wall',position:{x:5.2,y:5.12,z:-.65},normal:{x:-1,y:0,z:0}}
]
const wireOpts={strands:3,spacing:.26,sag:[.36,.42]}
const vec=p=>new Vector3().copy(p)
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-6,x+' ≠ '+y)

test('pitched roof, pole and wall share fixed insulators, bounds and clearance across detail',()=>{
  const plan=planWireRun(anchors,wireOpts)
  const {guides,spans,attachments,supports}=plan
  assert.equal(attachments.length,9)
  assert.equal(guides.length,6)
  for(const [i,g] of spans[0].guides.entries()){
    const n=spans[1].guides[i]
    assert.equal(g.endId,n.startId)
    assert.equal(g.points.at(-1),n.points[0])
    assert.equal(g.points.at(-1),supports[1].attachments[i].position)
    near(g.points[12].y,(g.points[0].y+g.points.at(-1).y)/2-.36)
    const t=.5-(g.points.at(-1).y-g.points[0].y)/(8*.36)
    near(g.lowest.y,g.points[0].y+(g.points.at(-1).y-g.points[0].y)*t-4*.36*t*(1-t))
    assert.ok(g.points.some(p=>vec(p).distanceTo(g.lowest)<1e-10))
    for(const p of g.points){
      assert.ok(p.y>=g.lowest.y-1e-10)
      assert.ok(p.y-g.radius>=g.bounds.min.y)
    }
  }
  const full=buildWireRun(anchors,wireOpts)
  const low=buildWireRun(anchors,{...wireOpts,detail:'low'})
  for(const m of [full,low]){
    assert.deepEqual(m.plan.guides,guides)
    assert.deepEqual(m.plan.supports,supports)
    assert.deepEqual(m.plan.spans,spans)
    assert.ok(m.bounds.containsBox(new Box3().setFromObject(m.group)))
    assert.equal(m.group.getObjectByName('insulator').count,attachments.length)
    assert.equal(m.stats.batches,4)
  }
  assert.ok(low.stats.triangles<.6*full.stats.triangles)
  full.dispose();low.dispose()
})

test('wall translation changes the incident cable range in place, rejected edits are atomic',()=>{
  const model=buildWireRun(anchors,wireOpts)
  const {plan,group}=model
  const mesh=group.getObjectByName('wire')
  const pos=mesh.geometry.attributes.position
  const first=plan.spans[0], second=plan.spans[1], rest=pos.array.slice()
  assert.deepEqual(model.moveAnchor('wall',{x:7,y:4.63,z:-2}),['corner~wall'])
  assert.equal(first,plan.spans[0])
  assert.notEqual(second,plan.spans[1])
  assert.equal(pos,mesh.geometry.attributes.position)
  assert.deepEqual(pos.array.slice(0,rest.length/2),rest.slice(0,rest.length/2))
  assert.notDeepEqual(pos.array.slice(rest.length/2),rest.slice(rest.length/2))
  assert.deepEqual(pos.updateRanges,[{start:rest.length/2,count:rest.length/2}])
  assert.deepEqual(model.moveAnchor('wall',{x:7,y:4.63,z:-2}),[])
  const before=JSON.stringify(plan)
  assert.throws(()=>model.moveAnchor('wall',{x:.29,y:5,z:.9}),/spans/)
  assert.equal(JSON.stringify(plan),before)
  assert.deepEqual(model.moveAnchor('corner',{x:1,y:.3,z:.5}),['roof~corner','corner~wall'])
  assert.ok(model.bounds.containsBox(new Box3().setFromObject(group)))
  model.dispose()
  assert.throws(()=>model.moveAnchor('wall',anchors[2].position),/disposed/)
})

test('two bare sockets use the exact supplied seats and independent normals with Z up',()=>{
  const seats=[
    {id:'a',mount:'socket',position:{x:-2,y:0,z:3},normal:{x:1,y:.2,z:0}},
    {id:'b',mount:'socket',position:{x:2,y:.6,z:3.34},normal:{x:-1,y:0,z:0}}
  ]
  const m=buildWireRun(seats,{up:{x:0,y:0,z:2},sag:.27})
  const [g]=m.plan.guides
  assert.deepEqual(g.points[0],seats[0].position)
  assert.deepEqual(g.points.at(-1),seats[1].position)
  near(g.points[12].z,3.17-.27)
  assert.deepEqual(m.plan.parts.map(p=>p.role),['insulator','insulator','wire'])
  for(const [i,a] of m.plan.attachments.entries()){
    near(vec(a.position).sub(a.mountPoint).normalize().dot(vec(seats[i].normal).normalize()),1)
  }
  const rig=createAssemblyRig(m)
  const copy=rig.group.getObjectByName('insulator')
  rig.setProgress(.04)
  assert.ok(copy.instanceMatrix.array[14]>m.group.getObjectByName('insulator').instanceMatrix.array[14])
  for(const t of [1,.23,0,.7,1]){
    rig.setProgress(t)
    if(t===0)assert.equal(copy.count,0)
    if(t===1)for(const obj of rig.group.children){
      const source=m.group.getObjectByName(obj.name)
      if(obj.isInstancedMesh)assert.deepEqual(obj.instanceMatrix.array,source.instanceMatrix.array)
      else assert.deepEqual(obj.geometry.attributes.position.array,source.geometry.attributes.position.array)
    }
  }
  rig.dispose();m.dispose()
})

test('wire routes reject invalid frames, duplicate IDs and ambiguous sag',()=>{
  assert.throws(()=>planWireRun([anchors[0],anchors[0]]),/bearings|IDs/)
  assert.throws(()=>planWireRun(anchors,{sag:[.2]}),/one sag/)
  assert.throws(()=>planWireRun(anchors,{sag:4}),/Reduce sag/)
  assert.throws(()=>planWireRun(anchors,{up:{x:0,y:0,z:0}}),/nonzero/)
  assert.throws(()=>planWireRun(anchors,{strands:2.5}),/whole/)
  assert.throws(()=>planWireRun([{...anchors[0],normal:undefined},anchors[1]]),/3D/)
})
