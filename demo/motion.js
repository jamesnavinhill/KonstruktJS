import { createGateRig, createCoverRig } from '../src/index.js'
import { assembly, canAssemble } from './sequence.js'
const smooth=t=>t*t*(3-2*t)
const cycle=t=>smooth(Math.min(1,Math.min(t,1-t)*2.35))
export function motionName(model){
  const {plan}=model
  if(plan.cover)return 'Try cover'
  if(plan.gates?.[0]?.leaves?.length)return 'Swing gate'
  return canAssemble(model)?'Assemble':''
}
export function motionFor(model){
  const {plan}=model
  if(plan.cover){
    const rig=createCoverRig(model), start=plan.cover.progress, target=start<.5?1:0
    return {group:rig.group, dispose:rig.dispose, duration:5, get tip(){return rig.tip},
      set(t){rig.setProgress(start+(target-start)*cycle(t))}}
  }
  if(plan.gates?.[0]?.leaves?.length){
    const rig=createGateRig(model)
    const [a,b]=plan.gates[0].leaves.map(l=>l.angle)
    const swing=(angle,t)=>angle+((Math.abs(angle)>42?0:Math.min(92,plan.gates[0].maxAngle??105))-angle)*t
    return {...rig, duration:3.2,set(t){
      const f=cycle(t)
      rig.setAngles(swing(a,f),swing(b??a,f))
    }}
  }
  return {...assembly(model),duration:3.8}
}
