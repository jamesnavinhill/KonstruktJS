// Exercise the public API without the display garden or its WebGL water.
import {mkdir, writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {serve} from './server.mjs'

const server=await serve()
let browser
try {
  await mkdir('test-results',{recursive:true})
  browser=await chromium.launch({channel:'chrome', args:['--enable-gpu']})
  const page=await browser.newPage()
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.goto(server.url+'example.html')
  await page.waitForSelector('canvas[data-ready]')
  const report=await page.evaluate(async()=>{
    const T=await import('three')
    const {WebGPURenderer}=await import('three/webgpu')
    const {createFinishes,buildStructure,kinds,createWetness,createAssemblyRig,createMotionRig}=await import('konstruktjs')
    const {createWetness:wetNodes}=await import('../src/terrain/webgpu.js')
    const {example,modelOptions,terrain}=await import('./demo/catalog.js')
    const {studies,buildStudy}=await import('./demo/fit-cases.js')
    // Test the generated geometry without the WebGL-specific water or
    // scenery. Include the instanced fittings after an in-place edit.
    const measured=[
      ['canal','stone'],['canal','balusters'],['terrace','iron',1],
      ['verge',12.5],['caps','Flat slabs'],['caps','Nine slabs'],['gates','Boards',1],['wires',5.12],['rain',64],
      ['canal','Road'],
      ...studies.find(s=>s[0]==='vines')[5][1].map(value=>['vines',value])
    ]
    const w=260,h=164,columns=7
    const renderers=[new T.WebGLRenderer({antialias:true}),new WebGPURenderer({antialias:true})]
    await renderers[1].init()
    const backend=renderers[1].backend.isWebGPUBackend?'WebGPU':'WebGL 2 fallback'
    for(const r of renderers)r.setSize(w,h)
    const scene=new T.Scene(),camera=new T.PerspectiveCamera(29,w/h,.008,200)
    scene.background=new T.Color(0xfaf8f1)
    const light=new T.DirectionalLight(0xffeed9,3.1)
    light.position.set(-5,7,3)
    scene.add(light,new T.HemisphereLight(0xe4efff,0xebd2a4,1.63))
    const sheet=document.createElement('canvas')
    sheet.width=columns*w
    sheet.height=Math.ceil((kinds.length+measured.length)/columns)*(h+22)
    const ctx=sheet.getContext('2d',{alpha:false,willReadFrequently:true})
    ctx.fillStyle='#faf8f1'
    ctx.fillRect(0,0,sheet.width,sheet.height)
    const finishes=createFinishes({size:256})
    let worst=1,minimum=Infinity,largestError=0,assemblyError=0
    for(let i=0;i<kinds.length+measured.length;i++){
      let kind=kinds[i],host,model
      if(kind){
        const e=example(kind)
        model=buildStructure(kind,e.points,modelOptions(e),terrain(e.slope,kind,e.points))
      }else{
        const [id,value,k=0]=measured[i-kinds.length]
        host=buildStudy(studies.find(s=>s[0]===id),value,'full')
        if(id==='wires')host.update(4.18)
        if(id==='rain')host.update(78)
        model=host.models[k]
        kind=id+' / '+value
      }
      const c=model.bounds.getCenter(new T.Vector3())
      const radius=model.bounds.getSize(new T.Vector3()).length()*.5
      // At gallery resolution a 12 mm guide on a five metre facade is
      // smaller than one sample. Resolve the actual wire on both backends
      // before downsampling into the same gallery cell.
      if(i===kinds.length)for(const r of renderers)r.setSize(w*3,h*3)
      camera.position.set(.66,.62,1).setLength(radius*4.2).add(c)
      camera.lookAt(c)
      scene.add(finishes.apply(model.group))
      const x=(i%columns)*w,y=Math.floor(i/columns)*(h+22)
      function draw(renderer){
        renderer.render(scene,camera)
        ctx.drawImage(renderer.domElement,x,y,w,h)
        return ctx.getImageData(x,y,w,h).data
      }
      const [a,b]=renderers.map(draw)
      let union=0,both=0,luma=0
      for(let j=0;j<a.length;j+=4){
        const hit=a[j]+a[j+1]+a[j+2]<700, found=b[j]+b[j+1]+b[j+2]<700
        if(hit||found)union++
        if(hit&&found)both++
        luma+=Math.abs(a[j]-b[j])+Math.abs(a[j+1]-b[j+1])+Math.abs(a[j+2]-b[j+2])
      }
      const ratio=both/Math.max(union,1)
      if(both<65||ratio<.65)throw Error(kind+' coverage '+both+' agreement '+ratio.toFixed(3))
      minimum=Math.min(minimum,both)
      worst=Math.min(worst,ratio)
      largestError=Math.max(largestError,luma/(w*h*3))
      const rig=createAssemblyRig(model)
      scene.remove(model.group)
      scene.add(rig.group)
      function difference(left,right){
        let sum=0
        for(let j=0;j<left.length;j++)sum+=Math.abs(left[j]-right[j])
        return sum/(w*h*3)
      }
      // Exercise drawRange and partial buffer uploads, including a reverse
      // seek, on each renderer. Compare each backend to its own static draw.
      for(const [j,renderer] of renderers.entries()){
        rig.setProgress(.38)
        const partial=draw(renderer)
        rig.setProgress(.82)
        const later=draw(renderer)
        rig.setProgress(.38)
        const replay=draw(renderer)
        rig.setProgress(1)
        const final=draw(renderer)
        const delta=difference(partial,later)
        const error=Math.max(difference(partial,replay),difference(final,j?b:a))
        if(delta<.003||error>.15)throw Error(kind+' assembly '+j+' motion '+delta+' error '+error)
        assemblyError=Math.max(assemblyError,error)
      }
      rig.dispose()
      ctx.fillStyle='#203a29'
      ctx.fillRect(x,y+h,w,22)
      ctx.fillStyle='#f6f7ed'
      ctx.font='13px monospace'
      ctx.fillText(kind,x+8,y+h+16)
      if(host)host.dispose()
      else model.dispose()
      await new Promise(resolve=>setTimeout(resolve,35))
    }
    // Sample a single long face on either side of the waterline and a mask.
    // With no shadows, environment or UVs the shader must still compile.
    for(const r of renderers)r.setSize(w,h)
    const post=new T.Mesh(new T.BoxGeometry(1.95,1.95,.05),new T.MeshStandardMaterial({color:0xc2a276}))
    const lab=new T.Scene(),front=new T.OrthographicCamera(-1,1,1,-1,.01,30)
    front.position.z=4
    lab.add(post,new T.AmbientLight(0xffffff,2))
    const pixels=[],swatch=document.createElement('canvas')
    swatch.width=w;swatch.height=h
    const sample=swatch.getContext('2d',{willReadFrequently:true})
    // Test operation as a separate view of the same model. Render the
    // initial pose twice around a real movement on each graphics backend.
    const motionCases=[
      ['vault','split',{'gate-0':0,'gate-1':.6}],
      ['playFrame','original',{'seat-0':36,'seat-1':-28}],
      ['greenhouse','vent',{door:88,'vent-0':40}]
    ]
    for(const [kind,id,pose] of motionCases){
      const e=example(kind,id)
      const model=buildStructure(kind,e.points,modelOptions(e))
      finishes.apply(model.group)
      const live=createMotionRig(model)
      const stage=new T.Scene()
      stage.background=scene.background
      stage.add(light.clone(),new T.AmbientLight(0xffffff,1.3),live.group)
      const center=model.bounds.getCenter(new T.Vector3())
      camera.position.set(-.42,.34,kind==='vault'?-1:1)
        .setLength(model.bounds.getSize(new T.Vector3()).length()*1.85).add(center)
      camera.lookAt(center)
      for(const r of renderers){
        const capture=()=>{
          r.render(stage,camera)
          sample.drawImage(r.domElement,0,0)
          return sample.getImageData(0,0,w,h).data
        }
        const rest=capture()
        live.set(pose)
        const posed=capture()
        live.reset()
        const reset=capture()
        live.set(pose)
        const replay=capture()
        live.reset()
        const again=capture()
        let delta=0,error=0
        for(let i=0;i<rest.length;i++){
          delta+=Math.abs(rest[i]-posed[i])
          error+=Math.abs(rest[i]-reset[i])+Math.abs(rest[i]-again[i])+Math.abs(posed[i]-replay[i])
        }
        if(delta<500||error>delta*.01)throw Error(kind+' '+(r===renderers[0]?'WebGL 2':backend)+' motion '+delta+' replay error '+error)
      }
      live.group.removeFromParent()
      live.dispose()
      model.dispose()
    }
    for (const [i,r] of renderers.entries()) {
      function probe(){
        r.render(lab,front)
        sample.drawImage(r.domElement,0,0)
        return [[.2,.72],[.2,.28],[.8,.72],[.8,.28]].map(([x,y])=>sample.getImageData(x*w,y*h,1,1).data[0])
      }
      const clean=probe(), wet=(i?wetNodes:createWetness)(post,0)
      const fixed=probe()
      wet.update(x=>x<0?.85:null)
      const field=probe()
      wet.update(-2)
      const dry=probe()
      wet.dispose()
      if (clean[0]-fixed[0]<10 || fixed[1]!==clean[1] || clean[1]-field[1]<10 || field[2]!==clean[2] ||
        String(dry)!==String(clean) || String(probe())!==String(clean))throw Error('Wetness failed on renderer '+i)
      // On the side of a planet the left and right halves are above and
      // below the gauge. The local X mask now splits the face vertically.
      const factor=1/32
      post.position.set(6e6,-2e6,1.5e6)
      post.scale.setScalar(factor)
      front.position.copy(post.position).z+=4
      front.zoom=1/factor
      front.updateProjectionMatrix()
      const origin=post.position.clone().add(new T.Vector3(.15,.15,2).multiplyScalar(factor))
      const localToWorld=new T.Matrix4().makeRotationZ(Math.PI/2).setPosition(origin)
      const tilted=(i?wetNodes:createWetness)(post,0,{localToWorld,band:.005})
      const local=probe()
      tilted.update(x=>x<0?.95*factor:null)
      const mask=probe()
      tilted.dispose()
      if (String(local)!==String([clean[0],clean[1],fixed[2],fixed[2]]) || String(mask)!==String(fixed) ||
        String(probe())!==String(clean))throw Error('Local gauge failed on renderer '+i+' '+JSON.stringify({clean,fixed,local,mask}))
      pixels.push({clean,fixed,field,local,mask})
      post.position.set(0,0,0)
      post.scale.setScalar(1)
      front.position.set(0,0,4)
      front.zoom=1
      front.updateProjectionMatrix()
    }
    post.geometry.dispose(); post.material.dispose()
    finishes.dispose()
    for(const r of renderers)r.dispose()
    return {backend,motions:motionCases.length,models:kinds.length,measured:measured.length,minimum,worst,largestError,assemblyError,pixels,image:sheet.toDataURL('image/webp',.94).split(',')[1]}
  })
  const {image,...stats}=report
  await writeFile('test-results/renderer-gallery.webp',Buffer.from(image,'base64'))
  console.log(stats)
  assert.deepEqual(errors,[])
} finally {
  await browser?.close()
  server.close()
}
