import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { buildStructure, createFinishes } from '../src/index.js'
import { garden, loadPlants } from './garden.js'
import { motionFor, motionName } from './motion.js'
import { terrain } from './catalog.js'

const V=T.Vector3
function corners(box) {
  const points=[]
  for(const x of [box.min.x,box.max.x]) for(const y of [box.min.y,box.max.y])
    for(const z of [box.min.z,box.max.z]) points.push(new V(x,y,z))
  return points
}
export async function makeViewer(canvas,onRender) {
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'high-performance'})
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(26,1,.05,160)
  const controls=new OrbitControls(camera,canvas)
  controls.maxPolarAngle=Math.PI*.495
  controls.minDistance=.5
  controls.maxDistance=65
  controls.zoomToCursor=true
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFShadowMap
  renderer.shadowMap.autoUpdate=false
  const sun=new T.DirectionalLight(0xffeed9,3.15)
  sun.castShadow=true
  const sc=sun.shadow.camera
  sun.shadow.mapSize.set(2048,2048)
  sun.shadow.radius=3
  sun.shadow.bias=-.00015
  sun.shadow.normalBias=.008
  const sky=new T.HemisphereLight(0xe1efff,0xe3c7b1,1.28)
  const rim=new T.DirectionalLight(0xfff4e3,.55)
  rim.position.set(1,2,-3)
  scene.add(sun,sun.target,sky,rim)
  const finishes=createFinishes()
  let current,lot,recipe,green=true,style='natural',view='design',pending=false,last=-Infinity,frames=0
  let buildMs=0,lost=false,preview=null
  const sequence=document.getElementById('sequence')
  function stop(){
    if(!preview)return
    preview.motion.group.removeFromParent()
    preview.motion.dispose()
    preview=null
    lot.water?.setTime(0)
    current.group.visible=true
    sequence.setAttribute('aria-pressed','false')
    sequence.querySelector('span').textContent=motionName(current)
    renderer.shadowMap.needsUpdate=true
  }
  sequence.onclick=()=>{
    if(preview)stop()
    else {
      const motion=motionFor(current)
      preview={motion,elapsed:0,last:null}
      scene.add(motion.group)
      current.group.visible=false
      sequence.setAttribute('aria-pressed','true')
      sequence.querySelector('span').textContent='Stop'
    }
    invalidate(true)
  }
  function render(now) {
    if(now-last<1000/30-.5){requestAnimationFrame(render);return}
    pending=false
    if(lost||!current)return
    last=now
    if(preview) {
      preview.elapsed+=preview.last==null?0:Math.min(.1,(now-preview.last)/1000)
      preview.last=now
      const u=preview.elapsed/preview.motion.duration
      if(u>=1)stop()
      else {
        preview.motion.set(u)
        lot.water?.setTime(preview.elapsed,preview.motion.tip)
        renderer.shadowMap.needsUpdate=true
        invalidate()
      }
    }
    const t=performance.now()
    renderer.render(scene,camera)
    onRender?.({...current.stats,frames:++frames,buildMs,frameMs:performance.now()-t,
      calls:renderer.info.render.calls,sceneTriangles:renderer.info.render.triangles,
      geometries:renderer.info.memory.geometries,textures:renderer.info.memory.textures})
  }
  function invalidate(shadows=false) {
    if(shadows===true)renderer.shadowMap.needsUpdate=true
    if(!pending){ pending=true;requestAnimationFrame(render) }
  }
  canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault()
    lost=true
    canvas.dispatchEvent(new CustomEvent('status',{detail:'Graphics context lost. Waiting for recovery…'}))
  })
  canvas.addEventListener('webglcontextrestored',()=>{
    lost=false
    canvas.dispatchEvent(new CustomEvent('status',{detail:''}))
    invalidate(true)
  })
  controls.addEventListener('change',invalidate)

  function frame(mode='design') {
    if(!current)return
    view=mode
    const box=lot.box
    const focus=box.getCenter(new V())
    const side=['stairs','stoneStairs','terraceStairs','hillside','ramp','picket','ladder','slide','climbingNet','yardFence'].includes(recipe.kind)?-1:1
    const angle=['roseArch','playTower','terraceStairs'].includes(recipe.kind)?1.05:['wall','trellis','post-rail','estateFence','gardenPortal','arcade','vineyardWall','balustrade','terraceRail'].includes(recipe.kind)?.39:.67
    const elevation=recipe.kind==='terraceStairs'?.62:['boardwalk','paving','stoneStairs','platform','ramp','hillside','stepping','edging','steppingLogs','fascine','sandbox','pool','poolCoping','raisedBed','planter','shadeSail','lounge'].includes(recipe.kind)?.76:.425
    const dir=mode==='top'?new V(0,1,.0001):mode==='side'?new V(0,.14,1):
      mode==='end'?new V(-1,.19,.04):new V(side*Math.sin(angle),elevation,Math.cos(angle)).normalize()
    camera.position.copy(focus).add(dir)
    camera.lookAt(focus)
    const inverse=camera.quaternion.clone().invert()
    const tan=Math.tan(T.MathUtils.degToRad(camera.fov/2))
    let distance=0
    for(const p of corners(box)) {
      p.sub(focus).applyQuaternion(inverse)
      distance=Math.max(distance,p.z+Math.max(Math.abs(p.y),Math.abs(p.x)/camera.aspect)/tan)
    }
    // A perspective view projects the near soil edge lower than the far edge.
    // Balance the actual projected bounds around the optical centre.
    let top=-Infinity, bottom=Infinity, left=Infinity, right=-Infinity
    for(const p of corners(box)) {
      p.sub(focus).applyQuaternion(inverse)
      const s=distance/(distance-p.z)
      top=Math.max(top,p.y*s);bottom=Math.min(bottom,p.y*s)
      right=Math.max(right,p.x*s);left=Math.min(left,p.x*s)
    }
    const offset=new V((left+right)*.47,(bottom+top)*.47,0).applyQuaternion(camera.quaternion)
    focus.add(offset)
    distance*=mode==='far'?1.5:mode==='detail'?.46:1.04
    if(mode==='detail') {
      focus.copy(current.bounds.getCenter(new V()))
      if(recipe.kind==='pergola') {
        const post=current.plan.parts.filter(p=>p.art==='pfosten').sort((a,b)=>b.x-a.x||b.z-a.z)[0]
        focus.set(post.x,post.obenY-.16,post.z)
        distance=3.6
      }
    }
    controls.target.copy(focus)
    camera.position.copy(focus).addScaledVector(dir,distance)
    controls.maxDistance=Math.max(65,distance*2)
    camera.far=Math.max(160,controls.maxDistance*1.6)
    camera.updateProjectionMatrix()
    controls.update()
    invalidate()
  }
  function resize() {
    const w=canvas.clientWidth,h=canvas.clientHeight
    if(!w||!h)return
    renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.5))
    renderer.setSize(w,h,false)
    camera.aspect=w/h
    camera.updateProjectionMatrix()
    frame(view)
  }
  new ResizeObserver(resize).observe(canvas)
  resize()

  function finish() {
    finishes.apply(current.group,{wood:style==='smoked'?0x836452:style==='honey'?0xffd69a:['stairs','boardwalk'].includes(recipe.kind)?0xc0ad99:0xffffff,
      stone:style==='smoked'?0x9ca5b3:style==='honey'?0xffdfa8:0xffffff})
    current.group.traverse(m=>{if(m.isMesh)m.material.wireframe=style==='wire'})
    invalidate(true)
  }
  function build(next,refit=false) {
    const heightAt=terrain(next.slope,next.kind)
    const start=performance.now()
    const fresh=buildStructure(next.kind,next.points,next.options,heightAt)
    buildMs=performance.now()-start
    let site
    try { site=garden(fresh,next,heightAt,green) }
    catch (error) {fresh.dispose();throw error}
    stop()
    current?.dispose()
    lot?.dispose()
    current=fresh
    const name=motionName(current)
    sequence.querySelector('span').textContent=name
    sequence.hidden=!name
    sequence.setAttribute('aria-pressed','false')
    lot=site
    recipe=structuredClone(next)
    scene.add(current.group,lot.group)
    finish()
    const c=lot.box.getCenter(new V()), radius=lot.box.getSize(new V()).length()*.65
    sun.target.position.copy(c)
    sun.position.copy(c).addScaledVector(new V(-.88,1.17,.88),radius*1.6)
    Object.assign(sc,{left:-radius,right:radius,top:radius,bottom:-radius,near:.1,far:radius*5})
    sc.updateProjectionMatrix()
    if(refit)frame('design')
    else if(view==='detail'&&next.kind==='pergola')frame(view)
    invalidate(true)
    return current
  }
  await loadPlants()
  return {build,frame,invalidate,
    get current(){return current},
    get stage(){return {camera,scene,renderer,lot,recipe}},
    get garden(){return green},
    setGarden(value){green=value;build(recipe)},
    setStyle(value){stop();style=value;finish()},
    stop,
    get style(){return style},
    get frames(){return frames}
  }
}
