import { Group } from 'three'
import { createAssemblyRig } from '../src/index.js'

// Two overlapping trades on the same clock. While decking advances down
// the pier the pavilion posts can already go in at the far end.
const deck={
  pile:[0,.22,.30], tie:[.12,.21,.21], brace:[.12,.21,.21],
  bearer:[.14,.25,.28], joist:[.21,.23,.26], board:[.274,.277,.48,.103],
  railing:[.42,.233,.27]
}
const house={
  column:.29, joist:.413, 'deck-board':.506, 'column-base':.576, rail:.588, saltire:.625,
  tie:.637, 'long-header':.647, 'cross-header':.671, 'knee-brace':.705, rafter:.741,
  'end-fascia':.774, 'eaves-board':.79, 'roof-plane':.813, 'hip-plane':.82,
  'hip-rib':.86, 'standing-seam':.859, 'ridge-cap':.921
}
const unit=x=>Math.min(1,Math.max(0,x))
function motion(model,pavilion,progress) {
  const anchors=model.plan.anchors, a=anchors[0], b=anchors.at(-1), box=model.bounds
  return createAssemblyRig(model,{progress,timing({role,component,material,bounds},defaults){
    const {min,max}=bounds
    const along=unit(((min.x+max.x)/2-a.x)/(b.x-a.x))
    if(!pavilion){
      if(!deck[role])return defaults
      const [at,span,lift,duration=.08]=deck[role]
      const stagger=role==='railing'?({post:0,rail:.047,'cross-brace':.084,'post-cap':.10}[component]??.067):0
      return {start:at+span*along+stagger,duration,lift:component==='post'?.32:lift}
    }
    const across=unit(((min.z+max.z)/2-box.min.z)/(box.max.z-box.min.z))
    if(role==='ridge-cap')return {start:.92,duration:.08,lift:.29}
    return {
      start:Math.min(.912,(house[role]??.65)+along*(role==='deck-board'?.095:.05)+across*.013),
      duration:role==='column'?.145:role==='deck-board'?.081:.084,
      lift:role==='column'?.78:material==='roof'?.29:.38
    }
  }})
}

function pair(models,progress) {
  const pier=motion(models.pier,false,progress), roof=motion(models.shelter,true,progress)
  const group=new Group()
  group.add(pier.group,roof.group)
  return {group,total:pier.total+roof.total,
    set(t){pier.setProgress(t);roof.setProgress(t);return pier.placed+roof.placed},
    dispose(){group.removeFromParent();pier.dispose();roof.dispose()}}
}

export function pierMotion(from,to) {
  const outgoing=pair(from,1), incoming=from===to?outgoing:pair(to,0)
  const group=new Group()
  group.add(outgoing.group)
  if(incoming!==outgoing)group.add(incoming.group)
  let current=outgoing, elapsed=0, placed=outgoing.total
  const remove=.86, build=3.46
  function advance(dt) {
    elapsed+=dt
    const takingDown=elapsed<remove
    current=takingDown?outgoing:incoming
    outgoing.group.visible=current===outgoing
    incoming.group.visible=current===incoming
    placed=current.set(takingDown?1-elapsed/remove:unit((elapsed-remove)/build))
    return elapsed>=remove+build
  }
  advance(0)
  return {group,advance,get phase(){return elapsed<remove?'Dismantling':'Building'},
    get placed(){return placed},get total(){return current.total},
    dispose(){
      group.removeFromParent()
      outgoing.dispose()
      if(incoming!==outgoing)incoming.dispose()
    }}
}
