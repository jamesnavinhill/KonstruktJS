import {chromium} from 'playwright'
import {spawn,execFileSync} from 'node:child_process'
import {once} from 'node:events'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {serve} from './server.mjs'
import {kinds} from 'konstruktjs'

// A matched cut connects each growing model to the same construction at
// eye level. Each shot is sampled by elapsed time, independent of GPU speed.
const cuts=[
 {id:'brook',secs:2.8,eye:[4.6,1.52,5.55],to:[2.76,1.53,5.03],look:[-.7,1.16,-.28],at:[-1.6,1.14,-.38],fov:51,
   title:'KonstruktJS',caption:kinds.length+' procedural structures for Three.js',book:'Open source    /    MIT'},
 {kind:'archBridge',secs:2.8,arc:[.92,.28,.33,.23,.96],build:true,start:.11,
   title:'Arch bridge',caption:'198 parts in three mesh batches'},
 {kind:'boardwalk',secs:2.6,arc:[-.38,.14,.67,.91,.94],bend:true,slope:9,options:{width:1.55,deckRise:.63,railStyle:'cross'},
   title:'Boardwalk',caption:'Bend the path across a slope'},
 {kind:'pergola',secs:3.1,arc:[-.64,-.21,.23,.39,1.04],build:true,
   title:'Timber pergola',caption:'Posts, braces and notched rafters'},
 {id:'roses',secs:2.3,eye:[-12.72,1.55,.65],to:[-10.74,1.57,.14],look:[-7.95,1.69,-.32],at:[-6.42,1.72,-.44],fov:55,
   title:'Rose walk',caption:'Climbing roses from WeedsJS'},
 {kind:'wattle',secs:2.25,eye:[2.15,1.31,1.22],to:[.62,1.10,1.25],look:[.52,.55,-.26],at:[-.61,.51,-.39],fov:36,build:true,start:.44,close:true,
   title:'Wattle fence',caption:'Weave each rod around the uprights'},
 {kind:'deadHedge',secs:2.5,arc:[.74,.22,.33,.19,.91],build:true,start:.09,
   title:'Dead hedge',caption:'Stack forked branches between paired stakes'},
 {id:'brush',secs:1.9,eye:[-4.68,1.37,-4.89],to:[-5.77,1.12,-4.64],look:[-7.45,.82,-3.39],at:[-7.91,.73,-3.37],fov:43,
   title:'Along the hedgerow',caption:'New branches rest on the ones below'},
 {kind:'wall',secs:2.6,arc:[.50,-.22,.27,.12,1.01],build:true,start:.08,
   title:'Stone arch',caption:'Fit the courses around an opening'},
 {id:'passage',terrace:true,secs:2.75,eye:[0,1.31,7.47],to:[0,1.27,3.98],look:[0,1.98,-3.1],at:[0,2.69,-3.8],fov:57,
   title:'The Elbe terrace',caption:'A double gate beneath a fixed fanlight'},
 {id:'temple',terrace:true,secs:2.25,eye:[3.58,3.38,-2.14],to:[1.15,3.09,-1.69],look:[0,3.92,-7.77],at:[0,3.84,-7.56],fov:52,
   title:'Garden rotunda',caption:'One axis through the steps and colonnade'},
 {id:'gate',secs:2.6,eye:[15.9,1.49,.21],to:[12.00,1.61,.12],look:[12.28,1.12,-.07],at:[7.01,1.56,-.11],fov:54,
   title:'Garden gate',caption:'Two leaves on independent hinges'},
 {kind:'playTower',secs:2.25,arc:[-.78,-.32,.19,.38,1.02],build:true,start:.07,
   title:'Play tower',caption:'Connect the bridge, net and slide'},
 {id:'play',secs:2.5,eye:[6.23,2.38,-.75],to:[9.54,2.61,-.58],look:[8.32,1.72,-7.77],at:[8.78,1.77,-7.6],fov:50,
   title:'The play yard',caption:'Two towers at different heights'},
 {kind:'pool',secs:2.75,arc:[.55,.13,.61,.88,.93],cover:[.97,.05],
   title:'Swimming pool',caption:'A sloping floor and a rolling cover'},
 {kind:'pool',secs:2.15,eye:[5.23,1.26,2.81],to:[4.38,.83,2.89],look:[3.80,.31,1.54],at:[3.89,.34,1.67],fov:39,cover:[.08,.88],close:true,
   title:'Cover detail',caption:'Each slat follows the changing roll radius'},
 {id:'robin',secs:2.1,eye:[.41,.108,.13],to:[.32,.080,.315],look:[.0,-.013,.002],fov:34,start:2.5,
   title:'A perch for animaJS',caption:'The robin stands on a generated post cap'},
 {id:'brook',secs:3.2,eye:[1.49,1.22,5.03],to:[3.88,1.96,5.43],look:[-1.43,1.19,-.2],at:[-1.23,1.21,-.18],fov:51,
   title:'KonstruktJS',caption:'github.com/maxliebscher/KonstruktJS',book:'Three.js    /    MIT'}
]
const args=process.argv.slice(2)
const only=args.find(f=>f.startsWith('--only='))?.slice(7).split(',').map(Number)
const preview=args.includes('--preview'), loop=args.includes('--loop'), poster=args.includes('--poster')
const draft=args.includes('--draft'), clean=args.includes('--clean')
const fps=loop?8:draft?24:60
const width=loop?864:preview?864:draft?960:1920,height=width*9/16
const output='test-results/'
await mkdir(output,{recursive:true})
const name=output+'KonstruktJS'+(draft?'-draft':clean?'-clean':'')+'.mp4'
const plan=poster?[cuts[0]]:only?only.map(n=>cuts[n-1]):loop?[0,1,3,4,6,8,9,10,11,14,15].map(i=>cuts[i]):cuts
const title='KonstruktJS · Procedural structures for Three.js'
const credit=await Promise.all(['LICENSE','docs/SPLIT-RAIL-LICENSE.txt'].map(f=>readFile(f,'utf8')))
if(args.includes('--post')){
  const final=output+'KonstruktJS-post.mp4'
  ff(['-i',output+'KonstruktJS.mp4','-an','-map_metadata','0','-threads','5',
    '-preset','medium','-c:v','libx264','-crf','19','-maxrate','14M','-bufsize','20M',
    '-pix_fmt','yuv420p','-profile:v','high','-level:v','4.2','-g','120',
    '-color_primaries','bt709','-color_trc','bt709','-colorspace','bt709','-movflags','+faststart',final])
  console.log(final)
  process.exit(0)
}
const {url,close}=await serve(0)
let browser,pipe,done
const errors=[],samples=[],manifest=[]
let total=0
function ff(args,buf){
  return execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y',...args],{windowsHide:true,input:buf,maxBuffer:16000000})
}
try{
  browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--force_high_performance_gpu','--disable-background-timer-throttling']})
  const pages=new Map()
  async function get(shot){
    const path=shot.kind?'?':shot.terrace?'courtyard.html?site=terrace&':'garden.html?'
    if(pages.has(path))return pages.get(path)
    const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1})
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
    page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())})
    page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text().slice(0,700))}})
    await page.goto(url+path+'plate&movie')
    await page.waitForFunction(()=>Number(document.body.dataset.frames)>0,null,{timeout:60000})
    const driver=await page.evaluate(async({width,height})=>{
      const {film}=await import('./demo/take.js')
      window.film=film(width,height)
      const gl=document.querySelector('canvas').getContext('webgl2')
      return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)
    },{width,height})
    console.log(shot.kind?'Studio':shot.terrace?'Terrace':'Garden',driver)
    pages.set(path,page)
    return page
  }
  if(!preview&&!poster){
    const command=['-hide_banner','-loglevel','error','-y','-f','image2pipe','-vcodec','mjpeg','-framerate',String(fps),'-i','pipe:0','-an']
    if(loop)command.push('-filter_complex','[0:v]scale=496:279:flags=lanczos,split[a][b];[a]palettegen=max_colors=208:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=5:diff_mode=rectangle','-loop','0','docs/media/structure-loop.gif')
    else command.push('-c:v','libx264','-threads','4','-preset',draft?'veryfast':'fast','-crf',draft?'20':'16',
      '-vf','scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p',
      '-color_primaries','bt709','-color_trc','bt709','-colorspace','bt709','-movflags','+faststart',
      '-metadata','title='+title,'-metadata','artist=maxliebscher','-metadata','comment=KonstruktJS, WeedsJS and animaJS · MIT\n'+credit.join('\n'),name)
    pipe=spawn('ffmpeg',command,{windowsHide:true,stdio:['pipe','ignore','inherit']})
    done=once(pipe,'close')
    pipe.stdin.on('error',e=>errors.push(String(e)))
  }
  for(const [index,s] of plan.entries()){
    if(!s)throw Error('Unknown shot')
    const page=await get(s)
    await page.bringToFront()
    await page.evaluate(s=>window.film.select(s),s)
    const n=loop?9:Math.round(s.secs*fps)
    const line={shot:cuts.indexOf(s)+1,scene:s.kind??s.id,from:total,frames:n}
    manifest.push(line)
    const frames=poster?[Math.round(n*.56)]:preview?[0,.25,.5,.75,1].map(t=>Math.round(t*(n-1))):Array.from({length:n},(_,i)=>i)
    for(const i of frames){
      const u=i/(n-1),t=s.secs*u
      const data=await page.evaluate(([s,u,t,mode])=>window.film.frame(s,u,t,mode),[s,u,t,poster?'poster':loop||clean?'clean':'labels'])
      const jpg=Buffer.from(data,'base64')
      if(errors.length)throw Error(errors[0])
      if(preview)samples.push(jpg)
      else if(poster){
        await writeFile(output+'KonstruktJS.jpg',jpg)
        ff(['-f','image2pipe','-c:v','mjpeg','-i','pipe:0','-vf','scale=1280:720:flags=lanczos','-q:v','3','-frames:v','1','docs/media/cover.jpg'],jpg)
      }
      else if(!pipe.stdin.write(jpg))await once(pipe.stdin,'drain')
      total++
    }
    console.log(index+1,s.title,total,'frames')
  }
  if(preview){
    ff(['-f','image2pipe','-c:v','mjpeg','-i','pipe:0','-vf','scale=336:189,tile=5x'+plan.length+':padding=2:margin=2','-frames:v','1','-q:v','2',output+'preview.jpg'],Buffer.concat(samples))
    for(const [j,c] of plan.entries())await writeFile(output+'take-'+(cuts.indexOf(c)+1)+'.jpg',samples[j*5+2])
  }
  if(pipe){
    pipe.stdin.end()
    assert.equal((await done)[0],0)
    const file=loop?'docs/media/structure-loop.gif':name
    const info=JSON.parse(execFileSync('ffprobe',['-v','error','-show_entries','stream=codec_name,width,height,nb_frames,duration,pix_fmt,avg_frame_rate:format=size','-of','json',file],{windowsHide:true})).streams[0]
    assert.equal(Number(info.nb_frames),total)
    assert.equal(info.width,loop?496:width);assert.equal(info.height,loop?279:height)
    if(!loop){assert.equal(info.avg_frame_rate,fps+'/1');assert.equal(info.codec_name,'h264');assert.equal(info.pix_fmt,'yuv420p')}
    await writeFile(file.replace('docs/media/',output)+'.json',JSON.stringify({info,manifest,errors},null,2))
    console.log(info)
  }
  assert.deepEqual(errors,[])
} finally {
  if(pipe&&!pipe.stdin.writableEnded)pipe.stdin.end()
  await browser?.close()
  close()
}
