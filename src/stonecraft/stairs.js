import { Vector3 } from 'three'
import { assembler, dimension, swatch } from './solid.js'
import { railRun } from './rail.js'

const stone={
  sandstone:[0xc3ac85,0xcdb38c,0xbca987,0xb69b77,0xc5ac88],
  limestone:[0xcac5b9,0xc8beac,0xc8bfaf,0xe8dbc4,0xc4bda9]
}
const xyz=({x,y,z})=>({x,y,z})
const level=(y,x)=>typeof y==='function'?y(x):y
const between=(a,b,n)=>Array.from({length:n+1},(_,i)=>a+(b-a)*i/n)

// The first point is the centre of the bottom riser, the second the exit
// from the landing. The two retaining walls turn away from that same exit.
function survey(points,o,ground) {
  const [a,b]=points,L=Math.hypot(b.x-a.x,b.z-a.z)
  if(points.length!==2||L<2-1e-6||L>8+1e-6)throw new RangeError('Choose two points on a straight 2–8 m stair axis.')
  const dx=(b.x-a.x)/L,dz=(b.z-a.z)/L
  const p=(x,z,y)=>new Vector3(a.x+dx*x-dz*z,y,a.z+dz*x+dx*z)
  const grade=(x,z)=>{const q=p(x,z,0);return ground(q.x,q.z)}
  const width=dimension(o.width,1.9,.9,4.2),half=width/2
  const wingSize=dimension(o.wings,1.6,0,4)
  const wings=wingSize===0?0:Math.max(.35,wingSize)
  const target=dimension(o.targetRiser,.16,.12,.22)
  const samples=between(-half,half,Math.ceil(width/.18))
  const across=x=>Math.max(...samples.map(z=>grade(x,z)))
  const toe=across(0)+.01,desired=dimension(o.rise,1.44,.5,3)
  // Fit the flight above the sampled terrain. A landing that would disappear
  // into a bank is raised in full, with equal risers recalculated throughout.
  let rise=Math.max(desired,across(L)+.045-toe)
  const landing=Math.min(.8,L*.23)
  const run=L-landing
  let steps,going,riser
  for(let pass=0;pass<6;pass++){
    if(rise>3.65||rise>run*1.16+.2)throw new RangeError('Use a longer stair or reduce the bank height.')
    steps=Math.max(3,Math.min(24,Math.round(rise/target),Math.floor(run/.16)+1))
    riser=rise/steps
    going=run/(steps-1)
    let required=rise
    for(let i=0;i<steps;i++) {
      const stop=i===steps-1?L:(i+1)*going
      for(const x of between(i*going,stop,Math.max(2,Math.ceil((stop-i*going)/.18))))
        required=Math.max(required,(across(x)+.035-toe)*steps/(i+1))
    }
    if(required<=rise+1e-7)break
    if(pass===5)throw new RangeError('A high spot breaks through a tread. Ease the slope.')
    rise=required
  }
  const deckY=toe+rise
  const cheek=.32,lip=.12
  const top=x=>toe+riser+lip+(rise-riser)*Math.min(1,Math.max(0,x/run))
  const footings=[]
  function bed(x0,x1,z0,z1) {
    const contacts=[]
    for(const x of between(x0,x1,Math.ceil((x1-x0)/.32)))for(const z of between(z0,z1,Math.ceil((z1-z0)/.32)))
      contacts.push(p(x,z,grade(x,z)))
    const base=Math.min(...contacts.map(q=>q.y))-.095
    if(Math.max(...contacts.map(q=>q.y))>deckY+.04||deckY-base>7)
      throw new RangeError('The bank overruns the terrace. Reduce its span or raise the stair.')
    for(const q of contacts)footings.push({position:xyz(q),embed:q.y-base})
    return base
  }
  const foundation=bed(0,L,-half-cheek,half+cheek)
  const sides=[-1,1].map(sign=>{
    const z=sign*(half+cheek/2)
    const outer=sign*(half+cheek+wings)
    const [far,near]=[outer,sign*(half+cheek)].sort((a,b)=>a-b)
    const base=wings?bed(L-cheek,L,far,near):foundation
    return {sign,z,outer,near,far,base}
  })
  const stair={steps,riser,going,landing,rise,wings,run}
  const connectors=[['bottom',0,toe,-1],['top',L,deckY,1]].map(([id,x,y,sign])=>({
    id,position:xyz(p(x,0,y)),direction:{x:dx*sign,y:0,z:dz*sign},width
  }))
  return {a,L,p,half,width,stair,sides,cheek,top,deckY,toe,foundation,connectors,footings}
}

