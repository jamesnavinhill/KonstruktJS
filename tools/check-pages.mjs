import assert from 'node:assert/strict'
import {mkdir,readFile} from 'node:fs/promises'
import {chromium} from 'playwright'
import {serve} from './server.mjs'
import {catalog} from '../demo/catalog.js'

const mount='/KonstruktJS/'
const {url,close}=await serve(0,true,mount)
const errors=[]
let browser
try {
  await mkdir('test-results',{recursive:true})
  const readme=await readFile('README.md','utf8')
  const pages=Array.from(readme.matchAll(/https:\/\/maxliebscher\.github\.io\/KonstruktJS\/([^"\s)]*)/g),m=>m[1].replaceAll('&amp;','&'))
  const targets=new Set(pages)
  const base=new URL(url)
  const kinds=new Set()
  const check=async path=>{
    const route=new URL(path,url)
    assert.equal(route.origin,base.origin)
    assert.ok(route.pathname.startsWith(mount),path)
    const result=await fetch(route,{method:'HEAD'})
    assert.equal(result.status,200,path)
    if(route.searchParams.has('kind'))kinds.add(route.searchParams.get('kind'))
  }
  for(const path of targets)await check(path)
  assert.deepEqual(kinds,new Set(catalog.map(c=>c.kind)))
  for(const m of readme.matchAll(/src="(docs\/media\/[^"]+)"/g))await check(m[1])
  for(const path of ['docs/media/cover.jpg','docs/media/structure-loop.gif'])await check(path)
  assert.equal((await fetch(new URL('/',url))).status,404)
  console.log(targets.size,'README destinations under',mount)
  browser=await chromium.launch({channel:'chrome',args:['--enable-gpu']})
  const page=await browser.newPage({viewport:{width:1366,height:800}})
  page.setDefaultTimeout(25000)
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())})
  page.on('request',req=>{
    const p=new URL(req.url())
    if(p.protocol==='http:'||p.protocol==='https:'){
      if(p.origin!==base.origin||!p.pathname.startsWith(mount))errors.push(req.url())
    }
  })
  const shot=id=>page.screenshot({path:'test-results/pages-'+id+'.png'})
  const visible=async id=>page.locator(id).waitFor({state:'visible'})
  const idle=async()=>{
    await page.waitForTimeout(400)
    const n=await page.getAttribute('body','data-frames')
    await page.waitForTimeout(410)
    assert.equal(await page.getAttribute('body','data-frames'),n)
  }
  await page.goto(url+'?catalog')
  await visible('#library')
  assert.equal(await page.locator('#cards .card').count(),catalog.length)
  await page.fill('#find','swimming pool')
  await page.click('#cards [data-kind=pool]')
  await visible('body[data-kind=pool]')
  await idle()
  await shot('pool')
  assert.ok((await page.textContent('#summary')).includes('m³'))
  await page.click('#sequence')
  await visible('#sequence[aria-pressed=true]')
  await page.waitForTimeout(1100)
  await shot('roll')
  await visible('#sequence[aria-pressed=false]')
  await idle()
  await page.selectOption('[aria-label=Entry]','corner')
  await page.selectOption('[aria-label=Lining]','terracotta')
  await page.selectOption('[aria-label=Cover]','none')
  assert.ok(await page.locator('#sequence').isHidden())
  assert.ok(await page.locator('[aria-label=Closed]').isHidden())
  await page.click('#garden')
  await page.reload()
  await visible('body[data-kind=pool]')
  assert.equal(await page.inputValue('[aria-label=Entry]'),'corner')
  assert.equal(await page.inputValue('[aria-label=Lining]'),'terracotta')
  assert.equal(await page.getAttribute('#garden','aria-pressed'),'false')
  await idle()
  await shot('dry')
  await page.click('#garden')
  await page.goto(url+'?kind=pergola')
  await visible('#sequence')
  await page.click('#sequence')
  await page.waitForTimeout(1510)
  await shot('assemble')
  await page.click('#strip [data-kind=yardFence]')
  assert.equal(await page.textContent('#sequence span'),'Swing gate')
  await page.click('#sequence')
  await page.waitForTimeout(470)
  await page.click('#sequence')
  await idle()
  for(const width of [320,360,390,401,412,480,501,760,761,980,1024,1061,1280]){
    await page.setViewportSize({width,height:800})
    await page.goto(url+'?kind=pool')
    await visible('body[data-frames]')
    await page.waitForTimeout(175)
    assert.ok(await page.evaluate(()=>{
      const boxes=[...document.querySelectorAll('header > *')].map(e=>e.getBoundingClientRect())
      const button=document.querySelector('#sequence').getBoundingClientRect()
      const tools=document.querySelector('#tools').getBoundingClientRect()
      return boxes.slice(1).every((b,i)=>boxes[i].right<=b.left+.1)&&tools.right<button.left&&document.documentElement.scrollWidth<=innerWidth
    }),'Tool overlap at '+width)
    if([320,390,1024].includes(width))await shot('pool-'+width)
  }
  for(const pageName of ['courtyard.html?view=joint','garden.html?spot=gate']){
    await page.goto(url+pageName)
    await visible('body[data-frames]')
    await idle()
  }
  for(const gpu of [false,true]){
    await page.goto(url+'example.html'+(gpu?'?backend=gpu':''))
    await visible('canvas[data-ready]')
    const backend=await page.textContent('output')
    assert.ok(backend==='WebGL 2'||gpu&&backend==='WebGPU')
    console.log(gpu?'WebGPURenderer':'WebGLRenderer',backend)
    await shot(gpu?'gpu':'gl')
  }
  assert.deepEqual(errors,[])
  console.log('Mounted navigation, reel controls, covers, restore, mobile layouts and minimal scenes passed.')
} catch(error) {
  console.error(errors.slice(0,6))
  throw error
} finally {
  await browser?.close()
  close()
}
