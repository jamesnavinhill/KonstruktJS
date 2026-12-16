import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { grove } from './grove.js'
import { random,loadPlants,plantModels } from './garden.js'
import { bed, shore } from './gorge-river.js'
import { jetty } from './gorge-site.js'
import { buildStructure } from '../src/index.js'

const {smoothstep,clamp}=T.MathUtils
const c=new T.Color()
const line=jetty.slice(1).map((b,i)=>({a:jetty[i],x:b.x-jetty[i].x,z:b.z-jetty[i].z}))
function lane(x,z) {
  let best=Math.hypot(Math.max(0,x+11.35),z-5.7)
  for(const s of line) {
    const u=x-s.a.x,v=z-s.a.z,t=clamp((s.x*u+s.z*v)/(s.x*s.x+s.z*s.z),0,1)
    best=Math.min(best,Math.hypot(u-t*s.x,v-t*s.z))
  }
  return best
}

// A periodic multi-scale grain. All three projections sample the same stone
// in metres. Broad bedding is independent of the triangulation of the cliff.
function grit(){
  const rand=random(8245),size=256,n=size*size,bytes=new Uint8Array(4*n)
  const field=Float32Array.from({length:n},rand)
  function noise(x,z,period){
    const i=Math.floor(x),j=Math.floor(z),a=x-i,b=z-j
    const tap=(u,v)=>field[(u%period)+size*(v%period)]
    return (tap(i,j)*(1-a)+tap(i+1,j)*a)*(1-b)+(tap(i,j+1)*(1-a)+tap(i+1,j+1)*a)*b
  }
  for(let i=0;i<n;i++){
    const u=(i%size)/size,v=Math.floor(i/size)/size
    const f=scale=>noise(u*scale,v*scale,scale)
    const h=f(4)*.26+f(12)*.23+f(32)*.17+f(91)*.12+rand()*.22
    const l=clamp(34+h*288-48*smoothstep(rand(),.95,1),12,255)
    bytes.set([l,l,l,255],4*i)
  }
  const map=new T.DataTexture(bytes,size,size)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.generateMipmaps=true
  map.anisotropy=4
  map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter
  map.needsUpdate=true
  return map
}
function sandstone(map) {
  const material=new T.MeshStandardMaterial({roughness:.92})
  material.name='Elbe sandstone'
  material.customProgramCacheKey=()=>'sandstone-v1'
  material.onBeforeCompile=shader=>{
    shader.uniforms.grain={value:map}
    const vary='varying vec3 sitePos; varying vec3 face;\n'
    shader.vertexShader=vary+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n sitePos=position; face=normal;')
    shader.fragmentShader=vary+'uniform sampler2D grain;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 n=normalize(face);
      vec3 w=pow(abs(n),vec3(4.));
      w/=dot(w,vec3(1.));
      vec3 p=sitePos;
      float grainA=dot(w,vec3(texture2D(grain,p.zy*.56).r,texture2D(grain,p.xz*.56).r,texture2D(grain,p.xy*.56).r));
      float warp=texture2D(grain,p.xz*.073).r;
      float bedding=p.y+.049*p.z-.028*p.x+.21*warp+.055*grainA+.078*sin(p.x*1.1+p.z*.48);
      float stratum=texture2D(grain,vec2(.047*(p.x+p.z),bedding*.205)).r;
      float joint=1.-smoothstep(.0,.115+fwidth(bedding)*1.6,abs(fract(bedding*1.17+.28*stratum)-.5));
      float rise=sin(21.*bedding+3.*stratum);
      vec3 ochre=mix(vec3(.20,.117,.072),vec3(.69,.49,.30),smoothstep(.26,1.,stratum));
      float moss=smoothstep(.22,.96,n.y*.72+warp*.63+grainA*.4-.48);
      vec3 base=mix(ochre,vec3(.15,.193,.054)*(.52+warp),moss);
      float streak=.19*joint*(1.-smoothstep(.08,.26,fwidth(bedding)))+.049*rise;
      diffuseColor.rgb=base*(.32+grainA*.96-streak)*(.74+.26*smoothstep(-.65,.33,n.y));
    `).replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      vec2 grad=clamp(vec2(dFdx(grainA-streak),dFdy(grainA-streak)),vec2(-.18),vec2(.18));
      normal=normalize(normal+vec3(grad*.54,0.));
    `)
  }
  return material
}
function earth(map){
  const g=new T.PlaneGeometry(2,2,340,330).rotateX(-Math.PI/2)
  const p=g.attributes.position,colors=[],rand=random(188)
  const green=new T.Color(0x707934),moss=new T.Color(0x384d24),soil=new T.Color(0x76513a)
  const gravel=new T.Color(0xdbbb87),silt=new T.Color(0x776b50)
  const expand=x=>x*(14+38*x**4)
  for(let i=0;i<p.count;i++){
    const x=expand(p.getX(i)),z=expand(p.getZ(i)),y=bed(x,z)
    const shade=Math.sin(x*.81+Math.cos(z*2.7))*.28+.21*Math.sin(1.5*z+x*.34)+.18*Math.cos(4*x-1.6*z)
    const d=lane(x,z)+.13*shade
    c.copy(moss).lerp(green,clamp(.65+shade,0,1))
      .lerp(soil,1-smoothstep(y+.25*shade,.11,.73))
      .lerp(gravel,1-smoothstep(y,.02,.28))
      .lerp(silt,1-smoothstep(y,-2.2,-.18))
      .lerp(gravel,1-smoothstep(d,.6,1.02)).multiplyScalar(.9+rand()*.31)
    colors.push(c.r,c.g,c.b)
    p.setXYZ(i,x,y,z)
    g.attributes.uv.setXY(i,x*.78,z*.78)
  }
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.computeVertexNormals()
  const soilMesh=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,
    map,bumpMap:map,bumpScale:.023,roughness:.94}))
  soilMesh.receiveShadow=true
  return soilMesh
}

