import { Group } from 'three'
import { buildStructure, spanBetween, approachTo } from 'konstruktjs'

// All dimensions are local metres. The caller owns the terrain and placement.
// Changing the elevation of one platform changes every bridge plank and approach.
export function playground(sampleGround=()=>0, detail='full') {
  const group=new Group(), models=new Map()
  group.name='Hazel play yard'
  const dispose=()=>{group.removeFromParent();for(const m of models.values())m.dispose();models.clear()}
  function add(id,{kind,points,options}){
    const model=buildStructure(kind,points,{...options,detail},sampleGround)
    models.set(id,model)
    group.add(model.group)
    return Object.fromEntries(model.plan.connectors?.map(c=>[c.id,c])??[])
  }
  function tower(id,x,options){
    return add(id,{kind:'playTower',points:[{x:x-.96,z:0},{x:x+.96,z:0}],options:{width:1.98,headroom:2.55,...options}})
  }
  try {
    const a=tower('lookout',-3.1,{height:1.24,roof:'clay',openings:['start','end','right']})
    const b=tower('landing',3.1,{height:1.48,roof:'none',openings:['start','right']})
    add('span',spanBetween('suspensionBridge',a.end,b.start,{width:1.08,sag:.26,towerHeight:1.92,bay:.55}))
    add('ladder',approachTo('ladder',a.start,.85,{width:.83}))
    add('net',approachTo('climbingNet',a.right,1.51,{width:1.48}))
    add('slide',approachTo('slide',b.right,3.06,{width:.86}))
    add('balance',{kind:'balanceBeam',points:[{x:-3.39,z:3.85},{x:-1.27,z:4.08}],options:{height:.31}})
    add('stumps',{kind:'steppingLogs',points:[{x:-.64,z:4.1},{x:.56,z:3.47},{x:1.02,z:2.56}],options:{diameter:.39,scatter:.18,spacing:.56}})
  } catch(error) {
    dispose()
    throw error
  }
  return {group,models,dispose}
}
