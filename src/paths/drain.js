import { Assembly, random, vec, xyz } from '../crossings/geometry.js'
import { spatialIndex, crossing } from '../terrain/mesh.js'
import { preparePath } from '../stone/path.js'
import { face, point, rowAt, verifyRoute } from './strip.js'

const stone=0xb6a78e, concrete=0x938872, iron=0x3f4544
const bed=.065, rim=.042
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v))
const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)

function settings(options) {
  function number(key,initial,min,max) {
    const n=options[key]===undefined ? initial : options[key]
    if (!Number.isFinite(n) || n<min || n>max)
      throw new RangeError('Choose '+key+' between '+min+' and '+max+'.')
    return n
  }
  const {cover='grate',outlet='auto'}=options
  if (!['grate','open','slot'].includes(cover)) throw new RangeError('Choose a grate, open or slot cover.')
  if (!['auto','start','end'].includes(outlet)) throw new RangeError('Choose auto, start or end for the outlet.')
  const width=number('width',.48,.28,.9)
  const wall=clamp(width*.18,.065,.11)
  const clear=width/2-wall
  return {width,cover,outlet,clear,wall,depth:number('depth',.22,.12,.65),
    blockLength:number('blockLength',.8,.4,1.5),minFall:number('minFall',.01,0,.1)}
}

function survey(points,o,heightAt) {
  const path=preparePath(points,o.width)
  if (path.closed) throw new RangeError('A channel needs separate inlet and outlet ends.')
  const count=Math.max(1,Math.round(path.length/o.blockLength))
  const steps=Math.max(2,Math.ceil(path.length/count/.19))
  const rows=Array.from({length:steps*count+1},(_,i)=>{
    const row=rowAt(path,path.length*i/(steps*count))
    const y=[-o.width/2,0,o.width/2].map(d=>{
      const p=point(row,d,0)
      return heightAt(p.x,p.z)
    })
    row.center.y=Math.max(...y)+.016
    return row
  })
  return {rows,steps,anchors:path.anchors}
}

// Offset the measured sections as a unit. Refitting a second spline
// independently would open seams along both the inside and outside of a bend.
export function drainAlongRoad(source,side,options={}) {
  const road=source?.road
  if (!road?.sections?.length || road.profile==='bridge' || !source.connectors?.length)
    throw new TypeError('Choose an open ground road with measured sections.')
  if (side!=='left' && side!=='right') throw new RangeError('Choose the left or right edge.')
  const {width}=settings(options), sign=side==='right'?1:-1
  const offset=sign*(road.overallWidth+width)/2
  const drop=road.width*road.crossfall/2+road.shoulderWidth*.04
  if (road.kerbWidth && !road.shoulderWidth)
    throw new RangeError('Provide a shoulder outside the kerb, or use an unkerbed profile.')
  const sections=road.sections.map(({center,across})=>{
    if (Math.abs(across.y)>1e-8) throw new RangeError('Fit the drain in an upright survey frame.')
    return {center:{x:center.x+offset*across.x,y:center.y-drop,z:center.z+offset*across.z},
      across:xyz(across)}
  })
  return {kind:'drain',points:sections.map(({center:{x,z}})=>({x,z})),options:{...options,width,sections}}
}

function measured(points,sections) {
  if (!Array.isArray(sections)||sections.length!==points.length)
    throw new TypeError('Use the complete drainAlongRoad recipe.')
  let s=0
  const rows=points.map((p,i)=>{
    const {center:c,across:v}=sections[i]??{}
    if (![c?.x,c?.y,c?.z,v?.x,v?.y,v?.z].every(Number.isFinite) || gap(p,c)>1e-7
        || Math.abs(v.y)>1e-8 || Math.abs(Math.hypot(v.x,v.z)-1)>1e-7)
      throw new RangeError('Keep the measured channel centred on its upright sections.')
    if (i) s+=gap(p,points[i-1])
    return {s,center:vec(p.x,c.y,p.z),across:vec(v.x,0,v.z)}
  })
  return {rows,anchors:points}
}

