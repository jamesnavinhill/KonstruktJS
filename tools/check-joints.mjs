import { Box3, Matrix4, Raycaster, Vector3 } from 'three'
import { indexBounds } from '../src/terrain/mesh.js'
import { approachTo, buildStructure, drainAlongRoad, roadOnBridge } from '../src/index.js'
import { catalog, example, modelOptions, terrain } from '../demo/catalog.js'
import { presets } from '../demo/presets.js'
import { buildStudy, studies } from '../demo/fit-cases.js'
import { crossing } from '../demo/gorge-site.js'

// Geometric screen for z-fighting between different members. Opposite
// bearing faces are intentional. Clip nearly coplanar, co-oriented triangles
// in their strongest projection and test visibility from the overlapped patch.
const EPS = 2e-5
const MIN_AREA = 1e-6
const NORMAL_DOT = .99999
const area2 = poly => {
  let sum = 0
  for (let i=0,j=poly.length-1;i<poly.length;j=i++) sum += poly[j][0]*poly[i][1]-poly[i][0]*poly[j][1]
  return sum/2
}
const project = (v, drop) => drop===0?[v.y,v.z]:drop===1?[v.x,v.z]:[v.x,v.y]
function overlap2(subject, clip) {
  let output=subject
  if(area2(clip)<0)clip=clip.slice().reverse()
  for(let i=0;i<clip.length;i++){
    const a=clip[i], b=clip[(i+1)%clip.length], input=output; output=[]
    if(!input.length)break
    const side=p=>(b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0])
    let prev=input.at(-1), ds=side(prev)
    for(const cur of input){
      const de=side(cur), pin=ds>=-1e-10, cin=de>=-1e-10
      if(pin!==cin){const t=ds/(ds-de);output.push([prev[0]+(cur[0]-prev[0])*t,prev[1]+(cur[1]-prev[1])*t])}
      if(cin)output.push(cur)
      prev=cur;ds=de
    }
  }
  return output
}
const ray = new Raycaster()
function exposed(a,b,meshes,context) {
  const normal=a.n
  if(normal.dot(b.n)<NORMAL_DOT || !a.box.intersectsBox(b.box))return false
  const d=normal.dot(a.v[0])
  if(b.v.some(v=>Math.abs(normal.dot(v)-d)>EPS))return false
  const weights=normal.toArray().map(Math.abs), drop=weights.indexOf(Math.max(...weights))
  const poly=overlap2(a.v.map(p=>project(p,drop)),b.v.map(p=>project(p,drop)))
  if(poly.length<3||Math.abs(area2(poly))<MIN_AREA*weights[drop])return false
  const center=poly.reduce(([u,v],[x,y])=>[u+x/poly.length,v+y/poly.length],[0,0])
  center.splice(drop,0,0)
  const p=new Vector3(...center)
  p.setComponent(drop,(d-normal.dot(p))/normal.getComponent(drop))
  // A second bank metres away cannot hide a local overlap from a
  // camera inside the channel. Test the immediate recess in that case.
  ray.far=context ? .02 : Infinity
  ray.set(p.addScaledVector(normal,.0001),normal)
  return !ray.intersectObjects(meshes,false).length
}

function members(models,context) {
  const rows=[],meshes=[]
  function add(row,mesh,start,count,instance) {
    const {attributes:{position},index}=mesh.geometry
    const world=mesh.matrixWorld.clone()
    if(mesh.isInstancedMesh){
      const local=new Matrix4()
      mesh.getMatrixAt(instance,local);world.multiply(local)
      start=0;count=index.count/3
    }
    if(!Number.isInteger(start)||!Number.isInteger(count))throw new Error('Invalid range on '+row.id)
    const point=k=>new Vector3().fromBufferAttribute(position,index?index.getX(k):k).applyMatrix4(world)
    for(let j=start*3;j<(start+count)*3;j+=3){
      const v=[point(j),point(j+1),point(j+2)]
      const n=v[1].clone().sub(v[0]).cross(v[2].clone().sub(v[0])).normalize()
      const box=new Box3().setFromPoints(v).expandByScalar(EPS/2)
      row.box.union(box)
      row.triangles.push({v,n,box})
    }
  }
  // Include host solids in field studies. The part list alone misses
  // overlaps with cut banks, existing roads and masonry supports.
  if(context){
    context.updateWorldMatrix(true,true)
    for(const [i,o] of context.children.entries()){
      if(!o.isMesh||o.isInstancedMesh||o.geometry.type!=='BoxGeometry')continue
      const row={id:'host/'+i,role:'host',triangles:[],box:new Box3(),host:true}
      add(row,o,0,o.geometry.index.count/3)
      rows.push(row)
      meshes.push(o)
    }
  }
  const hostCount=meshes.length
  for(const [i,m] of models.entries()){
    if(m.plan.kind==='hedge')continue
    m.group.updateMatrixWorld(true)
    meshes.push(...m.group.children)
    const byName=new Map(m.group.children.map(o=>[o.name,o]))
    for(const p of m.plan.parts){
      const o=byName.get(p.material)??(byName.size===1?m.group.children[0]:null)
      if(!o)throw new Error('Missing material for '+p.id)
      const row={id:i+'/'+p.id,role:p.role,triangles:[],box:new Box3()}
      add(row,o,p.triangleStart,p.triangleCount,p.instanceIndex)
      if(p.cutCount)add(row,byName.get('endgrain'),p.cutStart,p.cutCount,p.instanceIndex)
      rows.push(row)
    }
  }
  return {rows:rows.sort((a,b)=>a.box.min.x-b.box.min.x),meshes,standalone:meshes.slice(hostCount)}
}

