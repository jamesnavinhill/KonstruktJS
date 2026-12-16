import { BufferAttribute, DynamicDrawUsage, Group } from 'three'

// A visual assembly study, with a reversible clock. Keep each whole member
// rigid, keep the cut faces on its stem and never modify the exported model.
const stages={
  pergola:[['post'],['block'],['coping','crossbeam'],['beam'],['brace'],['panel-frame'],['lattice'],['rafter']],
  trellis:[['post'],['block'],['coping'],['panel-frame'],['lattice']],
  archBridge:[['abutment'],['arch-rib','lamination'],['cross-tie'],['plank'],['guard-post','post-collar'],['lower-rail'],['baluster'],['handrail','bolt'],['post-cap','finial']],
  playTower:[['tower-post'],['deck-brace','joist','rim-joist','end-joist'],['deck-board'],['safety-rail','guard-slat'],['long-header','cross-header','knee-brace'],['rafter'],['roof-plane','hip-plane'],['standing-seam','hip-rib','end-fascia','eaves-board','ridge-cap']],
  yardFence:[['post','gate-post'],['rail'],['picket'],['gate-stile','gate-rail','gate-brace'],['gate-picket'],['cap-band','post-cap']],
  courtWall:[['pier'],['sandstone-plinth'],['water-table'],['core'],['plaster'],['coping','pier-cap']],
  gabion:[['frame'],['wire'],['rubble']],
  wattle:[['post'],['weaver']],
  deadHedge:[['stake'],['branch','fork','twig']]
}

export function canAssemble({plan}){
  return plan.kind!=='pool' && plan.parts.length>1 &&
    plan.parts.every(p=>Number.isInteger(p.triangleStart)&&p.triangleCount>0)
}

function timetable(model){
  const {plan,bounds}=model, slots=stages[plan.kind]
  const parents=new Map()
  const byAxis=Math.abs(plan.anchors[0].x-plan.anchors.at(-1).x)>=Math.abs(plan.anchors[0].z-plan.anchors.at(-1).z)?'x':'z'
  const f=(x,k)=>(x-bounds.min[k])/(bounds.max[k]-bounds.min[k]||1)
  const each=plan.parts.map((p,i)=>{
    const {min,max}=p.bounds
    const along=f((min[byAxis]+max[byAxis])*.5,byAxis)
    const up=f((min.y+max.y)*.5,'y')
    const row=slots?.findIndex(ids=>ids.includes(p.role))
    let order
    if(plan.kind==='deadHedge')order=p.role==='stake'?along*.12:.15+.85*i/plan.parts.length
    else if(['wall','dryStone','polygonal','vineyardWall','arcade','terraceStairs','rotunda','balustrade','gardenPortal'].includes(plan.kind))
      order=up*.89+along*.11
    else if(slots)order=(row<0?slots.length:row)+(['block','rubble','weaver'].includes(p.role)?up*.83+along*.16:along*.96)
    else order=.74*up+.26*along
    if(plan.kind==='deadHedge'&&parents.has(p.parent))order=parents.get(p.parent)
    parents.set(p.id,order)
    return {p,order}
  })
  each.sort((a,b)=>a.order-b.order)
  const first=each[0].order,span=each.at(-1).order-first
  for(const item of each)item.at=(item.order-first)/(span||1)
  return each
}

// A batch reuses its own buffers throughout playback. Sorting only the index
// once lets a prefix draw reveal complete objects, including nonindexed stone.
function layer(mesh,sequence,lift) {
  const geo=mesh.geometry.clone(),attr=geo.attributes.position
  const rest=mesh.geometry.attributes.position.array
  const source=geo.index?.array
  const order=new Uint32Array(source?.length??attr.count)
  const owner=new Int32Array(attr.count).fill(-1)
  const active=[]
  let index=0
  for(const {p,at} of sequence) {
    const cap=mesh.material.name==='endgrain'&&p.cutCount
    if(!cap&&p.material!==mesh.material.name)continue
    const a=3*(cap?p.cutStart:p.triangleStart),n=3*(cap?p.cutCount:p.triangleCount)
    const points=[]
    for(let i=a;i<a+n;i++){
      const v=source?source[i]:i
      order[index++]=v
      if(owner[v]===-1){points.push(3*v+1);owner[v]=active.length}
    }
    const drop=p.material==='stone'?Math.min(.22,lift):p.role==='brace'?-.22:p.role==='lattice'||p.role==='panel-frame'?.055:lift
    active.push({at,end:index,points,last:-1,drop})
  }
  if(index!==order.length){geo.dispose();throw new Error('Part ranges do not cover '+mesh.name)}
  geo.setIndex(new BufferAttribute(order,1))
  attr.setUsage(DynamicDrawUsage)
  const copy=mesh.clone(false)
  copy.geometry=geo
  copy.frustumCulled=false
  return {copy,set(t){
    let end=0,dirty=false
    for(const part of active){
      const u=(t-part.at*.84)/.16
      if(u<0)break
      end=part.end
      const offset=part.drop*Math.max(0,1-u)**2
      if(part.last===offset)continue
      part.last=offset
      for(const y of part.points)attr.array[y]=rest[y]+offset
      dirty=true
    }
    geo.setDrawRange(0,end)
    if(dirty)attr.needsUpdate=true
  }}
}
export function assembly(model) {
  if(!canAssemble(model))throw new Error('This model has no individual triangle ranges.')
  const sequence=timetable(model)
  const lift=model.plan.kind==='deadHedge'||model.plan.kind==='wattle'?.16:
    Math.min(.76,Math.max(.15,(model.bounds.max.y-model.bounds.min.y)*.27))
  const group=new Group()
  group.name='Assembly preview'
  group.position.copy(model.group.position)
  group.quaternion.copy(model.group.quaternion)
  group.scale.copy(model.group.scale)
  const layers=model.group.children.map(m=>layer(m,sequence,lift))
  for(const l of layers)group.add(l.copy)
  return {group, set(t){
    for(const l of layers)l.set(t)
  },dispose(){
    group.removeFromParent()
    for(const l of layers)l.copy.geometry.dispose()
  }}
}