// One bevelled ashlar block, including wedges below the raked cap. Ring
// corners are evaluated on each real cut plane so changing the going cannot
// detach a post shoe or the first landing block.
function block(site,role,x0,x1,z0,z1,base,top,fields={},tone=1) {
  const {p,plan,palette}=site
  const m=site.member(role,fields,swatch(palette,plan.seed+plan.parts.length*991,tone))
  const e=plan.detail==='low'?0:Math.min(.01,(x1-x0)*.09,(z1-z0)*.09,
    (level(top,x0)-level(base,x0))*.18,(level(top,x1)-level(base,x1))*.18)
  const ring=(y,dy=0,inset=0)=>[[x0+inset,z0+inset],[x1-inset,z0+inset],
    [x1-inset,z1-inset],[x0+inset,z1-inset]].map(([x,z])=>p(x,z,level(y,x)+dy))
  const rings=e?[ring(base,0,e),ring(base,e),ring(top,-e),ring(top,0,e)]:[ring(base),ring(top)]
  const [a,b,c,d]=rings[0],[q,r,s,t]=rings.at(-1)
  m.quad(a,b,c,d,.84)
  m.quad(q,t,s,r,1.025)
  for(let i=1;i<rings.length;i++)for(let j=0;j<4;j++) {
    const u=rings[i-1],v=rings[i],k=(j+1)%4
    m.quad(u[j],v[j],v[k],u[k],i===1&&e?.78:.97)
  }
  return m.part.id
}

function retainingSide(site,side,options) {
  const {p,plan,L,cheek:w,top,foundation,stair:{run,going,wings}}=site
  const {sign,z,far,near,base,outer}=side
  const half=w/2, cap=.105
  const stations=between(0,run,Math.max(2,Math.round(run/.55)))
  stations.push(L)
  for(let i=1;i<stations.length;i++) {
    const a=stations[i-1],b=stations[i]
    const rows=Math.max(0,Math.floor((top(a)-cap-foundation-.09)/.225))
    let bed=foundation
    for(let j=0;j<=rows;j++) {
      const last=j===rows
      block(site,'cheek',a,b,z-half,z+half,bed,last?x=>top(x)-cap:bed+.225,{side:sign,course:j},.88)
      bed+=.225
    }
    block(site,'cheek-cap',a,b,z-half-.018,z+half+.018,x=>top(x)-cap,top,{side:sign},1.06)
  }
  if(wings) {
    const y=top(L)-cap
    const rows=Math.max(1,Math.round((y-base)/.218))
    const n=Math.max(1,Math.round(wings/.56))*2
    for(let j=0;j<rows;j++){
      const lo=base+(y-base)*j/rows,hi=base+(y-base)*(j+1)/rows
      for(let k=0;k<n;){
        const next=Math.min(n,k+(!k&&j%2?1:2))
        block(site,'wing',L-w,L,far+wings*k/n,far+wings*next/n,lo,hi,{side:sign,course:j},.92)
        k=next
      }
    }
    const cut=between(far+.018*sign,near+.018*sign,Math.max(1,Math.round(wings/.73)))
    for(let i=1;i<cut.length;i++)
      block(site,'wing-cap',L-w-.02,L+.02,cut[i-1],cut[i],y,top(L),{side:sign},1.05)
  }
  const style=options.railing??'iron'
  if(style==='none')return
  const route=between(Math.min(.13,going/2),run,Math.ceil(run/2.1)).map(x=>p(x,z,top(x)))
  route.push(p(L-half,z,top(L)))
  if(wings)for(const d of between(z,outer-sign*.09,Math.ceil(wings/2.1)).slice(1))route.push(p(L-half,d,top(L)))
  const spans=route.slice(1).map((q,i)=>({from:xyz(route[i]),to:xyz(q)}))
  const rail=railRun(site,{style,height:dimension(options.railingHeight,.87,.62,1.3)},spans)
  plan.rails.push({...rail,side:sign})
}

export function build(kind,points,o,heightAt=()=>0) {
  const detail=o.detail??'full',stoneType=o.stone??'sandstone'
  if(!Object.hasOwn(stone,stoneType))throw new RangeError('Choose limestone or sandstone.')
  if(!['iron','cross','pipe','none'].includes(o.railing??'iron'))throw new RangeError('Choose iron, pipe, cross or no railing.')
  const site=survey(points,o,heightAt)
  const {p,stair,footings,connectors,deckY,width,half,foundation,toe,L}=site
  const plan={kind,anchors:points,closed:false,axisLength:L,seed:o.seed??1,width,detail,deckY,
    stair,footings,connectors,surfaces:[],parts:[],rails:[]}
  const builder=assembler(plan,p(0,0,toe))
  Object.assign(site,{plan,member:builder.member,palette:stone[stoneType]})
  for(let i=0;i<stair.steps;i++){
    const last=i===stair.steps-1
    const a=i*stair.going,b=last?L:a+stair.going
    const y=last?deckY:toe+stair.riser*(i+1)
    const thick=Math.min(.084,stair.riser*.61)
    block(site,'riser',a,b,-half,half,foundation,y-thick,{step:i},.82)
    const role=last?'landing':'tread'
    const id=block(site,role,a-.023,b,-half,half,y-thick,y,{step:i},1.07)
    plan.surfaces.push({id,role,points:[[a,-half],[b,-half],[b,half],[a,half]].map(([x,z])=>xyz(p(x,z,y)))})
  }
  for(const side of site.sides)retainingSide(site,side,o)
  return builder.finish()
}
