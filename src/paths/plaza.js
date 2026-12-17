import { Assembly, tau, vec, xyz } from '../crossings/geometry.js'
import { sett } from './setts.js'

function dimensions(points,o){
  const [a,b]=points, length=Math.hypot(b.x-a.x,b.z-a.z)
  if(points.length!==2||length<2-1e-7||length>16+1e-7)
    throw new RangeError('Set two end centres 2 to 16 m apart for the plaza.')
  function value(key,fallback,min,max){
    const v=o[key]??fallback
    if(!Number.isFinite(v)||v<min||v>max)throw new RangeError('Choose '+key+' between '+min+' and '+max+'.')
    return v
  }
  const {shape='rectangle',pattern='diamonds'}=o
  if(!['rectangle','corner','island','triangle','grate'].includes(shape))
    throw new RangeError('Choose a rectangle, corner, island, triangle or grate.')
  if(!['diamonds','chevron','medallion','bond'].includes(pattern))
    throw new RangeError('Choose diamonds, chevron, medallion or bond.')
  const width=value('width',4,2,16), size=value('settSize',.16,.09,.55)
  const opening=value('openingRatio',.44,.22,.62)
  const axis=vec(b.x-a.x,0,b.z-a.z).normalize(),side=vec(-axis.z,0,axis.x)
  const center=vec((a.x+b.x)/2,0,(a.z+b.z)/2)
  const at=(x,z)=>center.clone().addScaledVector(axis,x).addScaledVector(side,z)
  return {length,width,center,axis,side,size,opening,shape,pattern,at,
    clearance:value('clearance',.035,.012,.2),headroom:value('headroom',1.9,0,12)}
}

const sand=0xe0cba3, slate=0x5d7073, copper=0xb36a45, clay=0xaa785a, blue=0x496b8c
function mosaic(i,j,n,m,pattern){
  const x=i-(n-1)/2,z=j-(m-1)/2
  const d=Math.min(i,j,n-1-i,m-1-j)
  const period=Math.max(3,Math.round(Math.min(m,n)/4))
  const wave=x=>Math.abs(x-Math.round(x/(2*period))*2*period)
  if(d===0)return pattern==='bond'?0x94775f:slate
  if(d===1&&Math.min(m,n)>11)return sand
  if(pattern==='bond')return 0xb69b7d
  if(pattern==='chevron'){
    const band=Math.round(z+wave(x)+period*4)%(2*period)
    return band===0?blue:band===1?sand:band===period?slate:band===period+1?0xd39b5e:clay
  }
  if(pattern==='medallion'){
    const r=Math.hypot(x,z), a=Math.atan2(z,x)
    const petal=Math.round(r-period*(.92+.40*Math.cos(8*a)))
    const ring=Math.round(r-period*1.65)
    if(r<period*.32)return sand
    if(ring===0||petal===0)return sand
    if(ring===1||petal===1)return slate
    if(petal<0)return blue
    return (Math.abs(x)+Math.abs(z))%8===0?0xc68a50:copper
  }
  const v=Math.floor(wave(x)+wave(z))
  return v===period?slate:v===period-1?sand:v<=1?blue:v>=2*period-1?copper:0xc39971
}

// A return removes a complete block of cells. Both runs share the inside
// corner stone. Ornament is part of the bond, so no decal covers a joint.
function rectangle(f,add) {
  const {length:L,width:W,shape,pattern,size}=f
  const n=Math.max(7,Math.min(96,Math.round(L/size)))
  const m=Math.max(7,Math.min(96,Math.round(W/size)))
  const cutX=Math.round(n*.61), cutZ=Math.round(m*.58)
  const corner=shape==='corner'
  const at=(i,j)=>[L*(i/n-.5),W*(j/m-.5)]
  const outline=[at(0,0),at(n,0),...(corner?[at(n,cutZ),at(cutX,cutZ),at(cutX,m)]:[at(n,m)]),at(0,m)]
  for(let j=0;j<m;j++) {
    const end=corner&&j>=cutZ?cutX:n
    const outer=j===0||j===m-1
    for(let i=0;i<end;){
      const notch=corner&&j===cutZ-1&&i>=cutX-1
      const rim=outer||notch||!i||i===end-1
      const stop=corner&&j===cutZ-1&&i<cutX-1?cutX-1:end-1
      const double=pattern==='bond'&&!rim&&i+1<stop&&(i>1||j%2===0)
      const k=i+(double?2:1)
      const c=rim?0xcfbfa3:mosaic(i-1,j-1,n-2,m-2,pattern)
      add(rim?'border-sett':'mosaic-sett',[at(i,j),at(k,j),at(k,j+1),at(i,j+1)],c)
      i=k
    }
  }
  return {outline,hole:[]}
}

