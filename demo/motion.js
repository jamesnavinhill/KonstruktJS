import { createGateRig, createCoverRig, createMotionRig } from '../src/index.js'
import { updateDoorClearance } from '../src/workshop/hinges.js'
const smooth=t=>t*t*(3-2*t)
const cycle=t=>smooth(Math.min(1,Math.min(t,1-t)*2.35))
export function gateSummary(gate,clearWidth=gate.clearWidth){
  return gate.width.toFixed(2)+' m between jambs · '+(clearWidth<.005?'Closed':clearWidth.toFixed(2)+' m clear')
}
export function motionName(model){
  const {plan}=model
  if(plan.cover)return 'Try cover'
  if(plan.gates?.[0]?.leaves?.length)return 'Swing gate'
  return fittingName(model)
}
// The studio owns one clock. A short demonstration ends exactly at the
// chosen recipe, including a door or shutter that was already open.
export function fittingName({plan}){
  if(plan.playFrame?.seats.length)return plan.playFrame.seats.length===1?'Try swing':'Try swings'
  if(plan.vault?.gates.some(g=>g.maxLift>0))return 'Move gates'
  if(plan.greenhouse?.door?.mode==='leaf'||plan.greenhouse?.vents.length)return 'Air out'
  return ''
}

function fittings(model){
  const rig=createMotionRig(model), {channels}=rig, {plan}=model
  const values={}, swing=plan.playFrame?.seats[0]
  // Two periods at the surveyed rope length. Taper the applied impulse
  // near both endpoints so a still seat starts and finishes at rest.
  const duration=swing?4*Math.PI*Math.sqrt(swing.ropeLength/9.81):5
  // Read only the active channels. A complete collision snapshot would
  // allocate boxes for every member just to display two measurements.
  function readout(){
    if(plan.vault)return 'Gate openings · '+channels.map(c=>c.value.toFixed(2)+' m').join(' / ')
    if(swing)return (channels.length===1?'Seat':'Seats')+' · '+channels.map(c=>Math.round(c.value)+'°').join(' / ')
    const door=plan.greenhouse.door
    const parts=channels.map(c=>(c.id==='door'?'Door ':'Vent ')+Math.round(c.value)+'°')
    if(door?.mode==='leaf')parts.unshift(updateDoorClearance(door,channels[0].value).clearWidth.toFixed(2)+' m clear')
    return parts.join(' · ')
  }
  return {...rig, duration, readout, setProgress(t){
    if(t===0||t===1){rig.reset();return}
    const phase=4*Math.PI*t, ramp=smooth(Math.min(1,8*Math.min(t,1-t)))
    for(const [i,c] of channels.entries()){
      const a=c.initial
      if(swing){
        const amplitude=Math.max(Math.abs(a),i?24:33)
        const impulse=Math.sqrt(amplitude*amplitude-a*a)*(i?-1:1)
        values[c.id]=a*Math.cos(phase)+impulse*Math.sin(phase)*ramp
      }else{
        const delay=channels.length>1?.18:0
        const local=Math.max(0,Math.min(1,(t-i*delay)/(1-delay)))
        const target=a>c.max/2?0:c.max
        values[c.id]=a+(target-a)*cycle(local)
      }
    }
    rig.set(values)
  }}
}
export function motionFor(model){
  if(fittingName(model))return fittings(model)
  const {plan}=model
  if(plan.cover){
    const rig=createCoverRig(model), start=plan.cover.progress, target=start<.5?1:0
    return {group:rig.group, dispose:rig.dispose, duration:5, get tip(){return rig.tip},
      setProgress(t){rig.setProgress(start+(target-start)*cycle(t))}}
  }
  if(plan.gates?.[0]?.leaves?.length){
    const rig=createGateRig(model), gate=plan.gates[0]
    const [a,b]=gate.leaves.map(l=>l.angle)
    const swing=(angle,t)=>angle+((Math.abs(angle)>42?0:Math.min(92,gate.maxAngle??105))-angle)*t
    // Keep the live clearWidth getter when adding the preview controls.
    return Object.assign(rig,{
      duration:3.2,
      readout:()=>gateSummary(gate,rig.clearWidth),
      setProgress(t){
        const f=cycle(t)
        rig.setAngles(swing(a,f),swing(b??a,f))
      }
    })
  }
}

// Export engine calls only. Timing belongs to the host application.
export function motionRecipe(model){
  const {plan}=model
  if(!motionName(model))return null
  if(plan.cover)return {factory:'createCoverRig',command:'rig.setProgress(0.5) // 0 to 1'}
  if(plan.gates?.[0]?.leaves?.length) {
    const angle=Math.min(65,plan.gates[0].maxAngle??105)
    return {factory:'createGateRig',command:'rig.setAngles('+angle+') // degrees'}
  }
  let values,unit='degrees'
  if(plan.vault){
    values=Object.fromEntries(plan.vault.gates.map((g,i)=>[g.id,i?0:Math.min(.4,g.maxLift)]))
    unit='metres'
  }else if(plan.playFrame){
    values=Object.fromEntries(plan.playFrame.seats.map((s,i)=>[s.id,i?-12:24]))
  }else{
    values=plan.greenhouse.door?.mode==='leaf'?{door:85}:{}
    plan.greenhouse.vents.forEach((v,i)=>{values['vent-'+i]=30})
  }
  return {factory:'createMotionRig',command:'rig.set('+JSON.stringify(values)+') // '+unit}
}
