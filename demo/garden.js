import * as T from 'three'
import { poolWater } from './pool-water.js'
import { bridgeGround } from './catalog.js'
import { buildStructure, createRillWater, createDrainCut } from '../src/index.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

export const plantModels = new Map()
const grass = new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.95})
export async function loadPlants() {
  const {scene} = await new GLTFLoader().loadAsync(new URL('./plants.glb',import.meta.url).href)
  scene.traverse(m=>{ if (m.isMesh) plantModels.set(m.name,m.geometry) })
}
export function random(seed) {
  return ()=>((seed = Math.imul(seed,1664525)+1013904223 >>> 0) / 4294967296)
}

function field(x,z) {
  return Math.sin(x*2+Math.cos(z*4))*.45+Math.cos(z*4+x*1.6)*.25+Math.sin(z*1.7+x*5)*.24
}

function add(group,geometry,material) {
  const obj=new T.Mesh(geometry,material)
  obj.receiveShadow=true
  group.add(obj)
  return obj
}

// Use the actual post polygon. This also follows an edited, non-circular pen.
function pen(plan) {
  return plan.kind==='yardFence' && plan.closed && plan.settings?.style==='paddock'
}
function inside(ring,x,z) {
  let yes=false, a=ring.at(-1)
  for(const b of ring) {
    if((a.z>z)!==(b.z>z) && x<(b.x-a.x)*(z-a.z)/(b.z-a.z)+a.x)yes=!yes
    a=b
  }
  return yes
}

// A cut through the soil keeps the boundaries legible even at a very low angle.
function soil(group,cx,cz,w,d,heightAt,depth,green,plan,shore,studio) {
  const cut=plan.drain||plan.streetDetails?.inlets.length
  const density=plan.pool?16:Math.min(cut?48:shore?28:16,Math.sqrt(84000/(w*d)),(cut?640:420)/Math.max(w,d))
  const nx=Math.ceil(w*density),nz=Math.ceil(d*density),rand=random(642)
  const arena=green&&pen(plan),sand=new T.Color(0xc0a37c)
  const verge=green&&plan.drain&&plan.drain.sections.map(s=>s.center)
  const geo=new T.PlaneGeometry(w,d,nx,nz).rotateX(-Math.PI/2).translate(cx,0,cz)
  const pos=geo.attributes.position,colors=[],c=new T.Color(),rim=[]
  const a=new T.Color(green?0x54642b:0xe6ddc9),b=new T.Color(green?0x9ca74e:0xf3eddf)
  for(let i=0;i<pos.count;i++) {
    const x=pos.getX(i),z=pos.getZ(i)
    pos.setY(i,heightAt(x,z)-.009)
    c.copy(a).lerp(b,.38+.32*field(x,z)+.30*(rand()-.5))
    if(shore && shore.clear(x,z))c.lerp(sand,.76)
    if(green&&plan.plaza?.beds?.some(b=>inside(b.outline,x,z)))
      c.setHex(0x654730).multiplyScalar(.86+.27*field(x,z)+.18*rand())
    if(verge){
      const strip=alongPath(verge,x,z)-plan.width/2
      c.lerp(sand,T.MathUtils.smoothstep(.43-strip,.01,.13)).multiplyScalar(.96+.12*(rand()-.5))
    }
    if(arena&&inside(plan.posts,x,z))c.copy(sand).multiplyScalar(.96+.085*field(x,z)+.13*(rand()-.5))
    colors.push(c.r,c.g,c.b)
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  // Excavate in the basin frame, so the lawn cannot cover the stairs when
  // a rotated or sloping site passes through the water level. The boundary
  // of the cut stays entirely inside the thickness of the shell wall.
  if(plan.pool){
    const [a,b]=plan.waterline,{length,width}=plan.pool
    const u=(b.x-a.x)/length,v=(b.z-a.z)/length,indices=[]
    const keep=(i,j,k)=>{
      const x=(pos.getX(i)+pos.getX(j)+pos.getX(k))/3-a.x
      const z=(pos.getZ(i)+pos.getZ(j)+pos.getZ(k))/3-a.z
      return Math.abs(x*u+z*v-length/2)>length/2+.083 || Math.abs(z*u-x*v-width/2)>width/2+.083
    }
    const ids=geo.index.array
    for(let i=0;i<ids.length;i+=3)if(keep(ids[i],ids[i+1],ids[i+2]))indices.push(ids[i],ids[i+1],ids[i+2])
    geo.setIndex(indices)
  }
  geo.computeVertexNormals()
  add(group,geo,new T.MeshStandardMaterial({vertexColors:true,roughness:1}))
  for(let i=0;i<nx;i++)rim.push(i)
  for(let i=0;i<nz;i++)rim.push(i*(nx+1)+nx)
  for(let i=nx;i>0;i--)rim.push(nz*(nx+1)+i)
  for(let i=nz;i>0;i--)rim.push(i*(nx+1))
  if(shore&&green)streamSurface(group,pos,rim,nx,nz,shore)
  const wall=[],tones=[],indices=[]
  const levels=green?[0,.035,.073,.11,.15,.19,.24,.31,.40,.48]:[0,.045]
  const extra=Math.max(...rim.map(i=>pos.getY(i)))-depth
  if(green)for(let y=.56;y<extra-.02;y+=.085)levels.push(y)
  levels.push(Infinity)
  const palette=green?[0x697427,0x646226,0x4d4024,0x463321,0x5c412a,0x664a32,0x725336,0x866344,0x896748,0x9a7958,0x886647]:[0xe9e1d1,0xd1c2a8,0xb6a48a]
  const count=rim.length
  for (const [j,level] of levels.entries()) for (let i=0;i<count;i++) {
    const k=rim[i],x=pos.getX(k),z=pos.getZ(k),y=pos.getY(k)
    const variation=green&&j&&Number.isFinite(level) ? Math.min(.01,.012*field(x,z)+.009*(rand()-.5)):0
    wall.push(x,Number.isFinite(level)?Math.max(depth,y-level+variation):depth,z)
    const layer=shore&&shore.water(x,z)>y?j+3:j
    c.setHex(palette[Math.min(layer,palette.length-1)]).multiplyScalar(green?.84+rand()*.27+.08*Math.sin(j*.83):1)
    tones.push(c.r,c.g,c.b)
    const p=j*count+i,q=j*count+(i+1)%count
    if(j)indices.push(p-count,q-count,p,q-count,q,p)
  }
  const edge=new T.BufferGeometry()
  edge.setAttribute('position',new T.Float32BufferAttribute(wall,3))
  edge.setAttribute('color',new T.Float32BufferAttribute(tones,3))
  edge.setIndex(indices)
  edge.computeVertexNormals()
  add(group,edge,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:1}))
  // One contact shadow for the entire soil slice.
  const canvas=document.createElement('canvas')
  canvas.width=384;canvas.height=256
  const ctx=canvas.getContext('2d')
  const layers=studio?[[20,.58,14],[7,.69,4],[2,.78,0]]:[[14,.19,0],[2,.32,0]]
  for(const [blur,opacity,shift] of layers) {
    ctx.filter='blur('+blur+'px)'
    ctx.fillStyle=(studio?'rgba(0,0,0,':'rgba(36,29,18,')+opacity+')'
    ctx.fillRect(64+shift,43-shift*.45,256,170)
  }
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  add(group,new T.PlaneGeometry(w*1.5,d*1.5).rotateX(-Math.PI/2).translate(cx,depth-.008,cz),
    new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}))
}

