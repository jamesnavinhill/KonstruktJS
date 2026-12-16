import * as T from 'three'
import { buildStructure, createFinishes, prepareStructure } from 'konstruktjs'
import { gardenGate } from './gate.js'
import { playground } from './playground.js'
import { ground, bank } from './valley.js'

export function buildGarden(scene,prompt) {
  const finishes=createFinishes()
  const items=[], structures=[], obstacles=[], clearings=[],beds=[], disposers=[]
  const V=T.Vector3
  const p=(x,z)=>({x,z})
  function place(kind,line,options={},heightAt=ground) {
    const model=buildStructure(kind,line.map(([x,z])=>p(x,z)),options,heightAt)
    finishes.apply(model.group,{stone:0xf5ebd9,wood:0xeee7d9})
    scene.add(model.group)
    items.push(model)
    structures.push(model)
    disposers.push(model.dispose)
    return model
  }
  function block(x1,z1,x2,z2,width=.1) {
    const dx=x2-x1,dz=z2-z1,den=dx*dx+dz*dz||1
    obstacles.push({x1,z1,dx,dz,den,width})
  }
  function fence(kind,path,o,r=.17){
    const model=place(kind,path,o)
    for(let i=1;i<path.length;i++)block(...path[i-1],...path[i],r)
    return model
  }
  function clear(x,z,w,d){clearings.push({x,z,a:w/2,b:d/2})}

  const gate=gardenGate(scene,ground,finishes,prompt)
  disposers.push(gate.dispose)
  const span=3.12
  const bridge=place('archBridge',[[-span,0],[span,0]],{width:2.08,rise:.69,deckRise:.124,bay:1.04,railingHeight:.90,plankWidth:.17,gap:.009})
  for(const s of [-1,1])block(-span,s*.988,span,s*.988,.115)
  const {startY,endY,rise}=bridge.plan.profile
  const cap=bridge.plan.parts.filter(p=>p.role==='finial'&&p.bounds.max.z>0).sort((a,b)=>a.bounds.max.x-b.bounds.max.x)
  const perch=new T.Box3(cap.at(-2).bounds.min,cap.at(-2).bounds.max).getCenter(new V())
  perch.y=cap.at(-2).bounds.max.y
  const pergola=place('pergola',[[-11.36,0],[-5.08,0]],{width:2.76,height:2.5,bay:2.22,spacing:.41,
    trellis:'both',plinth:'both',plinthHeight:.47,trellisHeight:1.19})
  place('paving',[[-13.55,0],[-3.13,0]],{width:1.78,slabLength:.57,gap:.012,rows:4})
  for(const s of [-1,1])block(-11.45,1.38*s,-5,1.38*s,.19)
  place('roseArch',[[10.1,0],[11.52,0]],{width:1.84,height:2.54})
  for(const s of [-1,1])block(10.08,.92*s,11.57,.92*s,.07)

  fence('deadHedge',[[-11.24,-3.39],[-8.23,-3.41],[-6.3,-3.1],[-5.65,-2.36]],{height:1.03,width:.47,density:.99,spacing:.88,seed:113},.36)
  fence('wattle',[[-13.8,-7.2],[-10.6,-7.87],[-7.24,-7.52],[-5.62,-6.98]],{height:1.1,seed:13},.1)
  fence('livingWillow',[[-4.12,-6.78],[-3.26,-5.58],[-2.94,-4.05]],{height:1.72,seed:17},.22)
  fence('deadHedge',[[-10.54,2.38],[-8.36,2.34],[-6.07,2.38],[-5.26,2.74]],{style:'prunings',height:.77,width:.38,spacing:.75,seed:12},.22)
  fence('hurdle',[[-13.54,2.1],[-13.96,4.36],[-13.52,6.81]],{height:1.36,detail:'low'},.12)
  fence('dryStone',[[5.77,1.9],[5.87,2.98],[6.5,4.38],[7.35,5.51]],{height:.73,width:.53,seed:93},.26)
  fence('boulders',[[2.71,-4.35],[2.65,-6.17],[2.1,-8.71],[2.38,-10.65]],{width:.74,height:.6,spacing:.68,seed:412},.33)
  fence('fascine',[[-1.4,3.98],[-1.63,5.89],[-2.15,7.3]],{layers:1,diameter:.27,detail:'low'},.14)
  fence('post-rail',[[3.36,-11.43],[8.65,-11.96],[13.84,-11.48],[15,-7.36]],{rows:2,section:'round',height:1.2},.12)

  // Both towers and the suspended bridge are generated in one local frame.
  const play=playground((x,z)=>ground(x+8.5,z-8.28))
  play.group.position.set(8.5,0,-8.28)
  finishes.apply(play.group)
  scene.add(play.group)
  disposers.push(play.dispose)
  clear(8.5,-6.81,10.8,5.29)
  for(const m of play.models.values()){
    structures.push(m)
    if(m.plan.kind==='suspensionBridge')continue
    for(const part of m.plan.parts){
      if(!['tower-post','side-spar','stringer','balance-log','chute','stump'].includes(part.role))continue
      const {min,max}=part.bounds
      block(min.x+8.5,min.z-8.28,max.x+8.5,max.z-8.28,part.role==='chute'?.39:.12)
    }
  }
  const box=place('sandbox',[[13.4,-7.62],[15.27,-7.62]],{width:1.93})
  clear(14.32,-7.62,2.2,2.35)
  block(13.45,-7.62,15.2,-7.62,.93)

  const house=place('pavilion',[[8.6,6.26],[8.6,10.26]],{width:3.72,height:2.36,roof:'verdigris',deckRise:.22})
  clear(8.6,8.26,4.03,4.31)
  for(const s of [-1,1])block(8.6+s*1.74,6.37,8.6+s*1.74,10.12,.18)
  const floor=house.plan.surfaces[0].points[0].y
  const support=()=>floor
  place('table',[[8.61,7.44],[8.61,9.12]],{width:.84},support)
  block(8.61,7.44,8.61,9.12,.45)
  const bench=prepareStructure('bench',[p(-.87,0),p(.87,0)],{arms:false,frame:'wood'})
  const seats=bench.instantiate([-1,1].map(s=>({
    id:s>0?'west':'east',matrix:new T.Matrix4().makeRotationY(-s*Math.PI/2).setPosition(8.61+s*.96,floor,8.26)
  })))
  finishes.apply(seats.group)
  scene.add(seats.group)
  disposers.push(bench.dispose)
  for(const s of [-1,1])block(8.6+s*.96,7.4,8.6+s*.96,9.13,.25)

  fence('courtWall',[[-13.8,10.94],[-6.48,10.94]],{height:1.65,bay:2.3},.24)
  const barrel=place('rainBarrel',[[-12.58,10.18],[-13.37,10.18]],{fill:.71})
  block(-12.98,10.2,-12.98,10.2,.46)
  clear(-12.98,10.2,1.2,1.23)
  place('wireTrellis',[[-6.93,10.72],[-11.96,10.72]],{height:1.24,rows:4,mount:'wall',standOff:.16})
  place('compostBin',[[-4.61,10.08],[-4.6,7.64]],{bays:2,open:true})
  block(-4.6,7.57,-4.6,10.18,.59)
  clear(-4.6,8.86,1.4,2.68)
  for(const x of [-9.36,-6.61]) {
    const model=place('raisedBed',[[x-1.11,8.38],[x+1.11,8.38]],{height:.61,width:1.24})
    clear(x,8.38,2.46,1.48)
    block(x-1.1,8.38,x+1.1,8.38,.64)
    beds.push(model.plan.planting)
  }
  fence('yardFence',[[12.01,2.62],[11.89,5.46],[12.35,8.34]],{style:'stake',detail:'low',height:1.04},.096)
  for(const [x,z,r] of [[-5.4,-3.45,.32],[5.4,4.35,.32],[-11,8.5,.4],[12.6,-4.1,.27]])block(x,z,x,z,r)

  const noPlant=(x,z)=>clearings.some(q=>Math.abs(x-q.x)<q.a&&Math.abs(z-q.z)<q.b)
  function collision(x,z) {
    if(gate.blocks(x,z))return true
    if(Math.abs(x)>15.8||z< -12.8||z>12.54)return true
    if(Math.abs(z)>.83&&bank(x,z)<.06)return true
    for(const s of obstacles){
      const dx=x-s.x1,dz=z-s.z1,t=T.MathUtils.clamp((dx*s.dx+dz*s.dz)/s.den,0,1)
      if((dx-t*s.dx)**2+(dz-t*s.dz)**2<(.155+s.width)**2)return true
    }
    return false
  }
  function walkingHeight(x,z) {
    if(Math.abs(x)<span+.32&&Math.abs(z)<.91) {
      const t=T.MathUtils.clamp((x+span)/(span*2),0,1)
      const top=T.MathUtils.lerp(startY,endY,t)+rise*4*t*(1-t)
      return T.MathUtils.lerp(top,ground(x,z),T.MathUtils.smoothstep(Math.abs(x),span,span+.32))
    }
    if(Math.abs(x-8.6)<1.86&&Math.abs(z-8.26)<2.06)return floor
    return ground(x,z)+(Math.abs(z)<.89&&x< -3.1&&x> -13.6?.05:0)
  }
  return {gate,structures,items,play,perch,beds,pergola,barrel,box,noPlant,collision,walkingHeight,
    dispose(){for(const release of disposers)release();finishes.dispose()}}
}
