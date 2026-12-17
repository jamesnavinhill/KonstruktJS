import {chromium} from 'playwright'
import {mkdir,readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {serve} from './server.mjs'
import {catalog,example,modelOptions,terrain} from '../demo/catalog.js'
import {buildStructure} from '../src/index.js'

const {url,close}=await serve(0,process.argv.includes('--dist'))
const browser=await chromium.launch(process.argv.includes('--chrome')?{channel:'chrome',args:['--enable-gpu']}:{})
const dir='test-results/'
await mkdir(dir,{recursive:true})
const failures=[]
const page=await browser.newPage({viewport:{width:1440,height:900},permissions:['clipboard-read','clipboard-write']})
page.setDefaultTimeout(10000)
page.on('pageerror',e=>{failures.push(e.message);console.error(e.stack)})
page.on('response',r=>{if(r.status()>=400)failures.push(r.status()+' '+r.url())})
page.on('console',m=>{if(m.type()==='error')failures.push(m.text())})
const shot=name=>page.screenshot({path:dir+name+'.png'})
const idle=async()=>{
  await page.waitForTimeout(380)
  const before=await page.getAttribute('body','data-frames')
  await page.waitForTimeout(390)
  assert.equal(await page.getAttribute('body','data-frames'),before,'Renderer continued while idle')
}
async function load(path='') {
  await page.goto(url+path)
  await page.waitForSelector('body[data-frames]')
  await idle()
}
try {
  await load()
  await shot('studio')
  assert.equal(await page.locator('.brand .walk').getAttribute('href'),'./garden.html')
  assert.ok(await page.locator('#export svg').count())
  await page.click('#stats')
  assert.equal(await page.locator('#parts b').evaluateAll(nodes=>nodes.reduce((total,n)=>total+Number(n.textContent),0)),160)
  await shot('parts')
  await page.click('#stats')
  await page.click('#browse')
  await shot('library')
  await page.click('#library [data-close]')
  await page.click('#edit')
  const box=await page.locator('#plan').boundingBox()
  const at=(u,v)=>[box.x+box.width*u,box.y+box.height*v]
  await page.click('#draw')
  await page.mouse.move(...at(.14,.55))
  await page.mouse.down()
  for(let i=1;i<=30;i++)await page.mouse.move(...at(.14+i*.024,.55-.17*Math.sin(Math.PI*i/30)))
  await page.mouse.up()
  assert.ok(await page.locator('#plan circle').count()>=3)
  const original=await page.locator('#plan circle').count()
  const anchor=await page.locator('#plan circle').nth(1).boundingBox()
  await page.mouse.move(anchor.x+8,anchor.y+8)
  await page.mouse.down()
  await page.mouse.move(anchor.x+8,anchor.y+26,{steps:4})
  await page.mouse.up()
  await page.click('#erase')
  assert.equal(await page.locator('#plan circle').count(),original-1)
  await page.click('#undo')
  assert.equal(await page.locator('#plan circle').count(),original)
  await idle()
  await shot('editor')
  await page.click('#apply')
  await page.waitForSelector('#draft',{state:'hidden'})
  await idle()
  await shot('curved')
  await page.click('#customize')
  const width=page.locator('[aria-label="Width"]')
  await width.focus()
  await width.press('ArrowRight')
  await page.click('#code')
  await shot('code')
  await page.click('#copyLink')
  await page.waitForFunction(()=>document.querySelector('#copyLink').disabled)
  const link=await page.evaluate(()=>navigator.clipboard.readText())
  const code=await page.textContent('#snippet')
  assert.ok(code.includes('2.25'))
  await load(new URL(link).search)
  await page.click('#code')
  assert.equal(await page.textContent('#snippet'),code)
  await page.click('#source [data-close]')
  await page.click('#customize')
  await page.click('#reset')
  await page.click('#collapse')
  const download=page.waitForEvent('download')
  await page.click('#export')
  const file=await download
  const glb=await readFile(await file.path())
  assert.equal(glb.readUInt32LE(0),0x46546c67)
  const json=JSON.parse(glb.subarray(20,20+glb.readUInt32LE(12)).toString())
  assert.ok(json.meshes.length>0&&json.images.length===2)
  assert.ok(!json.nodes.some(n=>n.name==='meadow'))
  console.log('GLB',glb.length,'bytes',json.meshes.length,'meshes')
  for(const entry of catalog) {
    await page.locator('#strip [data-kind="'+entry.kind+'"]').click()
    await page.waitForSelector('body[data-kind="'+entry.kind+'"]')
    await page.waitForTimeout(90)
    assert.equal(await page.textContent('#status'),'')
    if(process.argv.includes('--exports')) {
      const transfer=page.waitForEvent('download')
      await page.click('#export')
      const asset=await transfer
      const bytes=await readFile(await asset.path())
      assert.equal(bytes.readUInt32LE(8),bytes.length)
      const gltf=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString())
      const recipe=example(entry.kind)
      const build=buildStructure(entry.kind,recipe.points,modelOptions(recipe),terrain(recipe.slope,recipe.kind,recipe.points))
      assert.equal(gltf.meshes.length,build.stats.batches)
      let triangles=0
      for(const mesh of gltf.meshes)for(const prim of mesh.primitives){
        assert.ok(prim.attributes.NORMAL!==undefined&&prim.attributes.COLOR_0!==undefined)
        const a=gltf.accessors[prim.indices??prim.attributes.POSITION]
        triangles+=a.count/3
      }
      assert.equal(triangles,build.stats.triangles,entry.kind+' GLB must match its recipe')
      for(const {pbrMetallicRoughness:m} of gltf.materials)
        assert.ok((m.baseColorFactor??[]).every(v=>v>=0&&v<=1),entry.kind)
      assert.ok((gltf.images??[]).every(image=>image.bufferView!==undefined))
      build.dispose()
      await asset.delete()
    }
  }
  await idle()
  await page.click('#garden')
  await page.waitForFunction(()=>new URL(location.href).searchParams.get('garden')==='off')
  await page.reload()
  await page.waitForSelector('body[data-frames]')
  assert.equal(await page.getAttribute('#garden','aria-pressed'),'false')
  await page.click('#top')
  await page.click('#detail')
  await page.click('#fit')
  for(const [width,height] of [[1280,720],[390,844],[360,740]]) {
    await page.setViewportSize({width,height})
    await load()
    await shot('studio-'+width)
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    if(width<500){
      const frame=Number(await page.getAttribute('body','data-frames'))
      await page.click('#edit')
      await page.waitForFunction(old=>Number(document.body.dataset.frames)>old,frame)
      await idle()
      await shot('editor-'+width)
      await page.click('#cancel')
      await page.click('#browse')
      await shot('library-'+width)
      assert.ok((await page.locator('#find').boundingBox()).width>width*.72,'Search field clipped on mobile')
      await page.click('#cards [data-kind=hillside]')
      await idle()
      const strip=await page.locator('#strip').boundingBox()
      const active=await page.locator('#strip [aria-pressed=true]').boundingBox()
      assert.ok(active.x>=strip.x-1&&active.x+active.width<=strip.x+strip.width+1)
      await shot('hillside-'+width)
    }
  }
  await page.setViewportSize({width:1120,height:700})
  await page.goto(url+'example.html')
  await page.waitForTimeout(600)
  await shot('minimal')
  await load('courtyard.html')
  for(const id of ['arbor','arch','joint','site','walk']){
    const n=Number(await page.getAttribute('body','data-frames'))
    await page.click('[data-id="'+id+'"]')
    await page.waitForFunction(old=>Number(document.body.dataset.frames)>old,n)
  }
  await idle()
  await shot('courtyard')
  assert.deepEqual(failures,[])
  console.log('All',catalog.length,'examples, path gestures, code, restore, export, resize and idle rendering passed.')
} catch(error) {
  console.error(failures,await page.textContent('#status').catch(()=>''));await shot('failure');throw error
} finally { await browser.close();close() }