function backdrop(scene){
  // The river turns out of view behind the distant wooded saddles.
  const g=new T.PlaneGeometry(2*Math.PI,1,160,1)
  const pos=g.attributes.position
  for(let layer=0;layer<3;layer++){
    const geo=g.clone()
    const colors=[]
    for(let i=0;i<pos.count;i++){
      const a=pos.getX(i),r=29+layer*11
      const h=7+4.8*layer+Math.sin(7*a+layer*.8)*3.2+Math.cos(16*a+layer)*1.42+.4*Math.sin(a*43)
      const upper=pos.getY(i)>.1
      geo.attributes.position.setXYZ(i,Math.sin(a)*r,upper?h:-4,Math.cos(a)*r)
      c.set(upper?0x47695a:0x829079)
      colors.push(c.r,c.g,c.b)
    }
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    scene.add(new T.Mesh(geo,new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true})))
  }
  g.dispose()
}

export function landscape(scene,banks) {
  const map=grit(), stone=sandstone(map)
  const rocks=banks.map(geo=>{
    const mesh=new T.Mesh(geo,stone)
    mesh.castShadow=mesh.receiveShadow=true
    return mesh
  })
  const floor=earth(map),world=new T.Group()
  world.add(floor,...rocks)
  // Repeat the geology upstream, well beyond the three walking routes.
  const bluff=new T.Mesh(banks[0],stone)
  bluff.position.set(17.74,-1.23,-20.4)
  bluff.scale.set(1.05,1.6,.95)
  bluff.rotation.y=.27
  bluff.receiveShadow=true
  world.add(bluff)
  const lines=[
    [[-4.9,-2.36],[-4.7,-1.47],[-5.65,-.08],[-5.4,1.29]],
    [[4.39,-1.54],[5.3,-.48],[5.2,.27],[6.02,1.05],[6.11,1.9]],
    [[6.92,6.53],[6.43,7.77],[5.87,8.55]],
    [[-6.02,7.31],[-5.99,8.83],[-6.17,10.89]]]
  for(const [i,line] of lines.entries()) {
    const stones=buildStructure('boulders',line.map(([x,z])=>({x,z})),{
      width:i<2?1.18:.86,height:i<2?.83:.44,geology:'sandstone',
      spacing:i<2?1.04:.75,sizeVariation:.96,seed:3+i*37},bed)
    world.add(stones.group)
  }
  scene.add(world)
  backdrop(scene)
  return {world,rocks}
}

