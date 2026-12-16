// Capture-only camera. Loaded by tools/reel.mjs from the source server.
import * as T from 'three'
import { buildStructure, createFinishes, createCoverRig } from '../src/index.js'
import { assembly } from './sequence.js'
import { example, terrain } from './catalog.js'

const V=T.Vector3
const mix=T.MathUtils.lerp
const ramp=t=>T.MathUtils.smoothstep(t,0,1)
const travel=t=>.56*t+.44*ramp(t)
const between=(a,b,t)=>new V(...a).lerp(new V(...b),t).toArray()
function lens(camera,eye,target,fov){
  camera.clearViewOffset()
  camera.position.fromArray(eye)
  camera.lookAt(...target)
  camera.fov=fov
  camera.updateProjectionMatrix()
}

// Fit every end of an orbit to the same radius. No pumping as a corner
// rotates past the lens. Close studies use targets at the actual joint.
function orbit(camera,box,arc){
  const [a,b,e,f,zoom=1]=arc
  const centre=box.getCenter(new V()),half=box.getSize(new V()).multiplyScalar(.5)
  const dir=t=>new V().setFromSphericalCoords(1,Math.PI/2-mix(e,f,t),mix(a,b,t))
  const fov=23, tangent=Math.tan(fov*Math.PI/360)
  const corners=[-1,1].flatMap(x=>[-1,1].flatMap(y=>[-1,1].map(z=>new V(x,y,z).multiply(half))))
  let distance=0
  for(let i=0;i<=12;i++){
    camera.position.copy(dir(i/12))
    camera.lookAt(0,0,0)
    const inverse=camera.quaternion.clone().invert()
    const points=corners.map(v=>v.clone().applyQuaternion(inverse))
    let hi=1000,lo=1
    for(let n=0;n<18;n++){
      const d=(lo+hi)*.5
      const up=points.map(p=>p.y/((d-p.z)*tangent))
      const side=points.map(p=>Math.abs(p.x)/((d-p.z)*tangent*camera.aspect))
      if(Math.max(...up)-Math.min(...up)>1.55||Math.max(...side)>.928)lo=d
      else hi=d
    }
    distance=Math.max(distance,hi)
  }
  return t=>{
    const d=distance*Math.max(1,zoom)*(1.038-.035*t)
    const eye=dir(t).multiplyScalar(d).add(centre)
    lens(camera,eye.toArray(),centre.toArray(),fov)
    camera.updateMatrixWorld()
    const ys=corners.map(v=>v.clone().add(centre).project(camera).y)
    const shift=.074-(Math.max(...ys)+Math.min(...ys))*.25
    camera.setViewOffset(innerWidth,innerHeight,0,innerHeight*shift,innerWidth,innerHeight)
  }
}
function workshop(s){
  const input=example(s.kind)
  if(s.slope)input.slope=s.slope
  Object.assign(input.options,s.options)
  const viewer=window.viewer
  if(s.bend)input.points=[-1,-.5,0,.5,1].map(t=>({x:t*4.65,z:1.55*(t*t*2-1)}))
  if(viewer.garden===!!s.bend)viewer.setGarden(!s.bend)
  const m=viewer.build(input,true)
  const {scene,camera,renderer,lot}=viewer.stage
  const rig=s.build?assembly(m):s.cover?createCoverRig(m):null
  if(rig){scene.add(rig.group);m.group.visible=false}
  const move=s.arc?orbit(camera,lot.box,s.arc):null
  const finishes=s.bend?createFinishes():null
  const shadow=scene.children.find(o=>o.isDirectionalLight&&o.castShadow)
  if(shadow)shadow.shadow.normalBias=.006
  let change
  const floor=terrain(input.slope,input.kind)
  const controls=s.bend?input.points.map((_,i)=>{
    const dot=new T.Mesh(new T.SphereGeometry(i===2?.093:.071,24,16),new T.MeshBasicMaterial({color:i===2?0xffb44c:0xfffae6,depthTest:false}))
    dot.renderOrder=10
    scene.add(dot)
    return dot
  }):[]
  const line=s.bend?new T.Line(new T.BufferGeometry().setFromPoints(input.points.map(()=>new V())),new T.LineBasicMaterial({color:0xffd171,depthTest:false})):null
  if(line){line.renderOrder=9;scene.add(line)}
  return {
    render(u,t){
      if(s.bend){
        const points=input.points.map(v=>({...v,z:v.z*mix(-.58,.88,ramp(u*1.1-.04))}))
        for(const [i,p] of points.entries()){
          const y=floor(p.x,p.z)+input.options.deckRise+.09
          controls[i].position.set(p.x,y,p.z)
          line.geometry.attributes.position.setXYZ(i,p.x,y,p.z)
        }
        line.geometry.attributes.position.needsUpdate=true
        change?.dispose()
        change=buildStructure('boardwalk',points,input.options,floor)
        finishes.apply(change.group,{wood:0xc0ad99})
        m.group.visible=false
        scene.add(change.group)
      }
      if(s.build)rig.set(Math.min(1,(s.start??.04)+u*1.15))
      if(s.cover){
        const v=mix(s.cover[0],s.cover[1],travel(u))
        rig.setProgress(v)
        lot.water?.setTime(t,rig.tip)
      }
      const k=travel(u)
      if(move)move(k)
      else lens(camera,between(s.eye,s.to,k),between(s.look,s.at??s.look,k),s.fov)
      renderer.shadowMap.needsUpdate=!!(s.cover||s.build||s.bend)||u===0
      renderer.render(scene,camera)
      return renderer.domElement
    },
    close(){
      change?.dispose()
      finishes?.dispose()
      if(line)for(const obj of [line,...controls]){
        obj.removeFromParent()
        obj.geometry.dispose()
        obj.material.dispose()
      }
      if(rig){rig.group.removeFromParent();rig.dispose()}
      m.group.visible=true
    }
  }
}

