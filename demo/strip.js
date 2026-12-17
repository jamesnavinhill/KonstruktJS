// Touch keeps native horizontal scrolling and momentum. For mouse and pen,
// wait for clear movement so a click still reaches the original button.
export function bindStrip(strip) {
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  const limit=x=>Math.max(0,Math.min(x,strip.scrollWidth-strip.clientWidth))
  let gesture,suppress,frame=0

  function stop(){
    if(frame)cancelAnimationFrame(frame)
    frame=0
  }
  function coast(samples){
    const first=samples[0],last=samples.at(-1),dt=last.time-first.time
    if(reduced.matches||dt<12||performance.now()-last.time>90)return
    const velocity=Math.max(-2.5,Math.min(2.5,(first.x-last.x)/dt*.58))
    if(Math.abs(velocity)<.12)return
    const start=performance.now(),from=strip.scrollLeft
    const distance=limit(from+velocity*165)-from
    if(Math.abs(distance)<1)return
    function tick(now){
      const t=Math.min(1,Math.max(0,(now-start)/495))
      strip.scrollLeft=from+distance*(1-(1-t)**3)
      frame=t<1?requestAnimationFrame(tick):0
    }
    frame=requestAnimationFrame(tick)
  }
  function finish(e){
    if(!gesture||(e&&e.pointerId!==gesture.id))return
    const g=gesture
    gesture=null
    window.removeEventListener('pointermove',move,true)
    window.removeEventListener('pointerup',finish,true)
    window.removeEventListener('pointercancel',finish,true)
    strip.classList.remove('dragging')
    if(g.axis)suppress=g.id
    if(g.axis==='x'&&e?.type==='pointerup')coast(g.samples)
  }
  function move(e){
    const g=gesture
    if(!g||e.pointerId!==g.id)return
    const dx=e.clientX-g.x,dy=e.clientY-g.y
    if(!g.axis){
      if(Math.max(Math.abs(dx),Math.abs(dy))<6)return
      g.axis=Math.abs(dx)>=Math.abs(dy)?'x':'y'
      if(g.axis==='x'){
        strip.classList.add('dragging')
        // Window listeners also cover the initial movement off the strip.
        if(e.buttons&1)strip.setPointerCapture(e.pointerId)
      }
    }
    if(g.axis!=='x')return
    if(e.cancelable)e.preventDefault()
    strip.scrollLeft=limit(g.left-dx)
    const time=performance.now()
    g.samples.push({x:e.clientX,time})
    while(time-g.samples[0].time>90)g.samples.shift()
  }
  strip.addEventListener('pointerdown',e=>{
    if(gesture||!e.isPrimary||e.button!==0)return
    stop()
    suppress=null
    if(e.pointerType!=='mouse'&&e.pointerType!=='pen')return
    const x=e.clientX
    gesture={id:e.pointerId,x,y:e.clientY,left:strip.scrollLeft,samples:[{x,time:performance.now()}]}
    window.addEventListener('pointermove',move,true)
    window.addEventListener('pointerup',finish,true)
    window.addEventListener('pointercancel',finish,true)
  })
  strip.addEventListener('lostpointercapture',e=>{if(e.target===strip)finish(e)})
  window.addEventListener('blur',()=>{finish();stop()})
  strip.addEventListener('click',e=>{
    if(suppress==null||e.detail===0||(e.pointerId!=null&&e.pointerId!==suppress))return
    suppress=null
    e.preventDefault()
    e.stopImmediatePropagation()
  },true)
  strip.addEventListener('wheel',e=>{
    if(e.ctrlKey)return
    stop()
    if(Math.abs(e.deltaY)<=Math.abs(e.deltaX))return
    const unit=e.deltaMode===1?16:e.deltaMode===2?strip.clientWidth:1
    const next=limit(strip.scrollLeft+e.deltaY*unit)
    if(next===strip.scrollLeft)return
    e.preventDefault()
    strip.scrollLeft=next
  },{passive:false})
  return {stop}
}
