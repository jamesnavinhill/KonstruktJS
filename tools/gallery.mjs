import {chromium} from 'playwright'
import {mkdir, writeFile} from 'node:fs/promises'
import {serve} from './server.mjs'
import {catalog} from '../demo/catalog.js'

const terrace=process.argv.includes('--terrace'),courtyard=terrace||process.argv.includes('--courtyard'),garden=process.argv.includes('--garden')
const gorge=process.argv.includes('--gorge')
const {url,close}=await serve()
const browser=await chromium.launch(process.argv.includes('--chrome')?{channel:'chrome'}:{})
const width=Number(process.env.WIDTH)||960, height=Number(process.env.HEIGHT)||560
const output=process.env.OUT||'docs/media'
await mkdir(output,{recursive:true})
try {
  const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1})
  page.on('pageerror',e=>console.error(e.stack))
  page.on('console',m=>{if(['warning','error'].includes(m.type()))console.log(m.text().slice(0,600))})
  page.on('response',r=>{if(r.status()>=400)console.error(r.status(),r.url())})
  await page.goto(url+(gorge?'gorge.html?plate':garden?'garden.html?plate':terrace?'courtyard.html?plate&site=terrace':courtyard?'courtyard.html?plate':'?plate'))
  await page.waitForFunction(()=>Number(document.body.dataset.frames)>0,null,{timeout:45000})
  if(gorge)await page.waitForSelector('body[data-quality=fine]',{timeout:45000})
  const shots=process.argv.slice(2).filter(s=>!s.startsWith('--'))
  if(gorge&&!shots.length)shots.push('gorge','gorge-flood','gorge-refit')
  for(const shot of shots.length?shots:garden?['brook','roses','brush','play','kitchen','gate','gateOpen','robin','butterfly','meadow']:terrace?['walk','lane','passage','temple','cloister','lookout','site']:courtyard?['walk','arbor','arch','joint','site']:catalog.map(c=>c.kind)) {
    if(gorge)await page.setViewportSize({width:shot==='gorge'?Number(process.env.WIDTH)||1664:944,height:shot==='gorge'?Number(process.env.HEIGHT)||936:531})
    const [kind,mode='design',style='natural']=shot.split('-view-')
    const old=await page.evaluate(async ({kind,mode,style})=>{
      const n=Number(document.body.dataset.frames)
      if(document.getElementById('refit')) {
        document.getElementById('reset').click()
        if(kind!=='gorge') {
          const slider=document.getElementById('stage')
          slider.value='1.71'
          slider.dispatchEvent(new Event('input'))
          if(kind==='gorge-refit')document.getElementById('refit').click()
        }
        return n
      }
      if(window.shot){window.shot(kind);return n}
      if(kind==='prunings'){
        window.select('deadHedge')
        const {example}=await import('/demo/catalog.js')
        const input=example('deadHedge')
        input.options.style='prunings'
        window.viewer.build(input,true)
        window.viewer.frame(mode)
      } else {
        const [model,preset]=kind.split('-preset-')
        window.select(model,mode,preset)
      }
      window.viewer.setStyle(style)
      return n
    },{kind,mode,style})
    await page.waitForFunction(n=>Number(document.body.dataset.frames)>n,old)
    const path=output+'/'+(terrace?'elbe-':'')+shot
    const n=Number(process.env.SAMPLES)
    const png=(courtyard||garden)&&n>1?Buffer.from(await page.evaluate(([id,count])=>window.still(id,count),[kind,n]),'base64'):await page.screenshot()
    const result=await page.evaluate(async data=>{
      const img=new Image()
      img.src='data:image/png;base64,'+data
      await img.decode()
      const canvas=document.createElement('canvas')
      canvas.width=img.width;canvas.height=img.height
      canvas.getContext('2d').drawImage(img,0,0)
      return [canvas.toDataURL('image/webp',.94).split(',')[1],window.metrics]
    },png.toString('base64'))
    await writeFile(path+'.webp',Buffer.from(result[0],'base64'))
    if(process.env.PNG)await writeFile(path+'.png',png)
    if(courtyard||garden||gorge){console.log(shot);continue}
    const {triangles,sceneTriangles,calls,buildMs}=result[1]
    console.log(shot,triangles,sceneTriangles,calls,Math.round(buildMs)+'ms')
  }
} finally { await browser.close();close() }
