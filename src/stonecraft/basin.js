import { Assembly, beam, random, strand, tau, up, vec, xyz } from '../crossings/geometry.js'
import { face } from '../paths/strip.js'

const stoneColors={limestone:0xc9bca5,sandstone:0xc69870,slate:0x898581}
const metal=0x5b5949
const point=(x,z,nx,nz)=>d=>[x+nx*d,z+nz*d]
const value=(n,initial,min,max,key)=>{
  if(n===undefined)return initial
  if(!Number.isFinite(n)||n<min||n>max)throw new RangeError('Choose '+key+' between '+min+' and '+max+'.')
  return n
}

// The same radial or mitred cut defines the floor, lining and coping.
// Offset distances are measured from the inner, wetted face outwards.
function perimeter(shape,L,W) {
  const edges=[]
  function run(sample,length,sweep=0){
    const count=Math.max(1,Math.round(length/.53))
    const steps=Math.max(1,Math.ceil(sweep*32/(Math.PI*count)))
    for(let i=0;i<count;i++)edges.push(Array.from({length:steps+1},(_,j)=>sample((i+j/steps)/count)))
  }
  const line=(a,b,length)=>run(t=>d=>{
    const [x,z]=a(d),[u,v]=b(d)
    return [x+t*(u-x),z+t*(v-z)]
  },length)
  function arc(x,start,sweep){
    run(t=>{
      const a=start+t*sweep, u=Math.cos(a), v=Math.sin(a)
      return point(x+u*W,v*W,u,v)
    },W*sweep,sweep)
  }
  if(shape==='round')arc(0,0,tau)
  else if(shape==='octagon'){
    const corner=i=>{
      const a=(i-.5)*Math.PI/4, s=1/Math.cos(Math.PI/8)
      const u=Math.cos(a)*s,v=Math.sin(a)*s
      return point(W*u,W*v,u,v)
    }
    for(let i=0;i<8;i++)line(corner(i),corner(i+1),2*W*Math.tan(Math.PI/8))
  }else{
    const right=shape!=='rectangle', left=shape==='capsule'
    const a=right?L-W:L, b=left?W-L:-L
    const end=s=>point(a,W*s,right?0:1,s)
    const start=s=>point(b,W*s,left?0:-1,s)
    if(right)arc(a,-Math.PI/2,Math.PI)
    else line(end(-1),end(1),2*W)
    line(end(1),start(1),a-b)
    if(left)arc(b,Math.PI/2,Math.PI)
    else line(start(1),start(-1),2*W)
    line(start(-1),end(-1),a-b)
  }
  return edges
}

