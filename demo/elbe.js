import { buildStructure } from '../src/index.js'

// A small two-level garden inspired by the vineyards above the Elbe.
// Every transition uses a measured surface, the plan stays in metres.
// The axis through the gate, stairs and rotunda is world X = 0.
export const views={
  walk:['Stairs',[3.07,1.9,4.22],[-.1,2.35,-3.1],54,'terraceStairs'],
  lane:['Lane',[-4.82,1.63,10.48],[.35,1.98,4.65],43,'gardenPortal'],
  passage:['Passage',[0,1.11,6.17],[0,2.64,-3.75],57,'gardenPortal'],
  temple:['Rotunda',[3.28,3.14,-2.25],[0,3.99,-7.55],52,'rotunda'],
  cloister:['Arcade',[-3.06,3.11,-4.29],[-7,3.54,-8.14],48,'arcade'],
  lookout:['Lookout',[0,3.8,-5.54],[0,1.49,3.6],57,'gardenPortal'],
  site:['Site',[4.45,12.48,14.45],[0,1.67,-.37],50,'vineyardWall']
}
const centerZ=-7.55, topZ=-2.25, toe=1.65, gateZ=4.75
const level=()=>0
export function terracePlan() {
  const structures=[],recipes={}
  function place(kind,points,options,grade=level) {
    const axis=points.map(([x,z])=>({x,z}))
    const model=buildStructure(kind,axis,options,grade)
    if(!recipes[kind])recipes[kind]={points:axis,options,slope:0}
    structures.push(model)
    return model
  }
  const stair=place('terraceStairs',[[0,toe],[0,topZ]],{
    width:2.5,rise:1.84,wings:3.6,railing:'iron',railingHeight:.87,targetRiser:.17,seed:7
  })
  const upper=stair.plan.deckY-.015
  const exit=stair.plan.connectors.find(c=>c.id==='top').position
  const temple=place('rotunda',[[exit.x,centerZ],[exit.x,exit.z]],{
    steps:2,height:2.62,radius:2.12,roof:'verdigris',columns:8,seed:29
  },()=>upper)
  const pathEnd=centerZ+temple.plan.rotunda.outerRadius
  place('paving',[[0,topZ-.002],[0,pathEnd-.04]],{width:2.22,rows:4,slabLength:.58,seed:3},()=>upper)
  const gate=place('gardenPortal',[[-4.5,gateZ],[4.5,gateZ]],{
    openingWidth:2.15,openingHeight:2.71,gate:'double',door:'iron',gateAngle:90,secondAngle:90,
    parapet:'turned',railingHeight:.91,railBay:2.4,buttresses:false,finish:'rubble',height:3.25,width:.66,seed:147
  })
  place('paving',[[0,toe+.004],[0,5.925]],{width:2.075,rows:4,slabLength:.54,seed:41})
  place('paving',[[-17,7.53],[17,7.53]],{width:3.2,rows:8,slabLength:.56,seed:17})
  const stepEnd=stair.plan.width/2+.32+stair.plan.stair.wings
  for(const s of [-1,1]) {
    const ends=(l,r,z)=>s>0?[[l,z],[r,z]]:[[-r,z],[-l,z]]
    place('vineyardWall',ends(stepEnd,16,topZ+.16),
      {height:stair.plan.deckY+.12,width:.45,niches:s===1?'each':'none',buttresses:true,
        detail:'low',finish:'sandstone',parapet:'iron',railingHeight:.87,bay:3.4,seed:70+s})
    place('vineyardWall',ends(4.5,17,gateZ),{
      height:2.14,width:.59,finish:'rubble',detail:'low',niches:'none',buttresses:false,
      parapet:'iron',railBay:2.3,railingHeight:.93,seed:34+s
    })
    place('hedge',[[s*3.93,-1.36],[s*3.93,3.66]],{width:.68,height:.78,trim:.95,species:'boxwood',seed:19+s})
    place('hedge',[[s*1.74,2.28],[s*1.74,4.03]],{width:.42,height:.48,trim:.95,species:'boxwood',seed:29+s})
    place('edging',[[s*1.6,1.24],[s*1.6,-1.76]],{height:.095,width:.11})
  }
  place('arcade',[[-7.05,-3.7],[-7.05,-12.05]],{height:3.18,bay:2.8,seed:29,detail:'low'},()=>upper)
  place('balustrade',[[6.55,-4],[7.26,-7.4],[6.55,-11.2]],{height:1.07,bay:2.42,detail:'low',stone:'travertine'},()=>upper)
  place('terraceRail',[[-15,9.42],[15,9.42]],{height:.82,bay:2.46,style:'pipe',detail:'low'})
  const ground=(x,z)=>z<topZ+.135?upper:0
  return {structures,stair,gate,temple,upper,ground,recipes}
}