export function film(width,height){
  const canvas=document.createElement('canvas')
  canvas.width=width;canvas.height=height
  const ctx=canvas.getContext('2d',{alpha:false})
  ctx.scale(width/1920,height/1080)
  const paper=ctx.createRadialGradient(780,274,50,960,470,1430)
  paper.addColorStop(0,'#fbf8eb')
  paper.addColorStop(1,'#d7e1d3')
  const shade=ctx.createLinearGradient(0,718,0,1080)
  shade.addColorStop(0,'rgba(8,19,13,0)')
  shade.addColorStop(1,'rgba(4,17,12,0.89)')
  const mark=new Image()
  mark.src='./demo/mark.svg'
  function title(s,dark){
    const strong=dark?'#fffdf4':'#19382c',accent=dark?'#f7d983':'#a45b29'
    const sub=dark?'#ffefcb':'#495e4e'
    if(dark){ctx.fillStyle=shade;ctx.fillRect(0,718,1920,362)}
    ctx.textAlign='left'
    ctx.fillStyle=accent
    ctx.fillRect(88,s.book?878:916,5,s.book?130:92)
    ctx.fillStyle=strong
    ctx.font=s.book?'bold 88px Georgia':'61px Georgia'
    ctx.fillText(s.title,118,957)
    ctx.font=s.book?'500 38px Segoe UI':'500 34px Segoe UI'
    ctx.fillStyle=sub
    ctx.fillText(s.caption,119,1007)
    ctx.textAlign='right'
    if(!s.book){
      ctx.font='bold 37px Georgia'
      ctx.fillStyle=strong
      ctx.fillText('KonstruktJS',1830,990)
      ctx.fillStyle=accent
      ctx.fillRect(1847,960,4,36)
    }else{
      ctx.font='600 28px Segoe UI'
      ctx.fillStyle=sub
      ctx.fillText(s.book,1828,996)
    }
  }
  let stage
  function select(s) {
    stage?.close()
    stage=s.kind?workshop(s):null
  }
  function frame(s,u,t,mode){
    const k=travel(u)
    const img=stage?stage.render(u,t):window.takeGarden({
      id:s.id,eye:between(s.eye,s.to,k),focus:between(s.look,s.at??s.look,k),
      fov:s.fov,time:t+(s.start??2.3),gate:s.id==='gate'?ramp((u-.04)*1.73):undefined
    })
    ctx.fillStyle=paper
    ctx.fillRect(0,0,1920,1080)
    ctx.drawImage(img,0,0,1920,1080)
    if(mode==='poster'){
      ctx.fillStyle=shade;ctx.fillRect(0,718,1920,362)
      ctx.textAlign='left'
      ctx.fillStyle='#fffcf0'
      ctx.font='bold 119px Georgia'
      ctx.fillText('KonstruktJS',92,919)
      ctx.fillStyle='#f9e4ac'
      ctx.font='500 47px Segoe UI'
      ctx.fillText('65 procedural structures for Three.js',99,995)
      if(mark.naturalWidth){
        ctx.fillStyle='#fffced'
        ctx.beginPath();ctx.roundRect(1664,821,162,162,34);ctx.fill()
        ctx.drawImage(mark,1685,842,120,120)
      }
    }else if(mode!=='clean')title(s,!stage||s.close)
    return canvas.toDataURL('image/jpeg',.98).split(',')[1]
  }
  return {select,frame}
}
