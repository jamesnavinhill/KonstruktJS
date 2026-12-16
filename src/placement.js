import { Box3, Group, InstancedMesh, Matrix4, Vector3 } from 'three'
import { apertures } from './apertures.js'
import { axisLimits } from './workshop/index.js'
import { buildStructure } from './structure.js'

const point = p => ({x:p.x,y:p.y,z:p.z})
const vector = p => new Vector3(p.x,p.y,p.z)
function checkMatrix(m){
  if(!m?.isMatrix4 || !m.elements.every(Number.isFinite))
    throw new TypeError('Expected a finite Matrix4.')
  const [x,y,z]=[0,1,2].map(i=>new Vector3().setFromMatrixColumn(m,i))
  const e=m.elements
  if(e[3]||e[7]||e[11]||e[15]!==1||Math.abs(x.lengthSq()-1)>1e-5||
    Math.abs(y.lengthSq()-1)>1e-5||Math.abs(z.lengthSq()-1)>1e-5||
    Math.max(Math.abs(x.dot(y)),Math.abs(x.dot(z)),Math.abs(y.dot(z)))>1e-5||m.determinant()<0)
    throw new RangeError('Use a rigid rotation and translation in metres.')
  return m.clone()
}

// Boxes deliberately follow the local member bounds. A game can cheaply discard
// trim and fasteners by role, or use its own exact collision below this broad phase.
export function describePlacement(plan, matrix=new Matrix4(), include=()=>true) {
  const m=checkMatrix(matrix)
  const at=p=>point(vector(p).applyMatrix4(m))
  const direction=p=>point(vector(p).transformDirection(m))
  const slot=s=>({...s,position:at(s.position),direction:direction(s.direction)})
  const poly=s=>({...s,points:s.points.map(at)})
  const colliders=[]
  for(const p of plan.parts) {
    if(!include(p))continue
    const box=new Box3(vector(p.bounds.min),vector(p.bounds.max))
    const center=box.getCenter(new Vector3()),size=box.getSize(new Vector3())
    // Flat end-grain decals and guide membranes do not enclose a volume.
    if(Math.min(size.x,size.y,size.z)<1e-6)continue
    const transform=m.clone().multiply(new Matrix4().makeTranslation(center)).scale(size)
    colliders.push({id:p.id,role:p.role,material:p.material,matrix:transform,center:at(center),size:point(size)})
  }
  const openings=apertures(plan,m)
  for(const gate of plan.gates??[]){
    if(!gate.leaves)continue
    const g={...gate}
    if(g.leaves)g.leaves=g.leaves.map(l=>({...l,hinge:at(l.hinge),tip:at(l.tip)}))
    if(g.position)g.position=at(g.position)
    if(g.direction)g.direction=direction(g.direction)
    if(plan.portal && openings.length) openings[0]={...openings[0],...g,position:openings[0].position,direction:openings[0].direction}
    else openings.push(g)
  }
  return {
    ...(plan.cover ? {cover:{...plan.cover,drum:at(plan.cover.drum),tip:at(plan.cover.tip),direction:direction(plan.cover.direction)}} : {}),
    ...(plan.rotunda ? {
      rotunda:{...plan.rotunda,center:at(plan.rotunda.center),entrance:direction(plan.rotunda.entrance),
        stepRadii:[...plan.rotunda.stepRadii],up:direction({x:0,y:1,z:0}),steps:plan.stepHeights.map(y=>at({...plan.rotunda.center,y}))},
      columns:plan.columns.map(c=>({...c,position:at(c.position)}))
    } : {}),
    ...(plan.crowns ? {crowns:plan.crowns.map(c=>({...c,from:at(c.from),to:at(c.to)}))} : {}),
    matrix:m,colliders,openings,waterline:(plan.waterline??[]).map(at),
    connectors:(plan.connectors??[]).map(slot),
    fasteners:(plan.fasteners??[]).map(s=>s.mountPoint?{...slot(s),mountPoint:at(s.mountPoint)}:slot(s)),
    wallAnchors:(plan.wallAnchors??[]).map(slot),
    footings:(plan.footings??[]).filter(s=>s.position).map(s=>({...s,position:at(s.position)})),
    surfaces:(plan.surfaces??[]).map(poly),
    guides:(plan.guides??[]).map(g=>({id:g.id,radius:g.radius,points:g.points.map(at)})),
    passages:(plan.passages??[]).map(p=>({...poly(p),direction:direction(p.direction)}))
  }
}