// Follow the lower bank by default. A hump along the alignment may bury
// the channel deeper but can never turn the bed uphill towards the outlet.
function grade(rows,o) {
  const end=o.outlet==='auto' ? (rows[0].center.y>=rows.at(-1).center.y?'end':'start') : o.outlet
  let previous
  for (const row of end==='end'?rows:rows.slice().reverse()) {
    const y=row.center.y
    const ds=previous?Math.abs(row.s-previous.s):0
    row.invert=Math.min(y-o.depth,previous ? previous.invert-o.minFall*ds : Infinity)
    if (y-row.invert>3 || y>1e5 || row.invert-bed< -1e5)
      throw new RangeError('Drain depth exceeds local limits. Split the run or reverse the outlet.')
    if (previous && Math.abs(y-previous.center.y)>ds*.55+1e-8)
      throw new RangeError('The drain crosses a step. Split it at the grade change.')
    previous=row
  }
  return end
}

function corners(a,b,left,right,level) {
  return [point(a,left,level(a)),point(b,left,level(b)),point(b,right,level(b)),point(a,right,level(a))]
}

// A cell has upright end cuts and its own metric UVs. Share the upper
// diagonal with the floor solver even on a bend with a changing grade.
function cell(batch,a,b,left,right,upper,lower,tone,first=true,last=true) {
  const [p,q,r,s]=corners(a,b,left,right,upper)
  const [d,e,f,g]=corners(a,b,left,right,lower)
  const w=right-left, run=b.s-a.s, h=upper(a)-lower(a)
  face(batch,p,s,r,q,w,run,tone,left,a.s)
  face(batch,d,e,f,g,run,w,tone*.58,a.s,left)
  face(batch,p,q,e,d,run,h,tone*.84,a.s)
  face(batch,r,s,g,f,-run,h,tone*.84,b.s)
  if (first) face(batch,s,p,d,g,w,h,tone*.76)
  if (last) face(batch,q,r,f,e,w,upper(b)-lower(b),tone*.76)
}

const top=r=>r.center.y, lip=r=>r.center.y-rim
const floor=r=>r.invert, bottom=r=>r.invert-bed
function span(rows,fn) {
  for (let i=1;i<rows.length;i++) fn(rows[i-1],rows[i],i===1,i===rows.length-1)
}

function grate(batch,rows,o,full,tone) {
  const edge=o.clear+.024
  span(rows,(a,b,first,last)=>{
    const beam=(lo,hi)=>cell(batch,a,b,lo,hi,top,lip,tone,first,last)
    if (o.cover==='slot') {
      beam(-edge,-.013)
      beam(.013,edge)
      return
    }
    beam(-edge,-o.clear)
    beam(o.clear,edge)
    // Keep daylight between cast cross bars. Build each bar in the two
    // adjacent survey frames so it contacts both rails even around a bend.
    const count=Math.max(1,Math.round((b.s-a.s)/(full?.047:.094)))
    const at=f=>({s:a.s+(b.s-a.s)*f,center:a.center.clone().lerp(b.center,f),
      across:a.across.clone().lerp(b.across,f)})
    for (let j=0;j<count;j++) {
      cell(batch,at((j+.31)/count),at((j+.69)/count),-o.clear,o.clear,top,lip,tone)
    }
  })
}