function survey(points,o,ground){
  const [a,b]=points, length=Math.hypot(b.x-a.x,b.z-a.z)
  if(points.length!==2||length<1.2-1e-8||length>14+1e-8)
    throw new RangeError('Use two basin ends between 1.2 and 14 m apart.')
  const {shape='round',stone='limestone',source='none',entry=false}=o
  if(!['round','octagon','rectangle','capsule','apse'].includes(shape))throw new RangeError('Unknown basin shape.')
  if(!Object.hasOwn(stoneColors,stone)||typeof stone!=='string')throw new RangeError('Choose limestone, sandstone or slate.')
  if(!['none','jet','wall','tap'].includes(source))throw new RangeError('Choose none, jet, wall or tap.')
  if(typeof entry!=='boolean')throw new TypeError('Choose true or false for entry steps.')
  const radial=shape==='round'||shape==='octagon'
  const width=radial?length:value(o.width,1.4,.78,6,'width')
  const rim=value(o.rimWidth,.17,.1,.24,'rimWidth')
  const depth=value(o.depth,.29,.12,.65,'depth')
  const fill=value(o.fill,.68,0,1,'fill')
  const L=length/2-rim,W=width/2-rim
  if((shape==='capsule'&&length-width<.35-1e-8)||(shape==='apse'&&2*L-W<.25))
    throw new RangeError('Leave a straight run between basin ends or use a round basin.')
  const x=vec((b.x-a.x)/length,0,(b.z-a.z)/length), z=vec(-x.z,0,x.x)
  const center=vec((a.x+b.x)/2,0,(a.z+b.z)/2)
  const at=(s,t,y)=>center.clone().addScaledVector(x,s).addScaledVector(z,t).setY(y)
  const edges=perimeter(shape,L,W)
  const cuts=edges.flatMap(edge=>edge.slice(0,-1))
  const ring=(d,y)=>cuts.map(c=>at(...c(d),y))
  const outline=ring(rim+.085,0)
  const run=shape==='capsule'?L-W:shape==='apse'?L-W/2:L
  const centreX=shape==='apse'?-W/2:0
  const front=width/2+.085
  const halfStep=Math.min(.59,run*.86)
  const steps=Math.ceil((depth+.1)/.18)
  if(entry&&(radial||halfStep<.28))throw new RangeError('Entry steps need a straight side at least 0.66 m long.')
  if(source==='wall'&&(radial||run<.63))throw new RangeError('A fountain wall needs at least 1.26 m of straight coping.')
  const rear=source==='wall'?run+.09:.18
  let low=Infinity,high=-Infinity
  const measure=p=>{
    const y=ground(p.x,p.z)
    low=Math.min(low,y);high=Math.max(high,y)
    return p.clone().setY(y)
  }
  const contact=outline.map(measure)
  // Probe the interior as well as each edge, omitting unused corners.
  const inside=at(centreX,0,0)
  for(const [i,p] of outline.entries()){
    const q=outline[(i+1)%outline.length]
    const n=Math.ceil(p.distanceTo(q)/.18)
    for(let j=0;j<n;j++){
      const end=p.clone().lerp(q,j/n), k=Math.ceil(inside.distanceTo(end)/.18)
      for(let l=0;l<=k;l++)measure(inside.clone().lerp(end,l/k))
    }
  }
  function apron(half,t0,t1) {
    const n=Math.ceil(half*2/.15),m=Math.ceil(Math.abs(t1-t0)/.15)
    for(let i=0;i<=n;i++)for(let j=0;j<=m;j++){
      const p=measure(at(centreX-half+2*half*i/n,t0+(t1-t0)*j/m,0))
      if(!i||i===n)contact.push(p)
    }
  }
  if(entry)apron(halfStep,front,front+.28*steps)
  if(source==='wall'||source==='tap')apron(rear,-front,-front-.33)
  const base=low-.08,floor=high+.105,top=floor+depth
  if(base< -1e5||top+1.5>1e5||floor-base>6)throw new RangeError('Move the basin onto a level terrace.')
  const tone=stoneColors[stone]
  return {x,z,at,edges,ring,base,floor,top,contact,shape,source,entry,stone,tone,
    length,width,depth,fill,rim,L,W,front,rear,centreX,halfStep,steps}
}

const centreOf=points=>points.reduce((p,q)=>p.add(q),vec(0,0,0)).divideScalar(points.length)
const axisOf=ring=>ring[1].clone().sub(ring[0]).cross(ring[2].clone().sub(ring[0])).normalize()
function wallCourse(m,f,role,section,colour,walkable=false){
  for(const edge of f.edges){
    const cuts=edge.map(radial=>section.map(([d,y])=>f.at(...radial(d),y)))
    const from=centreOf(cuts[0]),to=centreOf(cuts.at(-1))
    const tone=.9+.18*random(m.plan.seed^m.plan.parts.length*9527)
    const part=m.add(role,'stone',colour,{from:xyz(from),to:xyz(to)},batch=>{
      for(const [j,cut] of cuts.entries()){
        if(!j)continue
        const a=cuts[j-1],run=a[0].distanceTo(cut[0])
        for(let k=0;k<section.length;k++){
          const h=(k+1)%section.length
          face(batch,a[k],cut[k],cut[h],a[h],run,a[k].distanceTo(a[h]),tone*(h===0?.68:1))
        }
      }
      batch.cap(cuts[0],from,axisOf(cuts[0]),false,tone*.73)
      batch.cap(cuts.at(-1),to,axisOf(cuts.at(-1)),true,tone*.73)
    })
    if(walkable)for(let i=1;i<cuts.length;i++){
      const a=cuts[i-1],b=cuts[i]
      m.plan.surfaces.push({id:part.id,role:'coping',points:[a[1],b[1],b.at(-2),a.at(-2)].map(p=>xyz(p.clone().setY(f.top))),below:f.top-f.base})
    }
  }
}
function solid(m,role,colour,lo,hi){
  const center=centreOf(hi)
  return m.add(role,'stone',colour,{center:xyz(center)},batch=>{
    batch.cap(hi,center,axisOf([center,hi[0],hi[1]]),true)
    batch.cap(lo,centreOf(lo),axisOf([centreOf(lo),lo[0],lo[1]]),false,.66)
    for(const [i,p] of hi.entries()){
      const j=(i+1)%hi.length
      face(batch,p,hi[j],lo[j],lo[i],p.distanceTo(hi[j]),p.y-lo[i].y,.88)
    }
  })
}

