import * as T from 'three'
import { buildStructure, createRainBarrelRig } from '../src/index.js'

// A small host, including the masonry, grate and streams. The two water
// sources come from the model's ports. The receiving surface moves with fill.
export function rainwater(s,percent){
  const barrel=buildStructure('rainBarrel',[{x:-.39,z:0},{x:.39,z:0}],{detail:s.detail,fill:.68})
  const view=createRainBarrelRig(barrel)
  const plan=s.model({...barrel,group:view.group,dispose(){view.dispose();barrel.dispose()}})
  const port=id=>plan.connectors.find(c=>c.id===id)
  const inlet=port('inlet'),pipe=port('discharge'),tap=port('outlet')
  const {base,height}=plan.barrel
  const stopAt=(plan.parts.find(p=>p.role==='bibcock').from.y-base.y)/height
  const {box,patch,ground,pin}=s
  ground(0,.15,2.54,2.14,0,-.045,.22)
  for(const z of [-.38,.38])for(const x of [-.36,.36])
    box(x,-.027,z,.713,.054,.753,x*z>0?0xc2b395:0xb8ab96)
  const bricks=[0xb17b5d,0xaa6843,0xba8159,0x985938,0xc17e51]
  for(let i=0;i<11;i++){
    const offset=i%2
    for(let j=0;j<6+offset;j++){
      const lo=Math.max(0,j-.5*offset),hi=Math.min(6,j+1-.5*offset)
      box((lo+hi-6)*.18,.027+i*.15,-.781,.36*(hi-lo)-.006,.144,.203,bricks[(3*i+2*j)%5])
    }
  }
  box(0,.771,-.799,2.149,1.628,.209,0x847465)
  box(0,1.651,-.772,2.26,.092,.289,0xcabb9d)
  const p=inlet.position
  box(p.x,p.y+.061,p.z-.055,.246,.122,.242,0x355449)
  box(p.x,p.y+.127,p.z-.055,.27,.021,.264,0x53756b)
  box(p.x,p.y-.268,(p.z-.68)/2,.072,.052,p.z+.68,0x514337)
  const x=tap.position.x,z=tap.position.z
  box(x,.004,z,.323,.012,.254,0x676454)
  box(x,.011,z,.278,.003,.214,0x252f2c)
  for(let i=-5;i<=5;i++)box(x+i*.024,.017,z,.012,.01,.217,0x746e5a)
  for(const sign of [-1,1])patch(sign*.98,-.045,.28,.39,1.54,24)

  const water=view.group.getObjectByName('water')
  water.material.color.setHex(0xc8fffb)
  water.material.roughness=.23
  const tube=new T.CylinderGeometry(1,1,1,12,10,true)
  const pos=tube.attributes.position,rest=pos.array.slice()
  pos.setUsage(T.DynamicDrawUsage)
  const stream=new T.Mesh(tube,new T.MeshStandardMaterial({color:0x87d9d3,roughness:.16,
    transparent:true,opacity:.81,depthWrite:false,side:T.DoubleSide}))
  stream.visible=false
  s.group.add(stream)
  const rings=[0,1].map(()=>{
    const ring=new T.Mesh(new T.RingGeometry(.92,1,44).rotateX(-Math.PI/2),
      new T.MeshBasicMaterial({color:0xddfff9,transparent:true,opacity:.58,depthWrite:false}))
    ring.visible=false
    s.group.add(ring)
    return ring
  })
  let time=0
  function stop(){
    stream.visible=false
    for(const ring of rings)ring.visible=false
  }
  function pour(outlet,destinationY,speed){
    const from=outlet.position,drop=from.y-destinationY+.004
    const radius=outlet.boreDiameter*.37
    stream.visible=true
    stream.position.set(from.x,from.y+.003-drop/2,from.z)
    stream.scale.set(radius,drop,radius)
    // Continuity under gravity. Keep the stream inside the lip even at
    // the widest point and only update this small host-owned mesh.
    for(let i=0;i<pos.count;i++){
      const u=.5-rest[i*3+1]
      const k=Math.pow(1+19.62*drop*u/(speed*speed),-.25)*(1+.04*Math.sin(16*u-time*13))
      pos.setX(i,rest[3*i]*k)
      pos.setZ(i,rest[3*i+2]*k)
    }
    pos.needsUpdate=true
    for(const [i,ring] of rings.entries()){
      const phase=(time*1.36+i*.5)%1
      ring.visible=outlet===pipe&&!!view.waterCenter
      ring.position.set(from.x,destinationY+.0015,from.z)
      ring.scale.setScalar(.019+.082*phase)
      ring.material.opacity=.65*(1-phase)
    }
  }

  pin(inlet.position,'Inlet',.02)
  pin(pipe.position,'74 mm bore',.01)
  pin(tap.position,'28 mm bore',.008)
  const level=pin(base,'Water level',.012)
  function update(value){
    view.setFill(value/100)
    level.position.copy(view.waterCenter??base)
    return view.waterCenter?Math.round(value)+'% full':'Empty'
  }
  s.labels.at(-1).label=update(percent)
  const motion={
    names:['Fill','Drain'],stop,
    get label(){return view.waterCenter?this.value+'% full':'Empty'},
    get value(){return Math.round(view.fill*100)},
    allowed(i){return i?view.fill>stopAt+.00001:view.fill<.94},
    step(i,dt){
      time+=dt
      const head=Math.max(0,view.fill-stopAt)
      const fill=i?Math.max(stopAt,view.fill-dt*.24*Math.sqrt(head)):Math.min(.94,view.fill+dt*.12)
      update(fill*100)
      if(i)pour(tap,.022,Math.max(.18,Math.sqrt(19.62*height*head)))
      else pour(pipe,view.waterCenter?.y??base.y+.024,1.18)
      return this.allowed(i)
    }
  }
  return {view:[.52,1.07,1],target:[0,.76,0],width:3.26,update,motion,
    near:[[.144,.145,.795],[0,.272,.51],38],
    reverse:[[.133,1.076,.042],[0,1.161,-.192],43],views:['Fit','Tap','Pipe']}
}