function moduleAt(model,rows,o,index) {
  const a=rows[0], b=rows.at(-1), half=o.width/2
  const covered=o.cover!=='open', edge=o.clear+(covered?.024:0)
  const tone=.9+random(model.plan.seed^index*173)*.16
  const line=(r,t,y)=>xyz(point(r,t,y(r)))
  const data=(t,y)=>({from:line(a,t,y),to:line(b,t,y),stationStart:a.s,stationEnd:b.s})
  function plate(part,role,left,right,level) {
    span(rows,(p,q)=>{
      const points=corners(p,q,left,right,level).map(xyz)
      const below=Math.max(level(p)-bottom(p),level(q)-bottom(q))
      model.plan.surfaces.push({id:part.id,role,points,below})
    })
  }
  const base=model.add('channel-bed','stone',concrete,data(0,floor),batch=>{
    span(rows,(p,q,first,last)=>cell(batch,p,q,-half,half,floor,bottom,tone*.73,first,last))
  })
  for (const sign of [-1,1]) {
    const wall=model.add('channel-wall','stone',stone,{...data(sign*(edge+half)/2,top),side:sign},batch=>{
      span(rows,(p,q,first,last)=>{
        const run=(offset,upper,lower)=>cell(batch,p,q,sign<0?-half:offset,sign<0?-offset:half,
          upper,lower,tone,first,last)
        run(o.clear,covered?lip:top,floor)
        if (covered) run(edge,top,lip)
      })
    })
    plate(wall,'drain-rim',sign<0?-half:edge,sign<0?-edge:half,top)
  }
  if (covered) {
    const part=model.add(o.cover==='slot'?'slot-cover':'grate','metal',iron,data(0,top),
      batch=>grate(batch,rows,o,model.full,tone))
    // Deliberately bridge the narrow grate openings in the walk mesh.
    plate(part,'drain-cover',-edge,edge,top)
  } else plate(base,'channel-floor',-o.clear,o.clear,floor)
}

export function buildDrain(kind,points,options={},heightAt=()=>0) {
  const o=settings(options)
  const {rows,anchors}=options.sections===undefined ? survey(points,o,heightAt) : measured(points,options.sections)
  verifyRoute(rows,o.width/2)
  const outlet=grade(rows,o)
  const length=rows.at(-1).s
  const sections=rows.map(r=>({
    station:r.s, center:xyz(r.center), across:xyz(r.across), invert:xyz(point(r,0,r.invert))
  }))
  const plan={kind,anchors,length,width:o.width,closed:false,parts:[],surfaces:[],connectors:[],
    detail:options.detail??'full',seed:options.seed??7,
    drain:{width:o.width,clearWidth:o.clear*2,cover:o.cover,depth:o.depth,minFall:o.minFall,
      bedThickness:bed,outlet,fall:Math.abs(rows[0].invert-rows.at(-1).invert),sections}}
  const model=new Assembly(plan)
  const count=clamp(Math.round(length/o.blockLength),1,rows.length-1)
  const split=i=>Math.round(i*(rows.length-1)/count)
  for (let i=0;i<count;i++) moduleAt(model,rows.slice(split(i),split(i+1)+1),o,i)
  for (const [i,row] of [rows[0],rows.at(-1)].entries()) {
    const id=i?'end':'start'
    plan.connectors.push({id:id===outlet?'outlet':'inlet',position:xyz(point(row,0,row.invert)),
      direction:xyz(vec(row.across.z,0,-row.across.x).multiplyScalar(i?1:-1)),width:2*o.clear})
  }
  return model.compile()
}

// Clip an existing height field to the *outer* bottom of each cell.
// Keep the original callback and all host-owned meshes untouched.
export function createDrainCut(source,heightAt) {
  const d=source?.drain??source?.culvert
  if (!Array.isArray(d?.sections)||d.sections.length<2||typeof heightAt!=='function')
    throw new TypeError('Supply a drain plan, culvert or Y-up placement and the original heightAt callback.')
  if (d.up && Math.abs(d.up.y-1)>1e-10)
    throw new RangeError('Cut terrain in the upright survey frame.')
  const positions=[],indices=[]
  for (const {across:v,invert:p,width=d.width} of d.sections) {
    if (Math.abs(v.y)>1e-7) throw new RangeError('Cut terrain in the upright survey frame.')
    const j=positions.length/3
    for (const t of [-width/2,width/2]) positions.push(p.x+t*v.x,p.y-d.bedThickness,p.z+t*v.z)
    if (j) indices.push(j-2,j-1,j+1,j-2,j+1,j)
  }
  const query=spatialIndex(new Float64Array(positions),new Uint32Array(indices))
  return (x,z)=>{
    let y=heightAt(x,z)
    if (![x,z,y].every(Number.isFinite)) throw new TypeError('Use finite drain survey coordinates and heights.')
    const eps=1e-8
    query(x-eps,z-eps,x+eps,z+eps,(a,b,c)=>{
      const hit=crossing(a,b,c,{x,z},false,eps)
      if (hit!==null) y=Math.min(y,hit-.002)
    })
    return y
  }
}