function fittings(m,f) {
  const {at,z,base,floor,top,depth,front,entry,steps,halfStep,centreX:u,rear,source,tone}=f
  const box=(role,cx,cz,l,w,lo,hi,colour=tone)=>{
    const ring=y=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>at(cx+i*l/2,cz+j*w/2,y))
    const part=solid(m,role,colour,ring(lo),ring(hi))
    if(role==='entry-step')m.plan.surfaces.push({id:part.id,role:'step',points:ring(hi).map(xyz),below:hi-lo})
    return part
  }
  if(entry){
    const t=front-.085
    box('entry-step',u,front+.14*steps,halfStep*2,.28*steps,base,floor)
    for(let i=1;i<steps;i++){
      const d=.28*(steps-i)+.085
      box('entry-step',u,t+d/2,halfStep*2,d,floor+depth*(i-1)/steps,floor+depth*i/steps)
    }
    m.plan.connectors.push({id:'entry',position:xyz(at(u,front+.28*steps,floor)),direction:xyz(z),width:halfStep*2})
  }
  if(source==='none')return []
  const pipe=(path,dir,diameter)=>{
    const tip=path.at(-1),bore=diameter*.74
    strand(m,'spout',metal,path,diameter,{material:'metal',sides:m.full?16:9,stripe:false,
      info:{boreDiameter:bore}})
    m.plan.connectors.push({id:'spout',position:xyz(tip),direction:xyz(dir),width:diameter,boreDiameter:bore})
  }
  if(source==='jet'){
    const r=Math.min(.32,f.W*.36,f.L*.36),n=24
    const loop=(radius,y)=>Array.from({length:n},(_,i)=>at(u+Math.cos(tau*i/n)*radius,Math.sin(tau*i/n)*radius,y))
    const foot=loop(r,floor)
    solid(m,'jet-pedestal',tone,foot,loop(r,top+.018))
    solid(m,'jet-cap',tone,loop(r*1.05,top+.018),loop(r*1.05,top+.076))
    pipe([at(u,0,top+.076),at(u,0,top+.21)],up,Math.min(.083,r*.7))
    return [foot.map(xyz)]
  }

  const back=-front-.15
  const y=top+(source==='wall'?.47:.36)
  if(source==='tap'){
    box('tap-base',u,back,.36,.30,base,top)
    box('tap-post',u,back,.305,.275,top,y+.18)
    box('tap-cap',u,back,.37,.325,y+.18,y+.245)
  }else{
    // A continuous crest over a coursed back. Sample the moulding and
    // the heads of the wall stones on the same upright planes.
    const half=rear-.17, span=half*2
    const count=Math.ceil(span/.62)
    const head=y+.085
    const crest=t=>head+.1+.26*Math.exp(-((t/Math.min(.64,half*.64))**2))
    for(const sign of [-1,1]){
      const x=u+sign*(half+.085)
      box('wall-pier',x,back,.17,.3,base,head+.16)
      box('pier-cap',x,back,.17,.33,head+.16,head+.235)
    }
    const courses=Math.max(2,Math.round((head-floor)/.26))
    for(let j=0;j<courses;j++){
      const n=j%2?count+1:count
      for(let i=0;i<n;i++)box('back-stone',u-half+span*(i+.5)/n,back,span/n,.245,
        j?floor+(head-floor)*j/courses:base,floor+(head-floor)*(j+1)/courses)
    }
    const rows=Math.max(20,count*4)
    for(let i=0;i<rows;i++){
      const a=half*(2*i/rows-1), b=half*(2*(i+1)/rows-1)
      const cut=(w,h)=>[a,b,b,a].map((t,j)=>at(u+t,back+(j<2?-w:w),h(t)))
      solid(m,'back-crest',tone,cut(.1225,()=>head),cut(.1225,crest))
      solid(m,'wall-cornice',tone,cut(.147,crest),cut(.147,t=>crest(t)+.072))
    }
    box('spout-stone',u,back+.148,.42,.051,top+.02,head+.052)
  }
  const frontFace=back+(source==='wall'?.1735:.1375)
  const reach=-f.W+Math.min(.26,.65*f.W)
  const collar=at(u,frontFace,y)
  strand(m,'tap-collar',metal,[collar,at(u,frontFace+.048,y)],.147,
    {material:'metal',stripe:false,sides:m.full?20:10})
  const path=[at(u,frontFace+.048,y)]
  for(let i=0;i<=6;i++){
    const a=i*Math.PI/12
    path.push(at(u,reach-.059+.059*Math.sin(a),y-.059+.059*Math.cos(a)))
  }
  path.push(at(u,reach,y-.11))
  pipe(path,up.clone().negate(),.056)
  if(source==='tap'){
    const mount=(reach+frontFace)/2
    strand(m,'tap-stem',metal,[at(u,mount,y+.019),at(u,mount,y+.11)],.025,{material:'metal',stripe:false})
    beam(m,'tap-handle','metal',metal,at(u-.075,mount,y+.105),at(u+.075,mount,y+.105),.022,.025,{bevel:.005})
  }
  return []
}

