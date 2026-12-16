import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { serve } from './server.mjs'

const built=process.argv.includes('--dist')
const {url,close}=await serve(0,built,'/KonstruktJS/')
let browser
try {
  await mkdir('test-results',{recursive:true})
  const opts=process.argv.includes('--chrome')?{channel:'chrome',args:['--enable-gpu']}:{}
  browser=await chromium.launch(opts)
  const page=await browser.newPage({viewport:{width:1366,height:800},hasTouch:true,reducedMotion:'no-preference'})
  const problems=[]
  page.setDefaultTimeout(50000)
  page.on('pageerror',e=>problems.push(e.message))
  page.on('console',m=>{if(m.type()==='error')problems.push(m.text())})
  page.on('response',r=>{if(r.status()>=400)problems.push(r.status()+' '+r.url())})
  page.on('request',req=>{
    if(req.url().startsWith('http')&&!req.url().startsWith(url))problems.push('Outside mount '+req.url())
  })
  const wait=ms=>page.waitForTimeout(ms)
  const stats=()=>page.evaluate(()=>window.gorge.stats())
  const shot=id=>page.screenshot({path:'test-results/gorge-'+id+'.jpg',quality:90})
  const ready=async()=>{
    await page.waitForSelector('body[data-ready][data-quality=fine]')
    await wait(240)
    assert.ok(!await page.locator('#status').isVisible())
  }
  const view=id=>page.click('[data-view='+id+']')
  const idle=async()=>{
    await wait(420)
    const a=await stats()
    await wait(490)
    assert.equal((await stats()).frames,a.frames,'Frame emitted while idle')
  }
  const stage=async value=>{
    await page.locator('#stage').evaluate((slider,y)=>{
      slider.value=y
      for(const type of ['input','change'])slider.dispatchEvent(new Event(type,{bubbles:true}))
    },value)
    await wait(260)
  }
  const deck=()=>page.evaluate(()=>JSON.stringify([gorge.site.bridge.plan.connectors,gorge.site.rail.plan.footings,
    gorge.site.pier.plan.footings,gorge.site.shelter.plan.footings]))
  await page.goto(url+'gorge.html?qa')
  await ready()
  await idle()
  await shot('gorge')
  const check=await page.evaluate(()=>{
    const {site,preview,fine,renderer}=gorge
    const feet=site.builds.flatMap(s=>s.plan.footings??[])
    const maxError=Math.max(...feet.map(({position:p})=>Math.abs(p.y-site.ground(p.x,p.z))))
    let blocked=0,feetY
    for(let j=0;j<=800;j++){
      const s=site.walk.sample(-9.85+19.39*j/800,-4.4,feetY)
      if(s.blocked||s.mode!=='walk')blocked++
      feetY=s.floorY
    }
    const contact=site.pier.plan.connectors[1].position
    const context=renderer.getContext(),pixel=new Uint8Array(4)
    gorge.water.render(0,1.8,true)
    context.readPixels(50,50,1,1,context.RGBA,context.UNSIGNED_BYTE,pixel)
    return {feet:feet.length,error:maxError,blocked,fit:gorge.fit,step:Math.abs(contact.y-site.shelter.plan.deckY),
      audits:[...preview,...fine].map(m=>[m.triangles,m.cellM,m.buildMs,m.signedVolume,
        m.windingConflicts+m.boundaryEdges+m.degenerateTriangles]),pixel:[...pixel]}
  })
  assert.ok(check.error<1e-5 && check.step<1e-6 && check.feet>20)
  assert.equal(check.blocked,0)
  assert.ok(check.fit.accepted&&check.fit.reserve>0)
  assert.ok(check.pixel.slice(0,3).some(c=>c>3))
  assert.ok(check.audits.every(([tri,cell,time,v,errors])=>tri>3000&&cell>0&&time>0&&v>0&&!errors))
  const initial=await deck()
  await page.click('#survey')
  await page.click('#detail')
  assert.equal((await stats()).quality,'preview')
  assert.equal(await deck(),initial,'Support moved during LOD change')
  await page.click('#detail')
  await idle()
  await shot('survey')
  await page.click('#layer')
  const under=await stats()
  assert.equal(under.selected.mode,'swim')
  assert.ok(!under.selected.blocked && Number.isFinite(under.selected.headroom))
  const xz=()=>page.evaluate(()=>[gorge.camera.position.x,gorge.camera.position.z])
  const below=await xz()
  await page.click('#layer')
  assert.deepEqual(await xz(),below)
  assert.equal((await stats()).selected.mode,'walk')
  await view('gorge')
  await page.click('#survey')
  await page.click('#flow')
  await wait(300)
  const a=await stats()
  await wait(880)
  const b=await stats()
  assert.ok(b.frames>a.frames && b.frames-a.frames<=31)
  assert.equal(b.sceneCount,a.sceneCount)
  assert.equal(b.mirrorCount,a.mirrorCount)
  await page.click('#flow')
  await idle()

  await stage(1.71)
  assert.equal((await stats()).selected.mode,'swim')
  assert.equal(await deck(),initial,'Water moved a fixed footing')
  await shot('flood')
  const memory=()=>page.evaluate(()=>({...gorge.renderer.info.memory}))
  const baseline=await memory()
  await page.click('#refit')
  await page.waitForFunction(()=>gorge.stats().assembly?.phase==='Dismantling')
  await page.waitForFunction(()=>gorge.stats().assembly?.phase==='Building'&&gorge.stats().assembly.placed>60)
  const partial=await stats()
  assert.ok(partial.assembly.placed<partial.assembly.total)
  assert.equal(partial.assembly.total,451)
  assert.ok(partial.sceneCount>a.sceneCount&&partial.mirrorCount>a.mirrorCount)
  assert.ok(await page.evaluate(()=>!gorge.site.colliders.has('pier')&&!gorge.site.colliders.has('shelter')&&
    gorge.site.walk.sample(-1.47,2.91)?.id!=='pier'&&gorge.site.walk.sample(0,-4.4).id==='bridge'))
  await shot('assembly')
  await page.waitForFunction(()=>!gorge.stats().assembly)
  await idle()
  // The earlier Survey view uploaded an overlay that was retired on refit.
  // A fresh hidden overlay remains on the CPU until the next Survey.
  const settled=await memory()
  assert.equal(settled.textures,baseline.textures)
  assert.ok(settled.geometries<=baseline.geometries)
  assert.equal((await stats()).selected.mode,'walk')
  assert.ok(Math.abs((await stats()).selected.floorY-2.34)<1e-6)
  assert.ok(Math.abs(await page.evaluate(()=>gorge.site.shelter.plan.deckY)-2.34)<1e-6)
  await shot('refit')
  assert.equal(await page.textContent('#refit span'),'Rebuild pier')
  await page.click('#refit')
  await page.waitForFunction(()=>gorge.stats().assembly?.phase==='Building')
  await page.click('#skip')
  await idle()
  assert.equal((await stats()).assembly,null)
  assert.deepEqual(await memory(),settled)
  assert.equal((await stats()).selected.id,'pier')
  await page.reload()
  await ready()
  assert.ok(Math.abs((await stats()).selected.floorY-2.34)<1e-6)
  await page.click('#reset')
  await idle()
  assert.equal(await deck(),initial,'Reset did not reproduce the original layout')
  await stage(1.71)
  await page.click('#refit')
  await stage(.4)
  await page.keyboard.press('Escape')
  await idle()
  assert.equal(await page.evaluate(()=>gorge.site.design),1.71)
  assert.equal(await page.evaluate(()=>gorge.site.level),.4)
  assert.equal(await page.textContent('#refit span'),'Refit pier')
  await page.click('#refit')
  await page.click('#reset')
  await idle()
  assert.equal(await deck(),initial)
  await page.emulateMedia({reducedMotion:'reduce'})
  await stage(1.71)
  await page.click('#refit')
  assert.equal((await stats()).assembly,null)
  assert.equal(await page.evaluate(()=>gorge.site.design),1.71)
  await page.click('#reset')
  await page.emulateMedia({reducedMotion:'no-preference'})
  await view('pier')
  await page.click('#walk')
  await wait(790)
  await page.click('#walk')
  await idle()
  assert.equal((await stats()).selected.mode,'walk')
  assert.ok((await stats()).travel>0)
  await page.click('#walk')
  await page.waitForSelector('#walk[aria-pressed=false]')
  assert.equal((await stats()).selected.id,'shelter')
  await view('river')
  await page.click('#walk')
  const modes=await page.evaluate(async()=>{
    const set=new Set(),deadline=performance.now()+45000
    let passedUnder=false
    do{
      const s=gorge.stats()
      set.add(s.selected.mode)
      if(Math.abs(gorge.camera.position.z+4.4)<.62 && s.selected.mode==='swim' &&
        !s.selected.blocked && s.selected.headroom<Infinity && gorge.site.walk.sample(0,-4.4).id==='bridge')passedUnder=true
      if(!s.playing)break
      await new Promise(resolve=>requestAnimationFrame(resolve))
    }while(performance.now()<deadline)
    return {sequence:[...set],passedUnder}
  })
  assert.deepEqual(modes.sequence,['walk','wade','swim'])
  assert.ok(modes.passedUnder)
  await view('bridge')
  await page.keyboard.down('w')
  await wait(560)
  await page.keyboard.up('w')
  await idle()
  assert.ok((await stats()).travel>0)
  await view('gorge')
  for(const [width,height] of [[1440,810],[1050,760],[854,590],[640,820],[390,844],[320,718],[794,370]]){
    await page.setViewportSize({width,height})
    await wait(190)
    assert.ok(await page.evaluate(()=>{
      const boxes=[...document.querySelectorAll('.brand,.tools,section,.level,.walk')].map(e=>e.getBoundingClientRect())
      return boxes.every((a,i)=>a.left>=-.1&&a.right<=innerWidth+.1&&a.top>=0&&a.bottom<=innerHeight+.1&&
        boxes.slice(i+1).every(b=>a.left>=b.right||b.left>=a.right||a.top>=b.bottom||b.top>=a.bottom))
    }),'Layout overlap at '+width)
    if([390,794].includes(width))await shot('size-'+width)
  }
  await page.tap('[data-view=above]')
  await idle()
  assert.equal((await stats()).view,'above')
  assert.deepEqual(problems,[])
  console.log({built,check,modes,waterOnlyFrames:b.frames-a.frames})
} finally {
  await browser?.close()
  close()
}