function alongPath(path,x,z) {
  let best=Infinity
  for(let i=1;i<path.length;i++) {
    const a=path[i-1],b=path[i],dx=b.x-a.x,dz=b.z-a.z
    const t=T.MathUtils.clamp(((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz||1),0,1)
    best=Math.min(best,(x-a.x-t*dx)**2+(z-a.z-t*dz)**2)
  }
  return Math.sqrt(best)
}

// Use the sockets to orient the two verges. The clearance around a
// return follows its land-side radius, including on a left-hand branch.
function junctionClearance(plan) {
  const {center,streetWidth,branchWidth,cornerRadius:r}=plan.junction
  const [,main,branch]=plan.connectors
  const A=main.width/2,B=branch.width/2,H=streetWidth/2
  if(plan.junction.arms===4){
    const N=main.direction,U=branch.direction
    return (x,z)=>{
      const a=x-center.x,b=z-center.z
      return Math.min(Math.abs(b*N.x-a*N.z)-H,
        Math.abs(b*U.x-a*U.z)-B-Math.max(H-A,branchWidth/2-B)-.65*r-.21)
    }
  }
  if(plan.junction.branchAngle!==90){
    const origin=plan.junction.branchOrigin,n=branch.direction
    const sign=plan.junction.side==='right'?1:-1
    return (x,z)=>{
      const t=sign*((z-center.z)*main.direction.x-(x-center.x)*main.direction.z)
      const d=Math.abs((x-origin.x)*n.z-(z-origin.z)*n.x)
      return t<0?-t-H:Math.min(t-H,d-B-Math.max(H-A,branchWidth/2-B)-.65*r-.21)
    }
  }
  const C=B+r+H-A,V=H+r
  const distance=(x,z,d)=>(x-center.x)*d.x+(z-center.z)*d.z
  return (x,z)=>{
    const a=Math.abs(distance(x,z,main.direction)),b=distance(x,z,branch.direction)
    if(b<0)return -b-H
    if(a>=C)return b-H
    if(b>=V)return a-B-Math.max(H-A,branchWidth/2-B)
    return r-Math.hypot(C-a,V-b)
  }
}

// One static host mesh for the jet and its contact ripples. Children of
// the removable water surface also disappear during the masonry sequence.
function showSpout(surface,plan) {
  const port=plan.connectors.find(c=>c.id==='spout')
  if(!port)return
  const {position:p,direction,boreDiameter}=port
  const high=direction.y>0, y=plan.waterline[0].y
  const radius=Math.min(.76,...plan.basin.outline.map(q=>Math.hypot(q.x-p.x,q.z-p.z)*.73))
  const rise=high?Math.min(.62,radius*.65):0
  const speed=Math.sqrt(2*9.81*rise)
  const time=(speed+Math.sqrt(speed*speed+2*9.81*(p.y-y)))/9.81
  const positions=[],indices=[],count=high?7:1
  for(let i=0;i<count;i++){
    const angle=Math.PI*2*i/count, dx=Math.cos(angle),dz=Math.sin(angle)
    const run=high?radius:0
    const at=t=>new T.Vector3(p.x+dx*run*t,p.y+speed*(t*time)-4.905*(t*time)**2,p.z+dz*run*t)
    const path=new T.CatmullRomCurve3(Array.from({length:13},(_,j)=>at(j/12)))
    const tube=new T.TubeGeometry(path,high?22:6,boreDiameter*(high?.14:.31),6,false)
    const end=at(1)
    const r=Math.min(.092,radius*.36)
    const ring=new T.RingGeometry(r*.88,r,24).rotateX(-Math.PI/2).translate(end.x,y+.002,end.z)
    for(const g of [tube,ring]){
      const start=positions.length/3
      positions.push(...g.attributes.position.array)
      for(const k of g.index.array)indices.push(k+start)
      g.dispose()
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const water=new T.Mesh(geo,new T.MeshStandardMaterial({color:0xb9edeb,transparent:true,
    roughness:.19,depthWrite:false,opacity:.78}))
  water.renderOrder=1
  surface.add(water)
}

function circleClearance(plan){
  const {center,outerRadius,islandRadius,overallWidth,island}=plan.roundabout
  const verge=(overallWidth-plan.width)/2
  return (x,z)=>{
    const r=Math.hypot(x-center.x,z-center.z)
    if(island==='open'&&r<islandRadius)return islandRadius-.18-r
    let d=r-outerRadius-verge-.2
    for(const {direction:u} of plan.connectors){
      const a=x-center.x,b=z-center.z
      if(a*u.x+b*u.z>0)d=Math.min(d,Math.abs(a*u.z-b*u.x)-overallWidth/2-.23)
    }
    return d
  }
}

function plantGarden(group,cx,cz,w,d,heightAt,recipe,plan,shore) {
  const rand=random(132),placements=new Map(),obj=new T.Object3D()
  const {kind,options:o,points}=recipe
  const half=plan.junction||plan.roundabout?0:kind==='deadHedge'?o.width/2+.08:kind==='fascine'?o.diameter/2+.07:
    kind==='steppingLogs'?o.diameter/2+.25:kind==='wall'?o.width/2:kind==='pergola'?o.width/2:
    plan.road?(plan.road.safetyWidth??plan.road.overallWidth)/2:plan.width?plan.width/2:typeof o.width==='number'?o.width/2:
    ['boardwalk','stairs','paving','stoneStairs','hedge','platform','ramp','hillside','stepping','edging'].includes(kind)?o.width/2:
    ['worm','stake','hybrid'].includes(kind)?.81:.15
  const edge=kind==='pergola'?.02:kind==='stepping'?.035:plan.drain?.42:.12
  const arena=pen(plan)
  const entrance=plan.closed?null:plan.opening??plan.gates?.find(g=>g.leaves)
  const clear=(x,z)=>shore?.clear(x,z) || arena&&inside(plan.posts,x,z) || entrance && Math.abs((x-entrance.position.x)*entrance.direction.z-(z-entrance.position.z)*entrance.direction.x)<entrance.width/2+.12 ||
    plan.vault&&plan.vault.passages.some(p=>Math.abs((x-p.center.x)*plan.vault.xAxis.x+(z-p.center.z)*plan.vault.xAxis.z)<p.clearSpan/2+.33) ||
    plan.gazebo&&alongPath([plan.gazebo.center,plan.gazebo.entrance.threshold],x,z)<plan.gazebo.entrance.landing.width/2+.24 ||
    plan.basin&&alongPath(points,x,z)<half+(z>cz&&o.entry?.28*Math.ceil((o.depth+.1)/.18):.48) ||
    kind==='picket' && o.gate && Math.abs(x-cx)<o.gateWidth/2+.2
  function plant(name,x,z,scale,angle=rand()*Math.PI*2,lift=0) {
    if(!plantModels.has(name))return
    if(!placements.has(name))placements.set(name,[])
    obj.position.set(x,heightAt(x,z)-.013+lift,z)
    obj.rotation.y=angle
    obj.scale.setScalar(scale)
    obj.updateMatrix()
    placements.get(name).push(obj.matrix.clone())
  }
  const beds=plan.bond?plan.surfaces.filter(s=>s.role==='planting'):plan.planting?[plan.planting]:[]
  for(const bed of beds){
    const [a,b,,c]=bed.points
    const l=Math.hypot(a.x-b.x,a.z-b.z),depth=Math.hypot(a.x-c.x,a.z-c.z)
    const n=Math.max(1,Math.floor(l/.28)), m=Math.max(1,Math.floor(depth/.28))
    for(let i=0;i<n;i++)for(let j=0;j<m;j++) {
      const t=(i+.5)/n,u=(j+.5)/m
      const x=a.x+t*(b.x-a.x)+u*(c.x-a.x),z=a.z+t*(b.z-a.z)+u*(c.z-a.z)
      if(kind==='planter')plant(i%2?'lavender':'shrubRose',x,z,.76,rand()*6.28,a.y-heightAt(x,z))
      const species=beds.length>1?bed.cell%4:(i+j*2)%4
      plant(['lavender','oxeyeDaisy','cornflower','bracken'][species],x,z,species===3?.39:.89+rand()*.28,rand()*6.28,a.y-heightAt(x,z))
    }
  }
  if(kind==='roseArch'){
    const [a,b]=points,angle=Math.atan2(b.z-a.z,b.x-a.x)
    const g=plan.guides[0]
    for(const p of [g.points[0],g.points.at(-1)])plant('climbingRose',p.x,p.z,.72,-angle)
  }
  // A pool is a rectangle, even at the short ends. A capsule around its
  // centreline would leave two bare semicircles in the surrounding turf.
  const centreline=(plan.road??plan.drain)?.sections.map(row=>row.center)??points
  const clearance=plan.gazebo?((x,z)=>Math.hypot(x-plan.gazebo.center.x,z-plan.gazebo.center.z)-plan.gazebo.radius+half-.38):plan.labyrinth?((x,z)=>Math.hypot(x-plan.labyrinth.center.x,z-plan.labyrinth.center.z)-plan.labyrinth.outerRadius+half):plan.radialSteps?((x,z)=>Math.hypot(x-plan.radialSteps.center.x,z-plan.radialSteps.center.z)-plan.radialSteps.entryRadius+half):plan.roundabout?circleClearance(plan):plan.junction?junctionClearance(plan):plan.rotunda?((x,z)=>Math.hypot(x-plan.rotunda.center.x,z-plan.rotunda.center.z)-plan.rotunda.outerRadius+half):plan.pool?((x,z)=>{
    const [a,b]=points,{length,width,copingWidth}=plan.pool
    const u=(b.x-a.x)/length,v=(b.z-a.z)/length
    const along=Math.abs((x-a.x)*u+(z-a.z)*v-length/2)-length/2
    const across=Math.abs((z-a.z)*u-(x-a.x)*v)-width/2
    return half+Math.max(along,across)-copingWidth
  }):((x,z)=>alongPath(centreline,x,z))
  const sample=()=>[cx+(rand()-.5)*(w-.055),cz+(rand()-.5)*(d-.055)]
  const lowBorder=!!plan.stonePath||!!plan.vault||!!plan.bond||!!plan.labyrinth||!!plan.gazebo||!!plan.plaza||!!plan.shelter||!!plan.playFrame||!!plan.radialSteps||!!plan.greenhouse||!!plan.timberBridge||!!plan.basin||!!plan.roundabout||!!plan.driveway||!!plan.junction||!!plan.culvert||!!plan.drain||!!plan.road||!!plan.arch||['shoreRamp','rotunda','wattle','hurdle','deadHedge','livingWillow','fascine','steppingLogs','ropeRail','boulders','dryStone','polygonal','gabion','hedge','pool','poolCoping','bench','lounge','ladder','climbingNet','sandbox','balanceBeam','slide','table','raisedBed','planter','yardFence','rainBarrel','compostBin','courtWall','arcade','vineyardWall','gardenPortal','balustrade','estateFence','terraceRail','wireTrellis','bedEdge'].includes(kind)
  const patches=[]
  if(kind==='pergola'&&points.length===2&&points[0].z===0)for(const p of plan.parts.filter(p=>p.art==='pfosten'))patches.push([p.x,p.z+Math.sign(p.z)*.46])
  for(let i=0;i<65 && patches.length<15;i++) {
    const [x,z]=sample()
    if(plan.drain&&clearance(x,z)<half+.82)continue
    if((lowBorder&&z>cz-.1)||(['edging','bedEdge'].includes(kind)&&z>cz-.4) || clear(x,z) || clearance(x,z)<half+.38 || Math.abs(z-cz)>d/2-.28 || Math.abs(x-cx)>w/2-.35)continue
    patches.push([x,z])
  }
  const count=Math.min(6200,Math.floor(w*d*94))
  for(let i=0;i<count;i++) {
    const [x,z]=sample(), distance=clearance(x,z)
    if(['edging','bedEdge'].includes(kind)&&z>cz-.27&&distance>half+.03){plant('lawn',x,z,.44+rand()*.32);continue}
    if(distance<half+edge && (kind!=='pergola'||distance<half*.78))continue
    if(clear(x,z))continue
    const vigour=.77+field(x,z)*.4+rand()*.48
    plant('lawn',x,z,vigour*(lowBorder&&z>cz?.84:1.56))
    if((!lowBorder||z<cz)&&i%4===0&&distance>half+.17&&vigour>.91)plant('meadow',x,z,vigour*.64)
  }
  for(const [j,[x,z]] of patches.entries()) {
    const back=z<cz
    if(back||j%3===0)plant(j%2?'bracken':'shrubRose',x,z,j%2?.49:.9)
    for(let i=0;i<18;i++) {
      const px=x+(rand()-.5)*1.3,pz=z+(rand()-.5)*.85
      if(plan.drain&&clearance(px,pz)<half+.54)continue
      if((lowBorder&&pz>cz)||(['edging','bedEdge'].includes(kind)&&pz>cz-.25) || clear(px,pz) || Math.abs(px-cx)>w/2-.12||Math.abs(pz-cz)>d/2-.1||clearance(px,pz)<half+.18)continue
      const name=i<2?'lavender':i<12?'oxeyeDaisy':j%3?'cornflower':'poppy'
      plant(name,px,pz,(.68+rand()*.52)*(back?1.26:1))
    }
  }
  if(kind==='gardenPortal'||kind==='vineyardWall') {
    // Add small clusters on the public-facing side. Keep the entrance, sill
    // and buttress toes clear. All vegetation belongs to the removable lot.
    for(const segment of plan.sections) {
      const samples=segment[plan.side].samples
      for(const f of [.22,.76]) {
        const i=Math.round((samples.length-1)*f)
        if(i<1||i>=samples.length-1)continue
        const a=samples[i-1],b=samples[i+1],q=samples[i]
        const angle=Math.atan2(b.z-a.z,b.x-a.x)
        const sign=plan.side==='right'?1:-1
        const offset=plan.buttresses.length?.37:.16
        const x=q.x-sign*Math.sin(angle)*offset,z=q.z+sign*Math.cos(angle)*offset
        if(clear(x,z)||Math.abs(x-cx)>w/2-.29||Math.abs(z-cz)>d/2-.24)continue
        if(entrance && Math.hypot(x-entrance.position.x,z-entrance.position.z)<entrance.width/2+.63)continue
        plant(f<.5?'bracken':'lavender',x,z,f<.5?.6:1.04)
        if(kind==='gardenPortal' && f<.5 && segment.index===0)
          plant('climbingRose',x,z,Math.min(.99,o.height*.31),-angle)
        for(let j=0;j<5;j++) {
          const s=.54*(rand()-.5)
          plant(j%2?'cornflower':'oxeyeDaisy',x+s*Math.cos(angle),z+s*Math.sin(angle),.58+rand()*.32)
        }
      }
    }
  }
  if(kind==='pergola' && points.length===2 && o.trellis!=='none' && Math.abs(recipe.slope)<3) {
    const angle=Math.atan2(points[1].z-points[0].z,points[1].x-points[0].x)
    const posts=plan.parts.filter(p=>p.art==='pfosten')
    const left=o.trellis!=='right'
    const side=posts.filter(p=>((p.z-points[0].z)*Math.cos(angle)-(p.x-points[0].x)*Math.sin(angle)<0)===left)
    for(const [j,p] of side.entries()) {
      if(j%2||j===side.length-1)continue
      const offset=left?.125:-.125
      plant('climbingRose',p.x-Math.sin(angle)*offset,p.z+Math.cos(angle)*offset,o.height*.37,-angle)
    }
  }
  for (const [name,poses] of placements) {
    const mesh=new T.InstancedMesh(plantModels.get(name),grass,poses.length)
    poses.forEach((p,i)=>mesh.setMatrixAt(i,p))
    mesh.receiveShadow=true
    mesh.castShadow=name!=='lawn'
    mesh.name=name
    group.add(mesh)
  }
}

// The cut bank and the stream are removable scenery. Both use the same
// survey as the timbers, including a reversed shoreline and edited bends.
function bankSite(plan,heightAt) {
  const edge=plan.guides.find(g=>g.id==='copingEdge').points
  const side=plan.profile.waterSide==='right'?1:-1
  const segments=edge.slice(1).map((b,i)=>{
    const a=edge[i],dx=b.x-a.x,dz=b.z-a.z,l=Math.hypot(dx,dz)
    return {a,u:dx/l,v:dz/l,l}
  })
  const distance=(x,z)=>{
    let best=Infinity,d=0,overhang=0
    for (const {a,u,v,l} of segments) {
      const dx=x-a.x,dz=z-a.z,t=dx*u+dz*v,cross=dz*u-dx*v
      const end=Math.max(0,-t,t-l),r2=cross*cross+end*end
      if(r2<best){best=r2;d=cross*side;overhang=end}
    }
    // Let the exposed soil slope into the water past the last pile.
    // Between the piles the vertical cut sits inside the lagging.
    return {d,apron:Math.max(0,overhang-.035)}
  }
  const top=plan.profile.height
  return {
    soil:(x,z)=>{
      const {d,apron}=distance(x,z)
      return heightAt(x,z)+(top-.105)*T.MathUtils.smoothstep(-d,-.005-apron*.65,.015+apron*.32)
    },
    water:(x,z)=>heightAt(x,z)+Math.min(.38,top*.31),
    clear:(x,z)=>distance(x,z).d>-.32
  }
}

function culvertSite(plan,heightAt) {
  const {sections,clearHeight,wingLength,deckLine}=plan.culvert
  const first=sections[0],last=sections.at(-1),u=first.across
  const cx=(deckLine[0].x+deckLine[1].x)/2,cz=(deckLine[0].z+deckLine[1].z)/2
  const lateral=(x,z)=>(z-cz)*u.x-(x-cx)*u.z
  const along=(x,z)=>(x-cx)*u.x+(z-cz)*u.z
  const mouth=lateral(last.center.x,last.center.z)
  const shear=along(last.center.x,last.center.z)/mouth
  const level=t=>T.MathUtils.lerp(first.invert.y,last.invert.y,(t+mouth)/(2*mouth))
  const gap=sections[1].width/2
  const margin=(x,z)=>{
    const t=lateral(x,z)
    const f=wingLength?T.MathUtils.clamp((Math.abs(t)-mouth+wingLength)/wingLength,0,1):0
    return Math.abs(along(x,z)-shear*t)-T.MathUtils.lerp(gap,last.width/2,f)
  }
  const soil=(x,z)=>{
    const t=lateral(x,z),d=margin(x,z),q=T.MathUtils.smoothstep(Math.abs(t)-mouth+wingLength,0,.65)
    const fade=T.MathUtils.smoothstep(d,.07,.155+.84*q)
    return T.MathUtils.lerp(level(t)-.16,heightAt(x,z),fade)
  }
  return {
    soil,
    water:(x,z)=>Math.min(level(lateral(x,z))+Math.min(.24,.28*clearHeight),heightAt(x,z)-.1),
    clear:(x,z)=>margin(x,z)<.68
  }
}

// Continue the paired channels to the soil section. The gate's actual plane
// separates the two water levels, even after rotating the transverse line.
function sluiceSite(vault,heightAt) {
  const {center,xAxis,zAxis,span,width,floorY,gates}=vault
  const depth=(x,z)=>(x-center.x)*zAxis.x+(z-center.z)*zAxis.z
  const margin=(x,z)=>Math.abs((x-center.x)*xAxis.x+(z-center.z)*xAxis.z)-span/2
  const head=.34, gate=gates[0]
  // Two passages feed one downstream pool. This illustrative level is
  // separate from the host's water simulation or collision queries.
  const opening=channels=>gates.reduce((sum,g,i)=>
    sum+Math.min(1,(channels?.[i].value??g.lift)/head),0)/gates.length
  return {
    opening,
    soil(x,z){
      const bank=T.MathUtils.smoothstep(Math.abs(depth(x,z))-width/2,-.2,.23)
      const blend=T.MathUtils.smoothstep(margin(x,z),-.28+.29*bank,.03+.36*bank)
      return T.MathUtils.lerp(floorY-.08,Math.max(floorY+head+.09,heightAt(x,z)),blend)
    },
    water(x,z,lift=opening()){
      const t=depth(x,z),tail=.12+.22*lift
      const level=T.MathUtils.lerp(head,tail,T.MathUtils.smoothstep(t,gate.z,gate.z+.075))
      return floorY+level
    },
    clear:(x,z)=>margin(x,z)<.57
  }
}

function streamSurface(group,soil,rim,nx,nz,shore) {
  const geometry=new T.PlaneGeometry(1,1,nx,nz)
  const p=geometry.attributes.position, high=shore.opening?p.clone():null
  for(let i=0;i<p.count;i++){
    const x=soil.getX(i),z=soil.getZ(i)
    const ripple=.006*Math.sin(29*z+4*field(x,z))+.003*Math.cos(21*x+9*z)
    p.setXYZ(i,x,shore.water(x,z,0)+ripple,z)
    if(high)high.setXYZ(i,x,shore.water(x,z,1)+ripple,z)
  }
  geometry.computeVertexNormals()
  // The host interpolates two surveyed water levels. No mesh, normals or
  // typed arrays need rebuilding while the shutters are travelling.
  if(high){
    const upper=new T.BufferGeometry().setAttribute('position',high).setIndex(geometry.index)
    upper.computeVertexNormals()
    geometry.morphAttributes.position=[high]
    geometry.morphAttributes.normal=[upper.attributes.normal]
  }
  const sheet=add(group,geometry,new T.MeshStandardMaterial({color:0x518781,roughness:.24}))
  const panels=[],raised=[],colors=[],faces=[]
  const shallow=new T.Color(0x488881),deep=new T.Color(0x224d47)
  for(const [j,i] of rim.entries()){
    const k=rim[(j+1)%rim.length],a=panels.length/3
    const wet=high??p
    if(wet.getY(i)<=soil.getY(i)&&wet.getY(k)<=soil.getY(k))continue
    // Close the visible cut at the intersections with the surveyed banks.
    // A dry edge collapses to zero height until the tailwater reaches it.
    function cut(attr,out){
      const start=attr.getY(i)-soil.getY(i),end=attr.getY(k)-soil.getY(k)
      const t=start===end?0:T.MathUtils.clamp(start/(start-end),0,1)
      for(const f of [start>0?0:t,end>0?1:t]){
        const at=(data,axis)=>T.MathUtils.lerp(data[axis](i),data[axis](k),f)
        const x=at(attr,'getX'),z=at(attr,'getZ'),floor=at(soil,'getY')
        out.push(x,Math.max(floor,at(attr,'getY')),z,x,floor,z)
      }
    }
    cut(p,panels)
    if(high)cut(high,raised)
    colors.push(...shallow,...deep,...shallow,...deep)
    if(wet.getY(i)>soil.getY(i))faces.push(a,a+2,a+1)
    if(wet.getY(k)>soil.getY(k))faces.push(a+2,a+3,a+1)
  }
  const section=new T.BufferGeometry()
  section.setAttribute('position',new T.Float32BufferAttribute(panels,3))
  section.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  section.setIndex(faces)
  if(high)section.morphAttributes.position=[new T.Float32BufferAttribute(raised,3)]
  const edge=add(group,section,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}))
  if(high){
    shore.setGates=channels=>{
      const t=shore.opening(channels)
      sheet.morphTargetInfluences[0]=edge.morphTargetInfluences[0]=t
    }
    shore.setGates()
  }
}

export function garden(build,recipe,heightAt,green,studio=false) {
  const group=new T.Group()
  const {bounds,plan}=build
  const centre=bounds.getCenter(new T.Vector3())
  const small=['bench','lounge','table','planter','ladder','climbingNet','rainBarrel','compostBin'].includes(recipe.kind)
  const w=Math.max(bounds.max.x-bounds.min.x+(small?1.12:1.65),small?2.36:3.8)
  const d=Math.max(bounds.max.z-bounds.min.z+(small?1.49:2.06),small?2.1:3.5)
  const groundCorners=[-1,1].flatMap(i=>[-1,1].map(j=>heightAt(centre.x+i*w/2,centre.z+j*d/2)))
  const stream=plan.timberBridge?bridgeGround(recipe.points,recipe.slope):null
  const depth=Math.min(bounds.min.y-(plan.culvert?.31:.025),Math.min(...groundCorners)-(green?.53:.23),
    stream?Math.min(...plan.timberBridge.deckLine.map(p=>stream.soil(p.x,p.z)))-.26:Infinity)
  // Keep the edge triangles of the lawn inside the drain cheeks.
  const shore=stream??(green&&plan.vault?.mode==='sluice'?sluiceSite(plan.vault,heightAt):plan.culvert?culvertSite(plan,heightAt):green&&plan.kind==='revetment'?bankSite(plan,heightAt):null)
  const lawn=plan.drain?createDrainCut({drain:{...plan.drain,width:(plan.drain.width+plan.drain.clearWidth)/2}},heightAt):
    plan.streetDetails?.inlets.length?createDrainCut(plan,heightAt):shore?.soil??heightAt
  if(!plan.pool||green)soil(group,centre.x,centre.z,w,d,lawn,depth,green,plan,shore,studio)
  const gate=plan.opening??plan.gates?.find(g=>g.leaves)
  if(green && !plan.closed && gate?.width>=.65) {
    // Clip the garden path with its full width to the edges of the soil block.
    // The local threshold and its normal also work on bent and rotated walls.
    const {position:p,direction:n}=gate
    const width=Math.min(3.8,gate.width*.89)
    const reach=sign=>{
      const along=(x,c,dir,depth,border)=>Math.abs(dir)<1e-8?Infinity:
        (depth/2-border-.07-Math.sign(dir)*sign*(x-c))/Math.abs(dir)
      return Math.min(along(p.x,centre.x,n.x,w,Math.abs(n.z)*width/2),along(p.z,centre.z,n.z,d,Math.abs(n.x)*width/2))
    }
    const a=reach(-1),b=reach(1)
    if(a>.26&&b>.26&&a+b<100) {
      const path=[-a,b].map(t=>({x:p.x+t*n.x,z:p.z+t*n.z}))
      const paving=buildStructure('paving',path,{width,slabLength:.51,rows:Math.max(2,Math.round(width/.46))},heightAt)
      for (const mesh of [...paving.group.children]) group.add(mesh)
    }
  }
  if(green && recipe.kind==='pergola' && recipe.points.length===2) {
    const paving=buildStructure('paving',recipe.points,{width:recipe.options.width*.71,slabLength:.68,rows:3},heightAt)
    for (const mesh of [...paving.group.children]) group.add(mesh)
  }
  if(green&&recipe.kind==='shadeSail'&&plan.wallAnchors?.length){
    const [a,b]=recipe.points,angle=Math.atan2(b.z-a.z,b.x-a.x)
    const p=plan.wallAnchors[0],q=plan.wallAnchors.at(-1),d=p.direction
    const h=bounds.max.y-depth+.28
    const wall=add(group,new T.BoxGeometry(Math.hypot(b.x-a.x,b.z-a.z)+.6,h,.18),new T.MeshStandardMaterial({color:0xc2b09a}))
    wall.rotation.y=-angle
    wall.position.set((p.position.x+q.position.x)/2+d.x*.09,depth+h/2,(p.position.z+q.position.z)/2+d.z*.09)
  }
  if(green && recipe.kind==='wireTrellis' && recipe.options.mount==='wall' && recipe.points.length===2){
    const [a,b]=recipe.points,angle=Math.atan2(b.z-a.z,b.x-a.x)
    const length=Math.hypot(b.x-a.x,b.z-a.z),height=bounds.max.y-depth+.23
    const sign=recipe.options.side==='right'?1:-1
    const wall=add(group,new T.BoxGeometry(length+.34,height,.18),new T.MeshStandardMaterial({color:0xb0957b}))
    wall.rotation.y=-angle
    wall.position.set((a.x+b.x)/2+sign*.09*Math.sin(angle),depth+height/2,(a.z+b.z)/2-sign*.09*Math.cos(angle))
  }
  let water
  let surface
  if(green&&plan.stonePath?.waterDepth){
    const sheet=createRillWater(plan)
    const geometry=new T.BufferGeometry()
    geometry.setAttribute('position',new T.Float32BufferAttribute(sheet.positions,3))
    geometry.setIndex(new T.BufferAttribute(sheet.indices,1))
    geometry.computeVertexNormals()
    surface=add(group,geometry,new T.MeshStandardMaterial({color:0x438f96,roughness:.22,transparent:true,opacity:.63,depthWrite:false}))
  } else if(green && plan.pool) {
    water=poolWater(build)
    surface=water.mesh
    group.add(surface)
  } else if(green && plan.waterline && !plan.barrel) {
    const poly=new T.Shape(plan.waterline.map(p=>new T.Vector2(p.x,-p.z)))
    for(const hole of plan.basin?.holes??[])poly.holes.push(new T.Path(hole.map(p=>new T.Vector2(p.x,-p.z))))
    const water=new T.ShapeGeometry(poly).rotateX(-Math.PI/2)
    water.translate(0,plan.waterline[0].y,0)
    surface=add(group,water,new T.MeshStandardMaterial({color:0x5ca7a6,roughness:.21,
      ...(plan.basin?{transparent:true,opacity:.64,depthWrite:false}:{})}))
    if(plan.basin)showSpout(surface,plan)
  }
  if(green)plantGarden(group,centre.x,centre.z,w,d,shore?.soil??heightAt,recipe,plan,shore)
  const box=new T.Box3(new T.Vector3(centre.x-w/2,depth,centre.z-d/2),new T.Vector3(centre.x+w/2,bounds.max.y,centre.z+d/2))
  if(plan.basin&&surface)box.expandByObject(surface)
  return {group,box,groundTop:Math.max(...groundCorners),water,surface,setGates:shore?.setGates,dispose(){
    group.removeFromParent()
    if(plan.basin&&surface)for(const m of surface.children){m.geometry.dispose();m.material.dispose()}
    for (const m of group.children) {
      if(m.isInstancedMesh)m.dispose()
      else { m.geometry.dispose();m.material.map?.dispose();m.material.dispose() }
    }
  }}
}