// The camera follows the built surfaces. Ease each height change over the
// length of approximately one stride, including the two circular stone steps.
export function walkRoute(site) {
  const {stair,temple}=site
  const stairs=stair.plan.surfaces.map(s=>({z:s.points[0].z,y:s.points[0].y}))
  const {center,stepRadii}=temple.plan.rotunda
  const steps=stepRadii.map((r,i)=>({z:center.z+r,y:temple.plan.stepHeights[i]}))
  const levels=[...stairs,...steps]
  const smooth=t=>{t=Math.min(1,Math.max(0,t));return t*t*(3-2*t)}
  const start=7.85,stop=center.z,travel=13,turn=3
  function pose(seconds) {
    const t=Math.max(0,Math.min(seconds/travel,1))
    // Smooth starts and stops, near-constant speed along the centre line.
    const u=t-Math.sin(t*2*Math.PI)/(2*Math.PI)*.32
    const z=start+(stop-start)*u
    let floor=.028,last=floor
    for(const level of levels) {
      floor+=(level.y-last)*smooth((level.z-z+.29)/.58)
      last=level.y
    }
    const pan=smooth((seconds-travel+.5)/(turn+.5)),yaw=Math.PI*pan
    const lift=smooth((4.8-z)/2.8)-smooth((-.65-z)/2.25)
    const y=floor+1.57
    // Finish opening both leaves before entering the swing of the gate.
    const gate=smooth((seconds-.08)/1.52)
    return {eye:[0,y,z],look:[Math.sin(yaw)*4,y+.22+.47*lift-1.04*pan,z-Math.cos(yaw)*4],gate}
  }
  return {duration:travel+turn,pose}
}

export function beds(site,plant,rand) {
  const {ground,temple}=site
  const put=(name,x,z,size,rotation)=>plant(name,x,z,size,rotation,ground(x,z))
  for(let i=0;i<11500;i++) {
    const x=(rand()-.5)*27,z=rand()*22-12,a=Math.abs(x)
    const high=z<topZ+.135,r=Math.hypot(x,z-centerZ)
    if(high&&(r<temple.plan.rotunda.outerRadius||a<1.12&&z>centerZ))continue
    if(!high&&(a<1.57&&z<toe||a<1.08&&z>=toe||z>5.92&&z<9.13))continue
    if(Math.abs(z-gateZ)<.37||Math.abs(z-topZ-.16)<.23)continue
    const bed=a<3.6&&z>topZ+.65&&z<4.2&&a>1.91
    const patch=high&&r>3.32&&r<4.43&&a>2
    const scale=.87+.24*Math.cos(2.4*x+z)+rand()*.45
    put('lawn',x,z,scale*(bed?1.26:1.73))
    if(i%4===0)put('meadow',x,z,scale*.71)
    if(bed||patch){
      if(i%19===0)put('shrubRose',x,z,scale*.88)
      if(i%7===0)put('lavender',x,z,scale*.98)
      if(i%2===0)put(i%8===0?'poppy':i%6===0?'cornflower':'oxeyeDaisy',x,z,scale*.89)
    }
  }
  for(const s of [-1,1]) {
    for(let i=0;i<15;i++) {
      const x=s*(1.63+rand()*2.9)
      put(i%5===0?'shrubRose':i%2?'woodFern':'lavender',x,5.16+rand()*.39,.79+rand()*.54)
      put(i%3?'woodFern':'bracken',s*(1.97+rand()*3.05),-1.6+rand()*.69,.51+rand()*.54)
    }
    put('climbingRose',s*1.66,5.12,s<0?1.14:.96,0)
    put('climbingRose',s*4.29,5.06,1.26,0)
    for(const z of [-3.75,-6.49,-9.3,-11.95])
      if(s===-1)put('climbingRose',-6.78,z,1.1,Math.PI/2)
  }
  // The host can replace these rose clumps with any guided climbing plant.
  for(const [i,guide] of temple.plan.guides.entries())if(i===2||i===5){
    const base=guide.points[0]
    plant('climbingRose',base.x,base.z,.78,-Math.atan2(base.z-centerZ,base.x),temple.plan.deckY)
  }
}