// A bonded sidewalk can put thousands of pavers into a single draw.
// Cull only XZ-disjoint, tolerance-expanded boxes. The plane, clipping,
// area and visibility tests below are identical for small and large parts.
function intersectsMember(x,b,meshes,context){
  if(b.triangles.length<128)return b.triangles.some(y=>exposed(x,y,meshes,context))
  if(!b.query){
    const bounds=new Float64Array(4*b.triangles.length)
    for(const [i,{box:{min,max}}] of b.triangles.entries()){
      bounds[4*i]=min.x
      bounds[4*i+1]=min.z
      bounds[4*i+2]=max.x
      bounds[4*i+3]=max.z
    }
    b.query=indexBounds(bounds)
  }
  const {min,max}=x.box
  let hit=false
  b.query(min.x,min.z,max.x,max.z,i=>{if(!hit)hit=exposed(x,b.triangles[i],meshes,context)})
  return hit
}

const failures=new Map()
let tested=0
function check(name,models,context){
  tested++
  const {rows,meshes,standalone}=members(models,context)
  for(const [i,a] of rows.entries())for(let j=i+1;j<rows.length;j++){
    const b=rows[j]
    if(b.box.min.x>a.box.max.x)break
    if(!a.box.intersectsBox(b.box))continue
    const key=name+' / '+[a.role,b.role].sort().join(' × ')
    if(failures.has(key))continue
    const host=a.host||b.host
    for(const x of a.triangles){
      if(!x.box.intersectsBox(b.box))continue
      if(intersectsMember(x,b,host?meshes:standalone,host)){
        failures.set(key,[a.id,b.id])
        break
      }
    }
  }
}

