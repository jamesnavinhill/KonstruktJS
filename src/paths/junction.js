import { Assembly, vec, xyz } from '../crossings/geometry.js'
import { bands, course, readProfile, roadEnd } from './road.js'
import { face } from './strip.js'

const sides=[-1,1]
const lerp=(a,b,t)=>a+(b-a)*t

// Survey a level pad with a crowned main street and one perpendicular arm.
// Work in a right-handed frame even when the branch is on the other side.
function survey(points,o,ground) {
  const [a,b]=points, length=Math.hypot(b.x-a.x,b.z-a.z), L=length/2
  if(points.length!==2||length<5-1e-7||length>24+1e-7)
    throw new RangeError('Set two street ends between 5 and 24 m apart.')
  const {side='right',branchProfile='path',branchLength=3,cornerRadius=.75}=o
  if(!['left','right'].includes(side))throw new RangeError('Choose left or right for the branch.')
  if(!['path','country'].includes(branchProfile))throw new RangeError('Choose a path or country branch.')
  if(!Number.isFinite(cornerRadius)||cornerRadius<.15||cornerRadius>3)
    throw new RangeError('Choose a cornerRadius between 0.15 and 3 m.')
  if(!Number.isFinite(branchLength)||branchLength<1||branchLength>12)
    throw new RangeError('Choose a branchLength between 1 and 12 m from the street edge.')
  const main=readProfile({...o,profile:'street'})
  const branch=readProfile({profile:branchProfile,width:o.branchWidth??1.8,
    crossfall:o.branchCrossfall??main.crossfall,shoulderWidth:o.branchShoulderWidth??.15})
  const sign=side==='right'?1:-1
  const forward=vec((b.x-a.x)/length,0,(b.z-a.z)/length)
  const X=forward.clone().multiplyScalar(sign), Z=vec(-X.z,0,X.x)
  const center=vec((a.x+b.x)/2,0,(a.z+b.z)/2)
  const at=(s,t,y)=>center.clone().addScaledVector(X,s).addScaledVector(Z,t).setY(y)
  const A=main.width/2,B=branch.width/2,D=(main.overallWidth-main.width)/2
  // The radius is measured on the land side of the return. Every strip
  // retains a positive inner radius all the way around the two corners.
  const R=cornerRadius+D, C=B+R, V=A+R, E=A+branchLength
  if(C>L-.10+1e-7)throw new RangeError('Lengthen the street to leave straight kerbs beyond the returns.')
  if(E<V+.25-1e-7||branch.shoulderWidth<=0||B+branch.shoulderWidth>=L-.05)
    throw new RangeError('Leave room for the returning kerbs and a shoulder on the branch.')
  const blend=V+Math.min(.62,(E-V)*.72)
  const low=Math.max(.09*main.gutterWidth,.04*main.shoulderWidth,.04*branch.shoulderWidth)
  let high=-Infinity, bottom=Infinity
  function section(t,w) {
    const n=Math.ceil(w*2/.18)
    for(let i=0;i<=n;i++){
      const p=at(lerp(-w,w,i/n),t,0), y=ground(p.x,p.z)
      high=Math.max(high,y)
      bottom=Math.min(bottom,y)
    }
  }
  // Restrict the survey to the pad. A bank behind a round corner must
  // not lift the road. Sample the gutters and shoulder breaks explicitly.
  for(const [a,b] of [[-A-D,-A],[-A,A],[A,A+D],[A+D,V],[V,blend],[blend,E]]){
    const n=Math.ceil((b-a)/.16)
    for(let i=0;i<=n;i++){
      const t=lerp(a,b,i/n)
      let w=L
      if(t>A+D+1e-8&&t<V)w=C-Math.sqrt(Math.max(0,cornerRadius**2-(V-t)**2))
      if(t>=V)w=B+lerp(D,branch.shoulderWidth,Math.min(1,(t-V)/(blend-V)))
      section(t,w)
    }
  }
  const minimum=high+A*main.crossfall+low+.028
  const level=o.levelY===undefined?minimum:o.levelY
  if(!Number.isFinite(level)||level<minimum-1e-7||level+main.kerbHeight>1e5)
    throw new RangeError('The junction level conflicts with the terrain or local elevation limits.')
  const edge=level-A*main.crossfall, tip=edge+B*branch.crossfall
  const base=Math.min(bottom-.045,edge-low-.16)
  if(base< -1e5 || Math.max(level,tip)-base>30)
    throw new RangeError('Junction fill outside local limits. Move the crossing onto a bank.')
  return {side,sign,main,branch,branchLength,cornerRadius,forward,X,Z,at,length,
    A,B,C,D,E,L,R,V,blend,level,edge,tip,base}
}

