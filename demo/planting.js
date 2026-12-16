import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { loadPlants,plantModels,random } from './garden.js'
import { ground,bank,trail,creek,radius,waterY } from './valley.js'

export async function fillBeds(scene,site) {
  const [,pack]=await Promise.all([loadPlants(),new GLTFLoader().loadAsync(new URL('./brook.glb',import.meta.url).href)])
  pack.scene.traverse(obj=>{if(obj.isMesh)plantModels.set(obj.name,obj.geometry)})
  const rand=random(542),poses=new Map(),obj=new T.Object3D()
  function plant(name,x,z,s,heading=rand()*6.283,y=ground(x,z)-.014) {
    if(name!=='lawn'&&x>11.63&&x<13.48&&Math.abs(z)<1.76)return
    if(!['fieldDaisy','lawn','meadow'].includes(name)&&Math.hypot(x-3.74,z-1.22)<.63)return
    if(['bracken','nettle','woodFern','shrubRose'].includes(name)&&Math.hypot(x-4.45,z-4.5)<1.17)return
    if(!poses.has(name))poses.set(name,[])
    obj.position.set(x,y,z)
    obj.rotation.y=heading;obj.scale.setScalar(s)
    obj.updateMatrix()
    const m=obj.matrix.clone()
    poses.get(name).push(m)
    return m
  }

  for(let i=0;i<25800;i++) {
    const x=(rand()-.5)*35,z=(rand()-.5)*29,y=ground(x,z)
    if(y<waterY||site.noPlant(x,z))continue
    const d=trail(x,z)
    if(d<-.095 || (Math.abs(z)<1 && Math.abs(x)<3.28))continue
    const f=Math.sin(x*2+Math.cos(z*4))*.45+Math.cos(z*4+x*1.6)*.25+Math.sin(z*1.7+x*5)*.24
    const strength=(1+f*.41+rand()*.63)*(.51+.49*T.MathUtils.smoothstep(d,-.1,.46))
    plant('lawn',x,z,strength*1.67)
    if(d<.05)continue
    if(i%2===0&&d>.15)plant('meadow',x,z,strength*(d<.65?.63:.99))
    if(i%51===0 && d>.29 && (x< -2||z>1.3)&&Math.abs(x)<14.5)plant(rand()>.36?'oxeyeDaisy':'cornflower',x,z,.8+rand()*.66)
    if(i%79===0&&d>.62)plant(i%2?'woodFern':'nettle',x,z,strength*.76)
  }

  for(const s of [-1,1]) {
    for(let i=0;i<310;i++){
      const z=rand()*28-14
      if(Math.abs(z)<1.17)continue
      const x=creek(z)+s*(radius(z)+rand()*.72-.29)
      const close=Math.abs(z)<4.8
      const size=(rand()+.64)*(close?.53:.77)
      plant(i%7===0?'yellowIris':i%4===0?'woodFern':'meadow',x,z,size)
      if(!close&&i%3===0)plant(i%2?'cattail':'reeds',x,z,size*.84)
    }
    for(const z of [-8,-3.47,2.77,6.17,8.52]) {
      plant('whiteWaterLily',creek(z)+s*(radius(z)-.54),z+.46*s,.62+rand()*.29,rand()*6.283,waterY+.008)
    }
    for(const p of site.pergola.plan.parts.filter(p=>p.role==='post'&&Math.sign(p.z)===s)) {
      plant('climbingRose',p.x,p.z-s*.097,.96,s<0?0:Math.PI)
      plant('shrubRose',p.x+.12,p.z+s*.49,1.22)
      plant('ivy',p.x-.035,p.z+s*.13,1.18,s<0?Math.PI:0)
    }
    for(const x of [10.1,10.81,11.52])plant('archRose',x,0,1,-s*Math.PI/2)
    for(const x of [4.97,6.35,7.88,9.3,10.08,11.57,12.08]){
      if((x===7.88||x===4.97)&&s>0)continue
      plant('shrubRose',x,s*1.41,.84+rand()*.4)
    }
    for(let i=0;i<53;i++){
      const x=rand()*8.26-12.31,z=s*(1.09+rand()*.35)
      plant(i%5?'oxeyeDaisy':'lavender',x,z,.67+rand()*.61)
    }
  }

  for(const [x,z,r] of [[-5.4,-3.45,1.36],[5.4,4.35,1.26],[-11,8.5,1.33],[12.6,-4.1,1.36],[-4.32,1.96,.79],[3.43,1.51,.85]]) {
    for(let j=0;j<22;j++){
      const a=rand()*6.28,dist=.31+rand()*r
      const xx=x+Math.sin(a)*dist,zz=z+Math.cos(a)*dist
      if(trail(xx,zz)>.11&&!site.noPlant(xx,zz)&&ground(xx,zz)>.05)
        plant(j%8||z<3.6?'woodFern':'bracken',xx,zz,.52+rand()*.46)
    }
  }

  for(const [i,s] of site.beds.entries()) {
    const [a,b,,c]=s.points
    for(let row=0;row<2;row++)for(let j=0;j<4;j++) {
      const t=(j+.5)/4,u=(row+.5)/2
      plant(i===0?'cabbage':'tomato',a.x+t*(b.x-a.x),a.z+u*(c.z-a.z),.85+rand()*.18,rand()*6.28,a.y)
    }
  }
  for(let i=0;i<14;i++)plant('sunflower',-11.18+.354*i,10.21-rand()*.48,.86+rand()*.38,-Math.PI)
  for(const x of [-11.74,-9.41,-6.69])plant('ivy',x,10.71,.69,Math.PI)

  // Settle butterflies on the highest blossom vertex in an authored daisy patch.
  const flowers=[]
  const daisy=plantModels.get('fieldDaisy').attributes.position
  let peak=0
  for(let j=1;j<daisy.count;j++)if(daisy.getY(j)>daisy.getY(peak))peak=j
  for(const [x,z] of [[3.71,1.23],[-4.51,1.38],[-7.03,-1.13],[4.4,-1.2],[-8.37,5.27],[9.56,1.28],[6.36,-2.16],[-6.18,-4.18]]){
    const m=plant('fieldDaisy',x,z,1.06)
    flowers.push(new T.Vector3().fromBufferAttribute(daisy,peak).applyMatrix4(m))
    for(let j=0;j<16;j++){
      const xx=x+(rand()-.5)*1.12,zz=z+(rand()-.5)*.63
      if(trail(xx,zz)>.08)plant(j%4===0?'poppy':j%3?'oxeyeDaisy':'cornflower',xx,zz,.61+rand()*.57)
    }
  }

  const material=new T.MeshStandardMaterial({side:T.DoubleSide,roughness:.94,vertexColors:true})
  const layers=[]
  for(const [name,matrices] of poses) {
    const g=plantModels.get(name)
    if(name==='woodFern') {
      const col=g.attributes.color
      for(let i=0;i<col.count;i++)col.setXYZ(i,.017+col.getX(i)*1.23,col.getY(i)*.83,col.getZ(i)*.56)
    }
    const m=new T.InstancedMesh(g,material,matrices.length)
    m.name=name
    m.castShadow=!['lawn','meadow'].includes(name)
    m.receiveShadow=true
    const cutoff=['lawn','cornflower','oxeyeDaisy','poppy'].includes(name)?10.5:
      ['meadow','woodFern','nettle','bracken','lavender'].includes(name)?14:30
    matrices.forEach((v,i)=>m.setMatrixAt(i,v))
    m.computeBoundingSphere()
    layers.push({m,matrices,cutoff})
    scene.add(m)
  }
  let last=new T.Vector3(1000,0,0)
  function update(eye){
    if(eye.distanceToSquared(last)<.62)return
    last.copy(eye)
    for(const {m,matrices,cutoff} of layers){
      if(cutoff>=30)continue
      let n=0
      for(const matrix of matrices){
        const x=matrix.elements[12],z=matrix.elements[14]
        if(eye.y>8||(x-eye.x)**2+(z-eye.z)**2<cutoff*cutoff)m.setMatrixAt(n++,matrix)
      }
      m.count=n
      m.instanceMatrix.needsUpdate=true
    }
  }
  return {flowers,update}
}