export async function woodland(scene,site) {
  const {ground}=site
  const pack=new GLTFLoader().loadAsync(new URL('./brook.glb',import.meta.url).href)
  const [brook]=await Promise.all([pack,loadPlants()])
  brook.scene.traverse(m=>{if(m.isMesh)plantModels.set(m.name,m.geometry)})
  grove(scene,ground,[[-10.6,-7.2,.92],[-8.21,-8.6,.59],[10.07,-2.25,.78],[11.65,-7.2,1.14],
    [8.44,-6.73,.46],[-13.3,1.31,1.13],[12.15,7.88,.8],[-11.55,9.1,.95],
    [-7.91,-12.1,.94],[9.83,-13.6,1.17],[-14,-13.74,1.24],[14,-14,1.52]],(x,z)=>bed(x,z)>.1)
  const rand=random(861),obj=new T.Object3D(),groups=new Map()
  function plant(name,x,y,z,scale,rotation=rand()*6.283) {
    if(!groups.has(name))groups.set(name,[])
    obj.position.set(x,y,z);obj.rotation.set(0,rotation,0);obj.scale.setScalar(scale)
    obj.updateMatrix()
    groups.get(name).push(obj.matrix.clone())
  }
  for(let i=0;i<12000;i++){
    const x=(rand()-.5)*29,z=rand()*24-13
    const y=ground(x,z)
    if(y<.03||lane(x,z)<.97||(Math.abs(z+4.4)<1.17 && Math.abs(x)<10.3))continue
    const size=.68+.45*Math.sin(z*1.22+x*.65)**2+rand()*.54
    const cliff=y-bed(x,z)>.27
    if(cliff && Math.max(...[[.18,0],[0,.18],[-.18,0],[0,-.18]].map(([u,v])=>Math.abs(y-ground(x+u,z+v))))>.32)continue
    const h=y-(cliff?.054:.024)
    plant(i%2?'lawn':'meadow',x,h,z,size*(cliff?.92:1.26))
    const ford=x>4 && x<10 && Math.abs(z-4.72)<1.06
    if(i%37===0)plant('oxeyeDaisy',x,h,z,size*.8)
    if(i%23===0)plant('woodFern',x,h,z,size*(ford?.31:.84))
    if(i%43===0)plant('nettle',x,h,z,size*(ford?.48:1))
    if(i%97===0)plant('bracken',x,h,z,size*(ford?.19:.71))
  }
  for(let i=0;i<2150;i++){
    const z=rand()*29-17,x=(i%2?1:-1)*(3.1+rand()*5.6)
    if(lane(x,z)<1.1||shore(x,z)>1.1)continue
    const y=ground(x,z)
    if(y<-.24||y>.31)continue
    const name=i%4===0?'yellowIris':i%3===0?'cattail':'reeds'
    const short=x>4 && Math.abs(z-4.75)<.83
    plant(name,x,y-.03,z,(.48+rand()*.47)*(short?.13:z>5?.67:1))
  }
  const grass=new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,roughness:.92})
  for(const [name,poses] of groups) {
    const geo=plantModels.get(name)
    if(name==='woodFern'){
      const color=geo.attributes.color
      for(let i=0;i<color.count;i++)color.setXYZ(i,color.getX(i)*1.21+.02,color.getY(i)*.78,color.getZ(i)*.48)
    }
    const m=new T.InstancedMesh(geo,grass,poses.length)
    m.name=name
    m.castShadow=!['lawn','meadow'].includes(name);m.receiveShadow=true
    poses.forEach((v,i)=>m.setMatrixAt(i,v))
    m.computeBoundingSphere()
    scene.add(m)
  }
}