const selected=process.argv.slice(2)
const wants=k=>!selected.length||selected.includes(k)
for(const {kind} of catalog)if(wants(kind)){
  for(const [id] of presets[kind]??[['original']]){
    for(const detail of ['full','low']){
      const r=example(kind,id)
      const m=buildStructure(kind,r.points,{...modelOptions(r),detail},terrain(r.slope,kind,r.points))
      try{
        // Even equal triangle counts can use different bevels or contacts.
        check([kind,id,detail].join('/'),[m])
      }finally{m.dispose()}
    }
  }
}
if(wants('greenhouse'))for(const detail of ['full','low'])for(const profile of ['gable','arched']){
  const model=buildStructure('greenhouse',[{x:-1,z:.2},{x:2,z:3.6}],{
    detail,profile,door:'leaf',doorAt:'end',doorAngle:95,roofVents:true,ventAngle:45
  },(x,z)=>.045*x-.013*z)
  try{check(['greenhouse','travel',profile,detail].join('/'),[model])}finally{model.dispose()}
}
if(wants('roadJunction'))for(const detail of ['full','low']){
  const grade=x=>x*.065
  const node=buildStructure('roadJunction',[{x:-5,z:0},{x:5,z:0}],
    {arms:4,side:'left',branchAngle:65,branchLength:4.7,grade:.065,detail},grade)
  const models=[node]
  try{
    for(const slot of node.plan.connectors){
      const r=approachTo('road',slot,2.4,{detail})
      models.push(buildStructure(r.kind,r.points,r.options,grade))
    }
    check('roadJunction/diagonal/extensions/'+detail,models)
  }finally{for(const m of models)m.dispose()}
}
if(wants('plaza'))for(const detail of ['full','low']){
  const grade=(x,z)=>.025*x-.063*z
  const model=buildStructure('plaza',[{x:-1.6,z:-1.2},{x:1.6,z:1.2}],
    {shape:'parterre',width:5.4,sectors:6,detail},grade)
  const models=[model]
  try{
    for(const slot of model.plan.connectors){
      const r=approachTo('paving',slot,1.8)
      models.push(buildStructure(r.kind,r.points,r.options,grade))
    }
    check('plaza/approaches/'+detail,models)
  }finally{for(const m of models)m.dispose()}
}
if(wants('road'))for(const detail of ['full','low']){
  const terrain=x=>x*.03
  const lane=buildStructure('road',[{x:-3,z:0},{x:3,z:0}],{sidewalk:'left',sidewalkPattern:'slabs',
    crossings:[{side:'left',at:3}],detail},terrain)
  const models=[lane]
  try{
    const drain=drainAlongRoad(lane.plan,'left',{detail,cover:'slot'})
    models.push(buildStructure(drain.kind,drain.points,drain.options))
    for(const slot of lane.plan.connectors){
      const r=approachTo('road',slot,2.4,{detail})
      models.push(buildStructure(r.kind,r.points,r.options,terrain))
    }
    check('road/sidewalk/drain/'+detail,models)
  }finally{for(const m of models)m.dispose()}
}
if(wants('roadJunction'))for(const detail of ['full','low'])for(const side of ['left','right']){
  const node=buildStructure('roadJunction',[{x:-3,z:-1.6},{x:3,z:1.6}],{side,detail})
  const models=[node]
  try{
    for (const socket of node.plan.connectors){
      const r=approachTo('road',socket,2.4,{detail})
      models.push(buildStructure(r.kind,r.points,r.options))
    }
    check('roadJunction/'+side+'/'+detail,models)
  }finally{for(const m of models)m.dispose()}
}
if(wants('culvert'))for(const detail of ['full','low']){
  const model=buildStructure('culvert',example('culvert').points,{detail,skew:23,paving:false},x=>.085*x)
  const models=[model]
  try{
    const r=roadOnBridge(model.plan,{detail})
    models.push(buildStructure(r.kind,r.points,r.options))
    for(const slot of model.plan.connectors.slice(0,2)){
      const a=approachTo('road',slot,2,{profile:'country',detail})
      models.push(buildStructure(a.kind,a.points,a.options,x=>.085*x))
    }
    check('culvert/road/'+detail,models)
  }finally{for(const m of models)m.dispose()}
}
if(wants('drain'))for(const detail of ['full','low']){
  const road=buildStructure('road',example('road').points,{detail,profile:'country'},x=>.05*x)
  const models=[road]
  try{
    for (const side of ['left','right']){
      const r=drainAlongRoad(road.plan,side,{detail,cover:side==='left'?'grate':'slot'})
      models.push(buildStructure(r.kind,r.points,r.options))
    }
    check('drain/road/'+detail,models)
  }finally{for(const m of models)m.dispose()}
}
if(wants('road'))for(const detail of ['full','low'])for(const profile of ['street','country','path']){
  const design=example('road')
  const grade=(x,z)=>.075*x-.02*z
  const lane=buildStructure('road',design.points,{detail,profile,crossfall:.037,shoulderWidth:.43},grade)
  const models=[lane]
  try{
    for(const slot of lane.plan.connectors){
      const r=approachTo('road',slot,2.4,{detail})
      models.push(buildStructure(r.kind,r.points,r.options,grade))
    }
    check(['road','extension',profile,detail].join('/'),models)
  }finally{for(const m of models)m.dispose()}
}
if(wants('boardwalk'))for(const detail of ['full','low']){
  const points=[0,7].map(s=>({x:4+Math.cos(.57)*s,z:-6+Math.sin(.57)*s}))
  for(const [width,deckRise] of [[.8,.8],[1.75,1.75],[3.2,2.4]]){
    const pier=buildStructure('boardwalk',points,{width,deckRise,detail,railing:'none'},(x,z)=>.11*x-.065*z)
    try{check(['boardwalk','slope',width,detail].join('/'),[pier])}finally{pier.dispose()}
  }
}
if(wants('shoreRamp'))for(const detail of ['full','low']){
  const site={heightAt:x=>x<=-3.5?0:-.9,waterAt:-.15}
  const pier=buildStructure('boardwalk',[{x:0,z:0},{x:7,z:0}],{width:1.75,railing:'both'},site)
  const r=approachTo('shoreRamp',pier.plan.connectors[0],4,{detail})
  const ramp=buildStructure(r.kind,r.points,r.options,site)
  try{check('shoreRamp/pier/'+detail,[pier,ramp])}finally{pier.dispose();ramp.dispose()}
  const level=buildStructure('shoreRamp',r.points,{detail,startY:.38,endY:.38})
  try{check('shoreRamp/level/'+detail,[level])}finally{level.dispose()}
}
if(wants('gorge')){
  const gorge=crossing([],0)
  try{check('gorge',[gorge.bridge])}finally{gorge.dispose()}
}
if(wants('archBridge'))for(const detail of ['full','low'])for(const paving of [true,false]){
  const m=buildStructure('archBridge',[{x:-4.3,z:0},{x:4.3,z:0}],
    {profile:'masonry',width:5.373,clearSpan:3.78,clearRise:1.621,startY:.09,endY:.09,
      springYStart:-4.17,springYEnd:-4.17,paving,detail})
  try{check(['road-arch',paving?'paved':'host',detail].join('/'),[m])}finally{m.dispose()}
}
for(const study of studies)if(wants(study[0])){
  const option=study[5][1],values=Array.isArray(option)?option:[option]
  for(const value of values)for(const detail of ['full','low']){
    const s=buildStudy(study,value,detail)
    try{check([study[0],value,detail].join('/'),s.models,s.context)}finally{s.dispose()}
  }
}
if(!tested)throw new RangeError('Choose a generator or field study ID.')
for(const [name,ids] of failures)console.error(name,ids.join(' ↔ '))
console.log(tested,'assemblies checked at 20 µm and 1 mm².',failures.size,'exposed role pairs.')
if(failures.size)process.exitCode=1
