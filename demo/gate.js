import { buildStructure, createGateRig } from 'konstruktjs'

// The static fence provides all material batches. Only two pivots move while
// the gate opens. The visitor's capsule follows the very same hinge-to-tip lines.
export function gardenGate(scene,ground,finishes,prompt) {
  const x=13.14, half=2.14, width=2.54
  const source=buildStructure('yardFence',[{x,z:-half},{x,z:half}],
    {gate:'double',gateWidth:width,height:1.13,style:'picket',gap:.034},ground)
  finishes.apply(source.group,{wood:0xf9eedf})
  const rig=createGateRig(source)
  scene.add(rig.group)
  let u=0,goal=0
  function nearby(eye){return Math.hypot(eye.x-x,eye.z)<3.22&&eye.y<3.12}
  function blocks(px,pz){
    if(Math.abs(x-px)<.25&&Math.abs(pz)>width*.5-.135&&Math.abs(pz)<half+.225)return true
    for(const {hinge:a,tip:b} of rig.leaves) {
      const dx=b.x-a.x,dz=b.z-a.z
      const t=Math.max(0,Math.min(1,((px-a.x)*dx+(pz-a.z)*dz)/(dx*dx+dz*dz)))
      if((px-a.x-t*dx)**2+(pz-a.z-t*dz)**2<.215**2)return true
    }
    return false
  }
  function inSwing(eye){
    if(eye.x>x+.26||eye.x<x-width*.5-.2)return false
    return rig.leaves.some(({hinge:h})=>Math.hypot(eye.x-h.x,eye.z-h.z)<width*.5+.14)
  }
  function toggle(eye){
    if(!nearby(eye)||inSwing(eye))return
    goal=1-goal
  }
  function update(eye,dt) {
    const near=nearby(eye)
    if(prompt)prompt.hidden=!near
    const blocked=near&&inSwing(eye)
    if(near&&prompt){
      prompt.disabled=blocked
      prompt.textContent=blocked?'Step clear of the gate':goal?'Close gate · E':'Open gate · E'
    }
    if(goal===u||blocked)return false
    u=goal?Math.min(1,u+dt*1.14):Math.max(0,u-dt*1.14)
    const t=u*u*(3-2*u)
    rig.setAngles(94*t,91*t)
    return true
  }
  function pose(t){
    u=goal=Math.max(0,Math.min(1,t))
    rig.setAngles(94*u,91*u)
  }
  return {toggle,update,blocks,pose,get width(){return rig.clearWidth},get moving(){return u!==goal},
    dispose(){rig.group.removeFromParent();rig.dispose();source.dispose()}}
}