// Fill the space between the straight lane edges and a quarter-circle
// return. The very same fan triangles drive rendering and floor queries.
function flare(model,pivot,arc,base,color,side) {
  const curve=arc.map(row=>row.center)
  if(side>0)curve.reverse()
  const outline=[pivot,...curve]
  const triangles=curve.slice(1).map((b,i)=>[pivot,curve[i],b])
  const part=model.add('carriageway','stone',color,{from:xyz(curve[0]),to:xyz(curve.at(-1)),side},batch=>{
    const foot=p=>p.clone().setY(base)
    const cap=(p,sign)=>batch.vertex(p,vec(0,sign,0),p.x-pivot.x,p.z-pivot.z,sign>0?1:.64)
    for(const [a,b,c] of triangles){
      batch.indices.push(cap(a,1),cap(b,1),cap(c,1),cap(foot(a),-1),cap(foot(c),-1),cap(foot(b),-1))
    }
    for(const [i,p] of outline.entries()){
      const q=outline[(i+1)%outline.length]
      face(batch,q,p,foot(p),foot(q),p.distanceTo(q),p.y-base,.82)
    }
  })
  for(const tri of triangles)model.plan.surfaces.push({id:part.id,role:'carriageway',points:tri.map(xyz),below:pivot.y-base})
}

function emit(model,strip,rows,level) {
  const split=['kerb','gutter'].includes(strip.role)
  for(let i=0;i<rows.length-1;){
    const next=split?i+1:rows.length-1
    course(model,strip,rows.slice(i,next+1),model.plan.parts.length,level)
    i=next
  }
}

// Keep the street profile around the bend, then feather the gutter depth,
// kerb rise and total strip width into the gravel shoulder. Never lay a
// second lane or a hidden kerb across the opening.
function returnAt(model,f,side,near,color) {
  const {at,X,Z,A,B,C,D,L,R,V,blend,edge,base,main,branch}=f
  const shoulder=branch.shoulderWidth
  const n=Math.max(4,Math.ceil(R*Math.PI/(model.full?.38:.77)))
  const arc=Array.from({length:n+1},(_,i)=>{
    const angle=Math.PI*i/(2*n)
    const u=i===n?1:Math.sin(angle),v=i===n?0:Math.cos(angle)
    return {center:at(side*(C-R*u),V-R*v,edge),across:X.clone().multiplyScalar(side*u).addScaledVector(Z,v),taper:0}
  })
  flare(model,at(side*B,A,edge),arc,base,color,side)
  const count=Math.ceil((L-C)/main.blockLength)
  const straight=Array.from({length:count},(_,i)=>({
    center:at(side*lerp(L,C,i/count),A,edge),across:Z,taper:0
  }))
  const rows=[...straight,...arc,{center:at(side*B,blend,edge),
    across:X.clone().multiplyScalar(side*shoulder/D),taper:1}]
  if(side>0)rows.reverse()
  let s=0
  for(const [i,row] of rows.entries()){
    if(i)s+=row.center.distanceTo(rows[i-1].center)
    Object.assign(row,{s,base,cut:true})
  }
  for(const band of near){
    const section=band.section.map(([x,h])=>[x-A,h+A*main.crossfall])
    emit(model,{...band,section,side},rows,(r,d,h)=>edge+lerp(h,-.04*shoulder*d/D,r.taper))
  }
}

export function buildJunction(kind,points,options={},heightAt=()=>0,site) {
  const f=survey(points,options,heightAt)
  const {at,X,Z,forward,sign,A,B,C,L,V,blend,E,base,level,edge,tip,length,main,branch}=f
  const plan={kind,anchors:points,closed:false,length,width:main.width,detail:options.detail??'full',
    seed:options.seed??7,parts:[],surfaces:[],connectors:[
      roadEnd(main,'start',at(-sign*L,0,level),forward.clone().negate()),
      roadEnd(main,'end',at(sign*L,0,level),forward),
      roadEnd(branch,'branch',at(0,E,tip),Z)
    ],junction:{center:xyz(at(0,0,level)),branchOrigin:xyz(at(0,A,edge)),branchCrown:xyz(at(0,V,tip)),
      side:f.side,branchLength:f.branchLength,cornerRadius:f.cornerRadius,
      streetWidth:main.overallWidth,branchWidth:branch.overallWidth}}
  const model=new Assembly(plan)
  const through=bands(main),spur=bands(branch)
  const row=(s,center,across)=>({s,center,across,cut:true,base})
  const stations=[-L,-C,-B,0,B,C,L]
  const lane=stations.map(x=>row(x+L,at(x,0,level),Z))
  emit(model,through[0],lane)
  const count=Math.ceil(length/main.blockLength)
  const far=Array.from({length:count+1},(_,i)=>row(length*i/count,at(length*i/count-L,0,level),Z))
  for(const band of through.filter(b=>b.side===-1))emit(model,band,far)

  const across=X.clone().negate()
  const path=[A,V,blend,E].map(t=>row(t-A,at(0,t,t===A?edge:tip),across))
  emit(model,spur[0],path,(r,d,h)=>r.s===0?edge:tip+h)
  for(const band of spur.slice(1))emit(model,band,path.slice(2))
  const near=through.filter(b=>b.side===1)
  for(const side of sides)returnAt(model,f,side,near,spur[0].color)
  for(const mesh of site?.meshes??[])for(const {points} of plan.surfaces){
    if(mesh.lift(points,{above:main.headroom})>0)
      throw new RangeError('Rock intersects the junction or its headroom. Move the crossing or raise the pad.')
  }
  return model.compile()
}