// Compilation and placement are independent of any renderer or scene. Keep one
// template per terrain profile. No transformed copy of the vertex data is made.
export function prepareStructure(kind, points, options={}, sampleGround) {
  const path=structuredClone(points), opts=structuredClone(options), cache=new Map(), live=new Set()
  let released=false
  const get=detail=>{
    if(released)throw new Error('This prototype has been disposed.')
    if(!['low','full'].includes(detail))throw new RangeError('Choose low or full detail.')
    if(!cache.has(detail))cache.set(detail,buildStructure(kind,path,{...opts,detail},sampleGround))
    return cache.get(detail)
  }
  const defaultDetail=opts.detail??'full'
  const first=get(defaultDetail)
  function instantiate(placements,detail=defaultDetail) {
    if(!Array.isArray(placements)||!placements.length)throw new RangeError('Supply at least one placement.')
    const {group:source,plan,stats}=get(detail), ids=new Set()
    const rows=placements.map(({id,matrix})=>{
      if(typeof id!=='string'||!id||ids.has(id))throw new TypeError('Provide a unique non-empty string id per placement.')
      ids.add(id)
      return {id,matrix:checkMatrix(matrix)}
    })
    const group=new Group()
    group.name=kind+'-'+detail
    source.updateMatrixWorld(true)
    for(const obj of source.children) {
      const mesh=new InstancedMesh(obj.geometry,obj.material,rows.length)
      mesh.name=obj.name
      mesh.castShadow=obj.castShadow
      mesh.receiveShadow=obj.receiveShadow
      rows.forEach(({matrix},i)=>mesh.setMatrixAt(i,new Matrix4().multiplyMatrices(matrix,obj.matrixWorld)))
      mesh.instanceMatrix.needsUpdate=true
      mesh.computeBoundingSphere()
      group.add(mesh)
    }
    const owned=group.children.slice()
    const result={group,plan,detail,ids:rows.map(r=>r.id),
      bounds:new Box3().setFromObject(group),
      stats:{instances:rows.length,batches:stats.batches,triangles:rows.length*stats.triangles},
      describe(index,include) {
        if(!live.has(result))throw new Error('This batch has been disposed.')
        const row=rows[index]
        if(!row)throw new RangeError('Unknown instance index.')
        return {id:row.id,...describePlacement(plan,row.matrix,include)}
      },
      dispose() {
        if(!live.delete(result))return
        group.removeFromParent()
        for(const mesh of owned){mesh.removeFromParent();mesh.dispose()}
      }}
    live.add(result)
    return result
  }
  return {plan:first.plan,bounds:first.bounds,stats:first.stats,instantiate,
    resources(detail=defaultDetail) {
      const root=get(detail).group
      root.updateMatrixWorld(true)
      return root.children.map(({name,geometry,material,matrixWorld})=>({name,geometry,material,matrix:matrixWorld.clone()}))
    },
    dispose(){
      if(released)return
      released=true
      for(const batch of live)batch.dispose()
      for(const model of cache.values())model.dispose()
      cache.clear()
    }}
}

function socket(s) {
  if(!s || ![s.width,s.position?.x,s.position?.y,s.position?.z,s.direction?.x,s.direction?.y,s.direction?.z].every(Number.isFinite)
    ||s.width<=0||Math.abs(s.direction.y)>.0001||Math.abs(vector(s.direction).length()-1)>.0001)
    throw new TypeError('Use a horizontal connector in the same local frame.')
  return {x:s.position.x,z:s.position.z}
}

export function spanBetween(kind, start, end, options={}) {
  if(!['archBridge','suspensionBridge'].includes(kind))throw new RangeError('Choose a bridge span.')
  const a=socket(start), b=socket(end)
  const delta=new Vector3(b.x-a.x,0,b.z-a.z)
  if(delta.length()<.5-1e-8||delta.length()>100.000001)throw new RangeError('Use connectors between 0.5 and 100 m apart.')
  delta.normalize()
  if(delta.dot(vector(start.direction))<.99999||delta.dot(vector(end.direction))>-.99999)
    throw new RangeError('The two sockets must face each other along the span.')
  // Portal posts (including the cap) sit outside the plank edges of a suspension bridge.
  const margin=kind==='suspensionBridge'?.38:.05
  const limit=Math.min(start.width,end.width)-margin, width=options.width??Math.min(1.25,limit)
  if(!Number.isFinite(width)||width<.8||width>Math.min(3,limit))throw new RangeError('Choose a bridge width that fits both sockets.')
  return {kind,points:[a,b],options:{...options,width,startY:start.position.y,endY:end.position.y}}
}

export function approachTo(kind, slot, run, options={}) {
  const b=socket(slot)
  const ranges={ladder:[.37,.68,1.45],climbingNet:[.62,1.32,3.5],slide:[.46,.76,1.45]}
  if(!Object.hasOwn(ranges,kind))throw new RangeError('Choose a ladder, climbing net or slide.')
  const [lo,hi]=axisLimits(kind)
  if(!Number.isFinite(run)||run<lo||run>hi)throw new RangeError('Choose a horizontal run from '+lo+' to '+hi+' m.')
  const [min,target,max]=ranges[kind],width=options.width??Math.min(slot.width,target)
  if(!Number.isFinite(width)||width<min||width>Math.min(max,slot.width))throw new RangeError('The approach is wider than its socket or outside its working range.')
  const a={x:b.x+slot.direction.x*run,z:b.z+slot.direction.z*run}
  return {kind,points:[a,b],options:{...options,width,endY:slot.position.y}}
}
