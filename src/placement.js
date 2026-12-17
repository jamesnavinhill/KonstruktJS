import { Box3, Group, InstancedMesh, Matrix4, Vector3 } from 'three'
import { apertures } from './apertures.js'
import { axisLimits } from './workshop/index.js'
import { buildStructure } from './structure.js'
import { checkMatrix } from './rigid.js'

const point = p => ({x:p.x,y:p.y,z:p.z})
const vector = p => new Vector3(p.x,p.y,p.z)

// Boxes deliberately follow the local member bounds. A game can cheaply discard
// trim and fasteners by role, or use its own exact collision below this broad phase.
export function describePlacement(plan, matrix=new Matrix4(), include=()=>true) {
  const m=checkMatrix(matrix)
  const at=p=>point(vector(p).applyMatrix4(m))
  const direction=p=>point(vector(p).transformDirection(m))
  const slot=s=>({...s,position:at(s.position),direction:direction(s.direction),...(s.road?{road:{...s.road}}:{})})
  const poly=s=>({...s,points:s.points.map(at)})
  const channel=d=>({...d,up:direction({x:0,y:1,z:0}),sections:d.sections.map(s=>({
    ...s,center:at(s.center),across:direction(s.across),invert:at(s.invert)
  }))})
  const endPlane=e=>{
    if(!e)return null
    const axisPoint=at(e.axisPoint)
    return {...e,axisPoint,outwardTangent:direction(e.outwardTangent),bearingY:axisPoint.y}
  }
  const fitting=f=>({...f,position:at(f.position),mountPoint:at(f.mountPoint)})
  const arch=a=>{
    const springStart=at(a.springStart),springEnd=at(a.springEnd)
    const middle=a.clearOutline[(a.clearOutline.length-1)>>1]
    return {...a,clearOutline:a.clearOutline.map(at),springStart,springEnd,
      ...(a.deckLine?{deckLine:a.deckLine.map(at)}:{}),
      ...(a.deckPanels?{deckPanels:a.deckPanels.map(poly)}:{}),
      soffit:a.soffit?.map(face=>face.map(at)),springYStart:springStart.y,springYEnd:springEnd.y,
      springY:(springStart.y+springEnd.y)/2,crownY:at({...middle,y:a.crownY}).y,
      deckCrownY:at({...middle,y:a.deckCrownY}).y}
  }
  const joinery=j=>({
    ...j,tangent:direction(j.tangent),normal:direction(j.normal),up:direction({x:0,y:1,z:0}),
    bearings:j.bearings.map(b=>({...b,position:at(b.position),
      bottomY:at({...b.position,y:b.bottomY}).y,topY:at({...b.position,y:b.topY}).y})),
    mortises:j.mortises.map(s=>({...s,position:at(s.position)})),
    contacts:j.contacts.map(c=>({...c,position:at(c.position)})),hinges:j.hinges.map(fitting),
    ...(j.latch?{latch:fitting(j.latch)}:{}),
    ...(j.swing?{swing:{...j.swing,hinge:at(j.swing.hinge),direction:direction(j.swing.direction)}}:{}),
    ...(j.infill?{infill:{...j.infill,from:at(j.infill.from),to:at(j.infill.to),normal:direction(j.infill.normal)}}:{})
  })
  const colliders=[]
  for(const p of plan.parts) {
    if(!include(p))continue
    const bounds=p.colliderBounds??p.bounds
    const box=new Box3(vector(bounds.min),vector(bounds.max))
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
    ...(plan.barrel ? {barrel:{...plan.barrel,base:at(plan.barrel.base),axis:direction(plan.barrel.axis),
      up:direction({x:0,y:1,z:0}),innerRadii:[...plan.barrel.innerRadii],
      waterCenter:plan.barrel.waterCenter?at(plan.barrel.waterCenter):null}} : {}),
    ...(plan.cover ? {cover:{...plan.cover,drum:at(plan.cover.drum),tip:at(plan.cover.tip),direction:direction(plan.cover.direction)}} : {}),
    ...(plan.rotunda ? {
      rotunda:{...plan.rotunda,center:at(plan.rotunda.center),entrance:direction(plan.rotunda.entrance),
        stepRadii:[...plan.rotunda.stepRadii],up:direction({x:0,y:1,z:0}),steps:plan.stepHeights.map(y=>at({...plan.rotunda.center,y}))},
      columns:plan.columns.map(c=>({...c,position:at(c.position)}))
    } : {}),
    ...(plan.crowns ? {crowns:plan.crowns.map(c=>({...c,from:at(c.from),to:at(c.to)}))} : {}),
    ...(plan.endPlanes ? {endPlanes:{start:endPlane(plan.endPlanes.start),end:endPlane(plan.endPlanes.end)}} : {}),
    ...(plan.joinery ? {joinery:joinery(plan.joinery)} : {}),
    ...(plan.supportAxes ? {supportWidth:plan.supportWidth,clearWidth:plan.clearWidth,
      supportAxes:plan.supportAxes.map(f=>({...f,left:at(f.left),right:at(f.right)}))} : {}),
    ...(plan.kind==='wall' && plan.piers ? {piers:plan.piers.map(p=>({...p,position:at(p.position),
      topY:at({...p.position,y:p.topY}).y}))} : {}),
    ...(plan.arch ? {arch:arch(plan.arch)} : {}),
    ...(plan.junction ? {junction:{...plan.junction,center:at(plan.junction.center),
      branchOrigin:at(plan.junction.branchOrigin),branchCrown:at(plan.junction.branchCrown)}} : {}),
    ...(plan.drain ? {drain:channel(plan.drain)} : {}),
    ...(plan.culvert ? {culvert:{...channel(plan.culvert),deckLine:plan.culvert.deckLine.map(at),
      deckPanels:plan.culvert.deckPanels.map(poly),soffit:plan.culvert.soffit.map(face=>face.map(at)),
      cover:plan.culvert.cover.map(poly)}} : {}),
    ...(plan.road ? {road:{...plan.road,sections:plan.road.sections.map(s=>({
      station:s.station,center:at(s.center),across:direction(s.across)
    }))}} : {}),
    matrix:m,colliders,openings,waterline:(plan.waterline??[]).map(at),
    connectors:(plan.connectors??[]).map(slot),
    fasteners:(plan.fasteners??[]).map(s=>s.mountPoint?{...slot(s),mountPoint:at(s.mountPoint)}:slot(s)),
    wallAnchors:(plan.wallAnchors??[]).map(slot),
    footings:(plan.footings??[]).filter(s=>s.position).map(s=>({...s,position:at(s.position),
      ...(Number.isFinite(s.waterY)?{waterY:at({...s.position,y:s.waterY}).y}:{})})),
    surfaces:(plan.surfaces??[]).map(poly),
    guides:(plan.guides??[]).map(g=>({id:g.id,radius:g.radius,points:g.points.map(at),
      ...(g.location!==undefined?{location:g.location,row:g.row,sag:g.sag}:{}),
      ...(g.rowHeight!==undefined?{rowHeight:g.rowHeight}:{})})),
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
  // An environment can reference a live water gauge or streamed terrain.
  // Freeze both plans during the same synchronous placement transaction.
  // Legacy height-only prototypes keep their lazy cache.
  if (sampleGround && typeof sampleGround==='object') {
    try { get(defaultDetail==='low'?'full':'low') }
    catch(error) { first.dispose();throw error }
  }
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
  const masonry=kind==='archBridge'&&options.profile==='masonry'
  const margin=kind==='suspensionBridge' ? .38 : masonry ? (options.paving===false ? .46 : .27) : .05
  const limit=Math.min(start.width,end.width)-margin, width=options.width??Math.min(1.25,limit)
  if(!Number.isFinite(width)||width<.8||width>(masonry?6:3)||width>limit+1e-9)
    throw new RangeError('Choose a bridge width that fits both sockets.')
  return {kind,points:[a,b],options:{...options,width,startY:start.position.y,endY:end.position.y}}
}

export function approachTo(kind, slot, run, options={}) {
  const b=socket(slot)
  const ranges={ladder:[.37,.68,1.45],climbingNet:[.62,1.32,3.5],slide:[.46,.76,1.45],shoreRamp:[.8,3,3],road:[.8,8,8]}
  if(!Object.hasOwn(ranges,kind))throw new RangeError('Choose a ladder, climbing net, slide, road or shore ramp.')
  const [lo,hi]=kind==='road'?[.5,100]:axisLimits(kind)
  if(!Number.isFinite(run)||run<lo||run>hi)throw new RangeError('Choose a horizontal run from '+lo+' to '+hi+' m.')
  const [min,target,max]=ranges[kind],width=options.width??Math.max(min,Math.min(slot.width,target))
  if(!Number.isFinite(width)||width<min||width>max||width>slot.width+1e-9)throw new RangeError('The approach is wider than its socket or outside its working range.')
  const a={x:b.x+slot.direction.x*run,z:b.z+slot.direction.z*run}
  if(kind==='road'){
    const crossfall=slot.road?.crossfall??0
    if(options.profile==='bridge'||(options.crossfall!==undefined&&options.crossfall!==crossfall))
      throw new RangeError('A road approach needs a ground profile with the same crossfall as its socket.')
    return {kind,points:[a,b],options:{...slot.road,...options,width,endY:slot.position.y,crossfall}}
  }
  return {kind,points:[a,b],options:{...options,width,endY:slot.position.y}}
}
