import * as T from 'three'
import { random } from './garden.js'

const {smoothstep:smooth,clamp}=T.MathUtils
export const waterY=-.095
export const creek=z=>.82*Math.sin(z*.39)+.31*Math.sin(z*.8)+.05*Math.sin(z*1.65)
export const radius=z=>1.48+.18*Math.sin(z*.67-.82)+.095*Math.cos(z*1.3)+.052*Math.sin(z*3.13)
export const bank=(x,z)=>Math.abs(x-creek(z))-radius(z)
export function ground(x,z){
  const edge=bank(x,z),r=Math.hypot(x,z)
  const rough=.065*Math.sin(x*1.04+z*.13)*Math.sin(z*1.29)+.052*Math.sin(z*1.08+x*.5)
  const field=.23+smooth(Math.abs(z),1.22,3.8)*rough*(1-smooth(Math.abs(x),5.5,8))+
    (.86+.67*Math.sin(x*.45+z*.31))*smooth(r,14.4,22)
  const bed=-.533+.032*Math.sin(5.1*x+.49*z)+.045*Math.sin(z*3.16)
  return T.MathUtils.lerp(bed,field,smooth(edge,-.84,.85))
}

// A single trail field drives the gravel, wildflower setbacks and walking corridors.
const paths=[
  [.91,[[-15,0],[-8,0],[-3,0],[3,0],[10,0],[14,0]]],
  [.68,[[-12.6,0],[-12.6,-4.8],[-11,-6.1],[-6.3,-5.7],[-4.2,-4.45],[-3.72,-2.36],[-3.65,0]]],
  [.72,[[4.05,0],[4.05,-2.6],[5.4,-3.65],[8,-4.4],[10.9,-4.04],[12.32,-2.9],[13.93,-2.32],[14,0]]],
  [.65,[[7.9,0],[7.85,3.1],[8.6,5.51],[8.6,8.48],[10.35,10.3],[13.45,9.5],[14,0]]],
  [.62,[[-12.6,0],[-12.6,3.6],[-10,5.8],[-7.5,6.42],[-4.6,5.78],[-3.7,3.7],[-3.7,0]]]
]
const segments=paths.flatMap(([r,line])=>line.slice(1).map(([x,z],i)=>{
  const [a,b]=line[i],dx=x-a,dz=z-b
  return {r,a,b,dx,dz,den:dx*dx+dz*dz}
}))
export function trail(x,z){
  let d=50
  for(const s of segments) {
    const xx=x-s.a,zz=z-s.b
    const t=clamp((xx*s.dx+zz*s.dz)/s.den,0,1)
    const a=xx-t*s.dx,b=zz-t*s.dz
    d=Math.min(d,Math.sqrt(a*a+b*b)-s.r)
  }
  return d
}
function grain(rand){
  const size=256,p=new Uint8Array(size*size*4)
  for(let i=0;i<size*size;i++){
    const x=i%size/size*6.283,y=i/size/size*6.283
    const value=181+12*Math.sin(x*2+Math.cos(y*5))*Math.cos(y*3+x)+10*Math.sin(x*23+y*19)+68*rand()
    p.set([value,value,value,255],i*4)
  }
  const map=new T.DataTexture(p,size,size)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.repeat.set(28,28)
  map.generateMipmaps=true
  map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter
  map.anisotropy=4;map.needsUpdate=true
  return map
}
export function valley(scene) {
  const rand=random(721),g=new T.PlaneGeometry(61,61,340,330).rotateX(-Math.PI/2)
  const {position:p}=g.attributes,colors=[]
  const a=new T.Color(0x53652e),b=new T.Color(0x96a044),brown=new T.Color(0x786040),
    sand=new T.Color(0xd0b783),peat=new T.Color(0x444c3b),mulch=new T.Color(0xab8256)
  const c=new T.Color()
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=p.getZ(i),h=ground(x,z),d=trail(x,z)
    const f=Math.sin(x*2+Math.cos(z*4))*.45+Math.cos(z*4+x*1.6)*.25+Math.sin(z*1.7+x*5)*.24
    const clearing=Math.hypot((x-8.5)*.72,(z+6.85)*1.12)
    p.setY(i,h)
    c.copy(a).lerp(b,.52+f*.23).lerp(mulch,1-smooth(clearing+.25*f,3.14,3.76))
    c.lerp(sand,1-smooth(d+f*.104,-.132,.119))
    c.lerp(brown,1-smooth(h,-.05,.17)).lerp(peat,1-smooth(h,-.52,-.12))
    c.multiplyScalar((.85+rand()*.28)*(1-.46*smooth(Math.hypot(x,z),11,23)))
    colors.push(c.r,c.g,c.b)
  }
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.computeVertexNormals();g.computeBoundingSphere()
  const map=grain(rand)
  const land=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,roughness:.98,map,bumpMap:map,bumpScale:.011}))
  land.name='Sculpted riverbank'
  land.receiveShadow=true
  scene.add(land)

  const poses=[],obj=new T.Object3D()
  function pebble(x,z,size,w,flat=1){
    const y=ground(x,z)
    obj.position.set(x,y+.05*size,z)
    obj.rotation.set((rand()-.5)*.32,rand()*6.28,rand()*.27)
    obj.scale.set(size*w,size*flat,size)
    obj.updateMatrix()
    const shade=rand()*.69+.51
    poses.push([obj.matrix.clone(),new T.Color(y<.08?0x847968:0xbba983).multiplyScalar(shade)])
  }
  for(let i=0;i<980;i++){
    const z=(rand()-.5)*32,x=creek(z)+(rand()>.5?1:-1)*(radius(z)+rand()*.98-.62)
    const size=.032+.25*rand()**3
    pebble(x,z,size,.72+rand()*.52,.44+.5*rand())
  }
  for(let i=0;i<1600;i++){
    const s=segments[Math.floor(rand()*segments.length)]
    const t=rand(),x=s.a+t*s.dx+rand()*1.23-.61,z=s.b+t*s.dz+rand()*1.23-.61
    if(bank(x,z)>.63&&trail(x,z)<.06)pebble(x,z,.009+.028*rand(),.56+rand(),.29)
  }
  const pebbles=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),new T.MeshStandardMaterial({flatShading:true,roughness:.91}),poses.length)
  poses.forEach(([m,t],i)=>{pebbles.setMatrixAt(i,m);pebbles.setColorAt(i,t)})
  pebbles.name='River gravel';pebbles.receiveShadow=pebbles.castShadow=true
  scene.add(pebbles)
}
