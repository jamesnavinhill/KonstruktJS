import * as T from 'three'
import { poolWater } from './pool-water.js'
import { buildStructure } from '../src/index.js'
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

// A cut through the soil keeps the boundaries legible even at a very low angle.
function soil(group,cx,cz,w,d,heightAt,depth,green,plan) {
  const nx=Math.ceil(w*16),nz=Math.ceil(d*16),rand=random(642)
  const geo=new T.PlaneGeometry(w,d,nx,nz).rotateX(-Math.PI/2).translate(cx,0,cz)
  const pos=geo.attributes.position,colors=[],c=new T.Color(),rim=[]
  const a=new T.Color(green?0x54642b:0xe6ddc9),b=new T.Color(green?0x9ca74e:0xf3eddf)
  for(let i=0;i<pos.count;i++) {
    const x=pos.getX(i),z=pos.getZ(i)
    pos.setY(i,heightAt(x,z)-.009)
    c.copy(a).lerp(b,.38+.32*field(x,z)+.30*(rand()-.5))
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
    c.setHex(palette[Math.min(j,palette.length-1)]).multiplyScalar(green?.84+rand()*.27+.08*Math.sin(j*.83):1)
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
  // Two-scale analytic contact beneath the entire soil slice.
  const canvas=document.createElement('canvas')
  canvas.width=384;canvas.height=256
  const ctx=canvas.getContext('2d')
  for(const [blur,opacity] of [[14,.19],[2,.32]]) {
    ctx.filter='blur('+blur+'px)'
    ctx.fillStyle='rgba(36,29,18,'+opacity+')'
    ctx.fillRect(64,43,256,170)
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

function plantGarden(group,cx,cz,w,d,heightAt,recipe,plan) {
  const rand=random(132),placements=new Map(),obj=new T.Object3D()
  const {kind,options:o,points}=recipe
  const half=kind==='deadHedge'?o.width/2+.08:kind==='fascine'?o.diameter/2+.07:
    kind==='steppingLogs'?o.diameter/2+.25:kind==='wall'?o.width/2:kind==='pergola'?o.width/2:
    plan.width?plan.width/2:typeof o.width==='number'?o.width/2:
    ['boardwalk','stairs','paving','stoneStairs','hedge','platform','ramp','hillside','stepping','edging'].includes(kind)?o.width/2:
    ['worm','stake','hybrid'].includes(kind)?.81:.15
  const edge=kind==='pergola'?.02:kind==='stepping'?.035:.12
  const clear=(x,z)=>kind==='wall' && plan.opening && Math.abs(x-cx)<plan.opening.width/2+.1 ||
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
  if(plan.planting){
    const [a,b,,c]=plan.planting.points
    const l=Math.hypot(a.x-b.x,a.z-b.z),depth=Math.hypot(a.x-c.x,a.z-c.z)
    const n=Math.max(1,Math.floor(l/.28)), m=Math.max(1,Math.floor(depth/.28))
    for(let i=0;i<n;i++)for(let j=0;j<m;j++) {
      const t=(i+.5)/n,u=(j+.5)/m
      const x=a.x+t*(b.x-a.x)+u*(c.x-a.x),z=a.z+t*(b.z-a.z)+u*(c.z-a.z)
      if(kind==='planter')plant(i%2?'lavender':'shrubRose',x,z,.76,rand()*6.28,a.y-heightAt(x,z))
      plant(['lavender','oxeyeDaisy','cornflower','bracken'][(i+j*2)%4],x,z,(i+j*2)%4===3?.39:.89+rand()*.28,rand()*6.28,a.y-heightAt(x,z))
    }
  }
  if(kind==='roseArch'){
    const [a,b]=points,angle=Math.atan2(b.z-a.z,b.x-a.x)
    const g=plan.guides[0]
    for(const p of [g.points[0],g.points.at(-1)])plant('climbingRose',p.x,p.z,.72,-angle)
  }
  // A pool is a rectangle, even at the short ends. A capsule around its
  // centreline would leave two bare semicircles in the surrounding turf.
  const clearance=plan.pool?((x,z)=>{
    const [a,b]=points,{length,width,copingWidth}=plan.pool
    const u=(b.x-a.x)/length,v=(b.z-a.z)/length
    const along=Math.abs((x-a.x)*u+(z-a.z)*v-length/2)-length/2
    const across=Math.abs((z-a.z)*u-(x-a.x)*v)-width/2
    return half+Math.max(along,across)-copingWidth
  }):((x,z)=>alongPath(points,x,z))
  const sample=()=>[cx+(rand()-.5)*(w-.055),cz+(rand()-.5)*(d-.055)]
  const lowBorder=['wattle','hurdle','deadHedge','livingWillow','fascine','steppingLogs','ropeRail','boulders','dryStone','polygonal','gabion','hedge','pool','poolCoping','bench','lounge','ladder','climbingNet','sandbox','balanceBeam','slide','table','raisedBed','planter','yardFence','rainBarrel','compostBin','courtWall','wireTrellis','bedEdge'].includes(kind)
  const patches=[]
  if(kind==='pergola'&&points.length===2&&points[0].z===0)for(const p of plan.parts.filter(p=>p.art==='pfosten'))patches.push([p.x,p.z+Math.sign(p.z)*.46])
  for(let i=0;i<65 && patches.length<15;i++) {
    const [x,z]=sample()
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
      if((lowBorder&&pz>cz)||(['edging','bedEdge'].includes(kind)&&pz>cz-.25) || clear(px,pz) || Math.abs(px-cx)>w/2-.12||Math.abs(pz-cz)>d/2-.1||clearance(px,pz)<half+.18)continue
      const name=i<2?'lavender':i<12?'oxeyeDaisy':j%3?'cornflower':'poppy'
      plant(name,px,pz,(.68+rand()*.52)*(back?1.26:1))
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

export function garden(build,recipe,heightAt,green) {
  const group=new T.Group()
  const {bounds,plan}=build
  const centre=bounds.getCenter(new T.Vector3())
  const small=['bench','lounge','table','planter','ladder','climbingNet','rainBarrel','compostBin'].includes(recipe.kind)
  const w=Math.max(bounds.max.x-bounds.min.x+(small?1.12:1.65),small?2.36:3.8)
  const d=Math.max(bounds.max.z-bounds.min.z+(small?1.49:2.06),small?2.1:3.5)
  const groundCorners=[-1,1].flatMap(i=>[-1,1].map(j=>heightAt(centre.x+i*w/2,centre.z+j*d/2)))
  const depth=Math.min(bounds.min.y-.025,Math.min(...groundCorners)-(green?.53:.23))
  if(!plan.pool||green)soil(group,centre.x,centre.z,w,d,heightAt,depth,green,plan)
  if(green && recipe.kind==='wall' && plan.opening?.width>=.65 && recipe.points.length===2 && recipe.points[0].z===recipe.points[1].z) {
    const path=[{x:centre.x,z:centre.z-d/2+.1},{x:centre.x,z:centre.z+d/2-.1}]
    const paving=buildStructure('paving',path,{width:plan.opening.width*.8,slabLength:.58,rows:2},heightAt)
    for (const mesh of [...paving.group.children]) group.add(mesh)
  }
  if(green && recipe.kind==='pergola' && recipe.points.length===2) {
    const paving=buildStructure('paving',recipe.points,{width:recipe.options.width*.71,slabLength:.68,rows:3},heightAt)
    for (const mesh of [...paving.group.children]) group.add(mesh)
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
  if(green && plan.pool) {
    water=poolWater(build)
    group.add(water.mesh)
  } else if(green && plan.waterline) {
    const poly=new T.Shape(plan.waterline.map(p=>new T.Vector2(p.x,-p.z)))
    const water=new T.ShapeGeometry(poly).rotateX(-Math.PI/2)
    water.translate(0,plan.waterline[0].y,0)
    add(group,water,new T.MeshStandardMaterial({color:0x5ca7a6,roughness:.21}))
  }
  if(green)plantGarden(group,centre.x,centre.z,w,d,heightAt,recipe,plan)
  const box=new T.Box3(new T.Vector3(centre.x-w/2,depth,centre.z-d/2),new T.Vector3(centre.x+w/2,bounds.max.y,centre.z+d/2))
  return {group,box,water,dispose(){
    group.removeFromParent()
    for (const m of group.children) {
      if(m.isInstancedMesh)m.dispose()
      else { m.geometry.dispose();m.material.map?.dispose();m.material.dispose() }
    }
  }}
}
