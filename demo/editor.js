import {axisLimits} from '../src/index.js'
const $=id=>document.getElementById(id)
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const svg=$('plan')
const round=x=>Math.round(x*100)/100
const point=(x,z)=>({x:round(x),z:round(z)})
const clamp=(v,min,max)=>Math.max(min,Math.min(v,max))
function project(p,a,b) {
  const x=b.x-a.x,z=b.z-a.z
  const t=clamp(((p.x-a.x)*x+(p.z-a.z)*z)/(x*x+z*z||1),0,1)
  return point(a.x+x*t,a.z+z*t)
}
// Ramer–Douglas–Peucker leaves a few editable anchors after a brush stroke.
// Structure-scale regularisation still belongs to each planner.
function simplify(line,tolerance) {
  let index=0, gap=tolerance
  for(let i=1;i<line.length-1;i++){
    const d=dist(line[i],project(line[i],line[0],line.at(-1)))
    if(d>gap){gap=d;index=i}
  }
  if(!index)return [line[0],line.at(-1)]
  return [...simplify(line.slice(0,index+1),tolerance).slice(0,-1),...simplify(line.slice(index),tolerance)]
}

export function pathEditor(commit,notify,preview) {
  let axis,ring
  let points=[],history=[],selected=-1,drag=null,brush=false,active=false
  let timer, lastPath='', traceWidth=0
  function schedule() {
    const key=JSON.stringify(points)
    if(drag||key===lastPath)return
    lastPath=key
    clearTimeout(timer)
    timer=setTimeout(()=>{if(active&&!drag)preview(structuredClone(points))},120)
  }
  let cx=0,cz=0,spanX=0,spanZ=0,scale=1,ox=0,oz=0
  const x=p=>ox+p.x*scale, y=p=>oz+p.z*scale
  function save() {
    if(history.length>=60)history.shift()
    history.push(structuredClone(points))
    notify('')
  }
  function footprint() {
    if(!ring)return ''
    const [center,handle]=points
    const heading=Math.atan2(handle.z-center.z,handle.x-center.x)
    const dot=(r,angle)=>[x(center)+scale*r*Math.cos(angle),y(center)+scale*r*Math.sin(angle)]
    if(ring.route){
      const offset=heading-Math.atan2(ring.direction.z,ring.direction.x)
      const route=ring.route.map(p=>{
        const dx=p.x-ring.center.x,dz=p.z-ring.center.z
        return dot(Math.hypot(dx,dz),Math.atan2(dz,dx)+offset).map(round).join(',')
      }).join(' ')
      return '<polyline points="'+route+'" stroke="#b6cba8" fill="none" stroke-width="'+(scale*ring.laneWidth)+'" stroke-linejoin="round"/>'+
        '<polyline points="'+route+'" stroke="#53765a" fill="none" stroke-width="1.5"/>'
    }
    if(ring.sides){
      const corner=i=>heading+(2*i-1)*Math.PI/ring.sides
      const floor=Array.from({length:ring.sides},(_,i)=>dot(ring.deckRadius,corner(i)))
      const stair=ring.entrance
      const end=dist(ring.center,stair.threshold)
      const steps=Array.from({length:stair.stepCount+2},(_,i)=>{
        const start=stair.stairStartRadius
        const r=i===stair.stepCount+1?end:start+i*stair.stepDepth
        const [u,v]=dot(r,heading),w=.5*scale*stair.stairWidth
        const dx=w*Math.sin(heading),dz=w*Math.cos(heading)
        return 'M'+(u-dx)+' '+(v+dz)+'L'+(u+dx)+' '+(v-dz)
      }).join('')
      return '<polygon points="'+floor.join(' ')+'" fill="#cdd8bc47" stroke="#59765f"/><path d="'+steps+'" stroke="#59765f"/>'
    }
    if(ring.openingAngle){
      const half=ring.openingAngle*Math.PI/360
      const sector=(r0,r1,start,end)=>{
        const arc=(r,reverse)=>'A'+(r*scale)+' '+(r*scale)+' 0 '+(end-start>Math.PI?1:0)+' '+(reverse?0:1)+' '+dot(r,reverse?start:end)
        return 'M'+dot(r0,start)+'L'+dot(r1,start)+arc(r1,false)+'L'+dot(r0,end)+arc(r0,true)+'Z'
      }
      const a=heading-half,b=heading+half
      const radii=(start,n)=>Array.from({length:n+1},(_,i)=>start+i*ring.going)
      const bands=(rr,from,to)=>rr.slice(1).map((r,i)=>sector(rr[i],r,from,to)).join('')
      const path=ring.mode==='fan'?
        bands([ring.innerRadius,...radii(ring.innerRadius+ring.landingDepth,ring.steps),ring.entryRadius],a,b):
        bands(radii(ring.innerRadius,ring.steps),b,a+Math.PI*2)+
        bands([ring.innerRadius,...radii(ring.outerRadius,ring.entrySteps),ring.entryRadius],a,b)
      return '<path d="'+path+'" stroke="#59765f" fill="#cdd8bc47"/>'
    }
    const circles=ring.stepRadii.map(r=>'<circle cx="'+x(center)+'" cy="'+y(center)+'" r="'+(r*scale)+'" fill="#cdd8bc47" stroke="#59765f"/>')
    if(ring.arms){
      for(let i=0;i<ring.arms;i++){
        const angle=heading+i*Math.PI*2/ring.arms
        const [u,v]=dot(ring.outerRadius-.12,angle),[a,b]=dot(dist(center,handle),angle)
        circles.push('<line x1="'+u+'" y1="'+v+'" x2="'+a+'" y2="'+b+'" stroke="#b3c5a9" stroke-width="'+(scale*ring.overallWidth)+'"/>')
      }
      return circles.join('')
    }
    for(let i=0;i<ring.n;i++) {
      const [u,v]=dot(ring.radius,heading+(i+.5)*Math.PI*2/ring.n)
      circles.push('<circle cx="'+u+'" cy="'+v+'" r="'+(scale*ring.bearing)+'" fill="#56725a"/>')
    }
    const [u,v]=dot(ring.outerRadius+.18,heading)
    circles.push('<line x1="'+x(center)+'" y1="'+y(center)+'" x2="'+u+'" y2="'+v+'" stroke="#b86734" stroke-width="5"/>')
    return circles.join('')
  }
  function draw() {
    if(!active)return
    schedule()
    const width=svg.clientWidth,height=svg.clientHeight
    scale=Math.min((width-60)/spanX,Math.max(50,height-128)/spanZ)
    ox=width/2-cx*scale
    oz=height/2-cz*scale+6
    const path=points.map(p=>x(p)+','+y(p)).join(' ')
    let length=0
    for(let i=1;i<points.length;i++)length+=dist(points[i-1],points[i])
    const grid=scale>=20?scale:scale*5
    svg.innerHTML=`<defs><pattern id="grid" patternUnits="userSpaceOnUse" width="${grid}" height="${grid}" x="${ox}" y="${oz}">
      <path d="M0 ${grid}V0H${grid}" stroke="#244d3b" opacity=".21" fill="none"/></pattern></defs>
      <rect width="100%" height="100%" fill="url(#grid)"/>
      ${footprint()}
      <polyline points="${path}" fill="none" stroke="#cdd8bc" stroke-width="${Math.max(14,traceWidth*scale)}" stroke-linejoin="round" stroke-linecap="round"/>
      <polyline points="${path}" fill="none" stroke="#284b38" stroke-width="2.5" stroke-dasharray="6 4"/>
      ${brush&&drag?'':points.map((p,i)=>`<circle cx="${x(p)}" cy="${y(p)}" r="8" fill="${i===selected?'#bf7031':'#284b38'}" stroke="#fff" stroke-width="2"/>`).join('')}
      <text x="15" y="${height-52}" font-size="12" fill="#284b38">${length.toFixed(2)} m · ${points.length} points · ${scale>=20?1:5} m grid</text>`
    $('undo').disabled=!history.length
    $('erase').disabled=selected<0 || points.length<=2
    $('apply').disabled=points.length<2
    $('draw').setAttribute('aria-pressed',String(brush))
    $('hint').textContent=ring?.arms?'Move the centre or drag the first approach to resize and rotate all arms.':ring?'Move the centre or drag the second point to aim the entrance.':axis?'Drag either endpoint to rotate or resize · '+axis.join('–')+' m':brush?'Drag to draw a new path. Release near the start to close it.':'Drag a point to move it. Tap a segment to insert a point.'
  }
  function locate(e) {
    const rect=svg.getBoundingClientRect()
    return point((clamp(e.clientX-rect.left,10,rect.width-10)-ox)/scale,(clamp(e.clientY-rect.top,12,rect.height-12)-oz)/scale)
  }
  function nearest(p) {
    let pick=-1,best=19/scale
    points.forEach((q,i)=>{const d=dist(p,q);if(d<best){best=d;pick=i}})
    return pick
  }
  svg.onpointerdown=e=>{
    if(drag||e.button!==0)return
    const p=locate(e)
    if(brush) {
      save();points=[p];selected=0
    } else {
      selected=nearest(p)
      if(selected<0 && axis)return
      if(selected<0) {
        let best=16/scale
        for(let i=1;i<points.length;i++) {
          const d=dist(p,project(p,points[i-1],points[i]))
          if(d<best){selected=i;best=d}
        }
        if(selected<0){draw();return}
        save()
        points.splice(selected,0,p)
      } else save()
    }
    drag={id:e.pointerId,closed:points.length>3&&dist(points[0],points.at(-1))<.01}
    svg.setPointerCapture(e.pointerId)
    draw()
  }
  svg.onpointermove=e=>{
    if(e.pointerId!==drag?.id)return
    const p=locate(e)
    if(brush) {
      if(points.length<1200&&dist(points.at(-1),p)>.055)points.push(p)
    } else {
      if(ring&&selected===0)points[1]=point(points[1].x+p.x-points[0].x,points[1].z+p.z-points[0].z)
      points[selected]=p
      if(drag.closed && selected===0)points[points.length-1]={...p}
    }
    draw()
  }
  svg.onpointerup=e=>{
    if(e.pointerId!==drag?.id)return
    if(brush) {
      if(points.length<2)points=history.pop()
      else {
        if(points.length>=8&&dist(points[0],points.at(-1))*scale<17)points[points.length-1]={...points[0]}
        points=simplify(points,.085)
      }
      selected=-1
    }
    drag=null;brush=false
    draw()
  }
  svg.onpointercancel=()=>{if(drag){points=history.pop();drag=null;selected=-1;draw()}}
  $('draw').onclick=()=>{brush=!brush;selected=-1;draw()}
  $('erase').onclick=()=>{
    if(selected<0||points.length<=2)return
    save()
    const closed=points.length>3 && dist(points[0],points.at(-1))<.01
    points.splice(selected,1)
    if(closed&&selected===0)points[points.length-1]={...points[0]}
    selected=-1;draw()
  }
  $('undo').onclick=()=>{
    if(history.length){points=history.pop();selected=-1;brush=false;notify('');draw()}
  }
  const lock=state=>{
    clearTimeout(timer)
    active=state
    $('draft').hidden=!active
    document.body.classList.toggle('editing',active)
    $('orbit').setAttribute('aria-pressed',String(!active))
    $('edit').setAttribute('aria-pressed',String(active))
    for(const node of document.querySelectorAll('aside, footer, header .actions'))node.inert=active
    notify('')
  }
  $('cancel').onclick=$('orbit').onclick=()=>{if(active){lock(false);preview(null)}}
  $('apply').onclick=()=>{if(commit(points))lock(false)}
  window.addEventListener('keydown',e=>{
    if(!active||drag)return
    if(e.key==='Escape')$('cancel').click()
    if(e.key==='Delete'||e.key==='Backspace')$('erase').click()
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();$('undo').click()}
  })
  new ResizeObserver(draw).observe(svg)
  return function open(recipe,plan){
    if(active)return
    axis=axisLimits(recipe.kind,recipe.options)
    ring=plan?.rotunda?{...plan.rotunda,n:plan.columns.length,bearing:plan.columns[0].radius}:plan?.roundabout?
      {...plan.roundabout,stepRadii:[plan.roundabout.outerRadius,plan.roundabout.islandRadius]}:plan?.labyrinth??plan?.gazebo??plan?.radialSteps??null
    $('erase').hidden=$('draw').hidden=!!axis
    points=structuredClone(recipe.points)
    lastPath=JSON.stringify(points)
    traceWidth=plan?.road?.overallWidth??recipe.options.width??.16
    if(ring)traceWidth=.04
    history=[];brush=false;selected=-1;drag=null
    const xs=points.map(p=>p.x),zs=points.map(p=>p.z)
    cx=(Math.min(...xs)+Math.max(...xs))/2
    cz=(Math.min(...zs)+Math.max(...zs))/2
    spanX=Math.max(axis?3:11,Math.max(...xs)-Math.min(...xs)+2)
    spanZ=Math.max(4,traceWidth+2,Math.max(...zs)-Math.min(...zs)+2)
    if(ring){
      cx=points[0].x;cz=points[0].z
      const radius=ring.entrance?.threshold?dist(ring.center,ring.entrance.threshold):ring.entryRadius??ring.outerRadius
      spanX=spanZ=2*Math.max(radius+.7,dist(points[0],points[1])+.35)
    }
    lock(true);draw()
  }
}