function area(points){
  const origin=points[0]
  let a=0
  for(const [i,p] of points.entries()){
    const q=points[(i+1)%points.length]
    a+=(p.x-origin.x)*(q.z-origin.z)-(q.x-origin.x)*(p.z-origin.z)
  }
  return Math.abs(a/2)
}
function contains(ring,x,z){
  let inside=false
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const a=ring[i], b=ring[j]
    if((a.z>z)!==(b.z>z) && x<(b.x-a.x)*(z-a.z)/(b.z-a.z)+a.x)inside=!inside
  }
  return inside
}

// Hosts can change the fill without rebuilding a single masonry member.
// The boundary is the actual segmented wet face, including displaced water.
export function createBasinWater(source,fill){
  const b=source?.basin
  if(!b?.outline?.length)throw new TypeError('Supply a basin plan or placement.')
  if(b.up&&Math.abs(b.up.y-1)>1e-10)throw new RangeError('Query water in the upright basin frame.')
  const depth=value(fill,b.fill,0,1,'fill')*b.depth
  const levelY=b.center.y+depth
  const level=ring=>ring.map(p=>({...p,y:levelY}))
  const waterline=depth?level(b.outline):[]
  const holes=depth?b.holes.map(level):[]
  return {waterline,holes,area:b.area,depth,levelY,volume:b.area*depth,
    waterAt:(x,z)=>depth&&contains(waterline,x,z)&&!holes.some(h=>contains(h,x,z))?levelY:null}
}

export function buildBasin(kind,points,options={},heightAt=()=>0){
  const f=survey(points,options,heightAt)
  const {at,base,floor,top,ring,length,width,depth,fill,rim,shape,stone,source,tone}=f
  const plan={kind,anchors:points,length,width,closed:false,parts:[],connectors:[],surfaces:[],
    footings:f.contact.map(p=>({position:xyz(p),embed:p.y-base})),detail:options.detail??'full',seed:options.seed??7}
  const model=new Assembly(plan)
  const wet=ring(0,floor).map(xyz)
  const slab=solid(model,'basin-floor',tone,ring(rim+.085,base),ring(rim+.085,floor))
  plan.surfaces.push({id:slab.id,role:'floor',points:wet,below:floor-base})
  const cap=top-Math.min(.095,depth*.34)
  const courses=Math.ceil((cap-floor)/.25)
  for(let j=0;j<courses;j++){
    const lo=floor+(cap-floor)*j/courses, hi=floor+(cap-floor)*(j+1)/courses
    wallCourse(model,f,'basin-wall',[[0,lo],[0,hi],[rim,hi],[rim,lo]],tone)
  }
  const bevel=model.full?.009:.002
  wallCourse(model,f,'coping',[[0,cap],[0,top-bevel],[bevel,top],[rim+.02-bevel,top],
    [rim+.02,top-bevel],[rim+.02,cap]],tone,true)
  const holes=fittings(model,f)
  const areaM2=area(wet)-holes.reduce((sum,h)=>sum+area(h),0)
  plan.basin={shape,stone,source,center:xyz(at(0,0,floor)),depth,fill,rimWidth:rim,outline:wet,holes,
    area:areaM2,volume:areaM2*depth*fill}
  if(fill)plan.waterline=createBasinWater(plan).waterline
  return model.compile()
}