// The same radial cuts run all the way from rim to rim. A rounded
// triangle uses a third harmonic; the two end centres stay fixed.
function island(f,add){
  const {length:L,width:W,opening,size}=f
  const tri=f.shape==='triangle'
  const n=12*Math.max(4,Math.min(28,Math.round(Math.PI*(L+W)/2/size/12)))
  const steps=Math.max(3,Math.round(Math.min(L,W)*.5*(1-opening)/size))
  const at=(i,r)=>{
    const a=tau*(i%n)/n, s=tri?(1+.105*Math.sin(a*3))/1.055:1
    return [L/2*Math.cos(a)*r*s,W/2*Math.sin(a)*r*s]
  }
  const outline=[],hole=[]
  for(let i=0;i<n;i++){
    hole.push(at(i,opening));outline.push(at(i,1))
    for(let j=0;j<steps;j++){
      const lo=opening+(1-opening)*j/steps, hi=opening+(1-opening)*(j+1)/steps
      const rim=j===0||j===steps-1
      const ribbon=j===1||j===steps-2
      add(rim?'border-sett':'mosaic-sett',[at(i,lo),at(i,hi),at(i+1,hi),at(i+1,lo)],
        rim?0xd8c6a9:ribbon?0x867261:0xb8a489,rim?.042:0)
    }
  }
  return {outline,hole}
}

// Fan the brick surround from a circular iron frame to a rectangular
// border. The diagonal seam always meets a corner of both rectangles.
// Spokes have real open slots on both sides of the middle hoop.
function grille(f,add){
  const {length:L,width:W,opening,size}=f
  const X=L/2,Z=W/2, R=Math.min(X,Z)*.71
  const rim=Math.min(.18,R*.17), inner=R*opening, t=Math.min(.048,R*.06)
  const n=8*Math.max(4,Math.min(18,Math.round(tau*R/.105/8)))
  const radial=(i,r)=>{
    const a=(i%n)/n*tau
    return [Math.cos(a)*r,Math.sin(a)*r]
  }
  const rect=(i,r)=>{
    const [x,z]=radial(i,1),d=Math.max(Math.abs(x),Math.abs(z))
    return [x/d*(X-r),z/d*(Z-r)]
  }
  const blend=(a,b,u)=>a.map((v,k)=>v*(1-u)+b[k]*u)
  const surround=(i,u)=>blend(radial(i,R),rect(i,rim),u)
  const rows=Math.max(2,Math.min(24,Math.round((Math.min(X,Z)-rim-R)/size)+1))
  const hole=[]
  const mid=(inner+R)/2
  for(let i=0;i<n;i++){
    const j=i+1
    add('border-sett',[rect(i,rim),rect(i,0),rect(j,0),rect(j,rim)],0xc9bba5)
    for(let k=0;k<rows;k++){
      const a=k/rows,b=(k+1)/rows
      add('mosaic-sett',[surround(i,a),surround(i,b),surround(j,b),surround(j,a)],k?0xb67e59:0xd9c3a0)
    }
    const bar=(role,a,b,u,v)=>add(role,[radial(u,a),radial(u,b),radial(v,b),radial(v,a)],0x47534b,.004,'metal')
    for(const [a,b] of [[inner,inner+t],[mid-t*.42,mid+t*.42],[R-t,R]])bar('grate-ring',a,b,i,j)
    for(const [a,b] of [[inner+t,mid-t*.42],[mid+t*.42,R-t]]){
      // A spoke shares the exact two chords of the adjacent hoops.
      const lerp=(r,u)=>blend(radial(i,r),radial(j,r),u)
      const w=i%(n/4)===0?.34:.17
      add('grate-spoke',[lerp(a,.5-w),lerp(b,.5-w),lerp(b,.5+w),lerp(a,.5+w)],0x47534b,.004,'metal')
    }
    hole.push(radial(i,inner))
  }
  return {outline:[[-X,-Z],[X,-Z],[X,Z],[-X,Z]],hole}
}

// Fit one plane through the bearing points. Then survey only the laid
// cells. A rise within an open bed must never lift the surrounding path.
function survey(f,cells,ground,level){
  const at=([x,z])=>f.at(x,z), y=p=>ground(p.x,p.z)
  const {length:L,width:W}=f
  const dx=level===undefined?(y(at([L/2,0]))-y(at([-L/2,0])))/L:0
  const dz=level===undefined?(y(at([0,W/2]))-y(at([0,-W/2])))/W:0
  const grade=([x,z])=>x*dx+z*dz
  if(Math.hypot(dx,dz)>.5)throw new RangeError('Choose a gentler grade for the plaza.')
  let low=Infinity,high=-Infinity
  for(const {foot} of cells){
    const [a,b,c,d]=foot
    const n=Math.ceil(Math.max(Math.hypot(a[0]-b[0],a[1]-b[1]),Math.hypot(c[0]-d[0],c[1]-d[1]))/.17)
    const m=Math.ceil(Math.max(Math.hypot(a[0]-d[0],a[1]-d[1]),Math.hypot(c[0]-b[0],c[1]-b[1]))/.17)
    for(let i=0;i<=n;i++)for(let j=0;j<=m;j++){
      const u=i/n,v=j/m
      const p=a.map((t,k)=>(t*(1-u)+b[k]*u)*(1-v)+(d[k]*(1-u)+c[k]*u)*v)
      const h=y(at(p))-grade(p)
      low=Math.min(low,h);high=Math.max(high,h)
    }
  }
  const base=level===undefined?high+f.clearance:level
  if(!Number.isFinite(base)||base<high+.009||base-low>12||Math.abs(base)>1e5)
    throw new RangeError('Choose a plaza elevation above all paving supports and within 12 m of the site.')
  const point=(p,h=0)=>at(p).setY(grade(p)+base+h)
  return {point,depth:Math.max(.115,base-low+.05)}
}

export function buildPlaza(kind,points,o={},heightAt=()=>0,site){
  const f=dimensions(points,o), cells=[]
  const add=(role,foot,color,lift=0,material='stone')=>cells.push({role,foot,color,lift,material})
  const {shape,pattern,width,length,axis}=f
  const make=shape==='grate'?grille:shape==='triangle'||shape==='island'?island:rectangle
  const {outline,hole}=make(f,add)
  const {point,depth}=survey(f,cells,heightAt,o.levelY)
  const world=p=>xyz(point(p))
  const plan={kind,anchors:points,length,width,seed:o.seed??19,detail:o.detail??'full',closed:false,
    parts:[],connectors:[],surfaces:[],plaza:{shape,pattern:make===rectangle?pattern:null,
      center:world([0,0]),outline:outline.map(world),hole:hole.map(world)}}
  const model=new Assembly(plan)
  for(const {role,foot,color,lift,material} of cells){
    const iron=material==='metal'
    const top=foot.map(p=>point(p,lift))
    for(const mesh of site?.meshes??[])if(mesh.lift(top,{above:f.headroom})>0)
      throw new RangeError('A rock intersects the paving or its headroom.')
    sett(model,role,material,color,top,iron?.067:depth+lift,iron?.002:role==='border-sett'?.009:.004,
      iron?'tree-grate':'slab')
  }
  for(const sign of [-1,1]){
    const p=shape==='triangle'?outline[sign<0?outline.length/2:0]:[sign*length/2,0]
    plan.connectors.push({id:sign<0?'start':'end',position:xyz(point(p,make===island?.042:0)),
      direction:xyz(axis.clone().multiplyScalar(sign)),width:make===island?Math.min(.6,width/3):width})
  }
  return model.compile()
}
