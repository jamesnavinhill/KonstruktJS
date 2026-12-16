import * as T from 'three'
import { buildStructure, createTerrainMesh, createWalkSurface } from '../src/index.js'

import { bed } from './gorge-river.js'
export const span=[{x:-7.35,z:-4.4},{x:7.45,z:-4.4}]
export const jetty=[{x:-11.35,z:5.7},{x:-9.2,z:5.72},{x:-7,z:5.24},
  {x:-4.2,z:3.26},{x:-2.76,z:2.91},{x:-1.38,z:2.91}]

// The CPU and GPU share this geometry once. A more detailed rendering may
// replace the visible buffer later without ever replanting a post.
export function bankGeometry({positions,normals,indices}) {
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.BufferAttribute(positions,3))
  geo.setIndex(new T.BufferAttribute(indices,1))
  if(normals)geo.setAttribute('normal',new T.BufferAttribute(normals,3))
  else geo.computeVertexNormals()
  geo.computeBoundingBox()
  return geo
}

// Keep the initial collision surface. Accept a display refinement only if
// the same supports remain seated and the walking prism still fits.
export function checkDetail(site,geometries) {
  const meshes=geometries.map(geometry=>createTerrainMesh(geometry))
  let drift=0,reserve=Infinity
  for(const plan of [site.bridge.plan,site.rail.plan]){
    for(const {position:{x,y,z},embed} of plan.footings){
      const height=Math.max(bed(x,z),...meshes.map(m=>m.heightAt(x,z)??-Infinity))
      drift=Math.max(drift,Math.abs(height-y))
      reserve=Math.min(reserve,height-y+embed)
    }
  }
  const blocked=site.bridge.plan.surfaces.some(s=>
    meshes.some(m=>m.intersects(s.points,{below:s.below,above:site.bridge.plan.clearance.headroom})))
  return {accepted:!blocked && reserve>.01 && drift<.05,drift,reserve,blocked}
}

export function crossing(banks, level=0) {
  const meshes=banks.map(geometry=>createTerrainMesh(geometry))
  const ground=(x,z)=>Math.max(bed(x,z),...meshes.map(m=>m.heightAt(x,z)??-Infinity))
  const river={heightAt:bed,meshes,waterAt:()=>level}
  const walk=createWalkSurface(river)
  const builds=[], colliders=new Map()
  function place(id,kind,points,options,site=river) {
    const model=buildStructure(kind,points,options,site)
    builds.push(model)
    if(model.plan.surfaces?.length)colliders.set(id,walk.add(id,model.plan))
    return model
  }
  const bridge=place('bridge','suspensionBridge',span,{width:1.55,deckRise:.78,
    towerHeight:2.35,bay:.78,plankWidth:.21,gap:.021,sag:.72,seed:42})
  for (const [i,{position:{x,y,z},direction}] of bridge.plan.connectors.entries()) {
    const length=1.38
    const front={x:x+direction.x*length,z}
    place('stairs-'+i,'stoneStairs',[front,{x,z}],{width:1.47,endY:y})
  }
  const rail=place('rail','terraceRail',[{x:-11.75,z:-2.17},{x:-9.2,z:-1.85},{x:-7.65,z:-1.8},{x:-6.87,z:-2.55}],
    {bay:1.35,style:'iron',height:.96})
  const fixed=builds.length
  let pier, shelter, design
  // Survey a replacement before the old structure is taken out of service.
  function planPier(y=level) {
    const terrain={...river,waterAt:y}
    const next=buildStructure('boardwalk',jetty,{width:1.5,bay:1.88,deckRise:.18,
      railing:'both',railStyle:'cross',railingHeight:.91,freeboard:.63,maxGrade:.13,seed:28},terrain)
    const socket=next.plan.connectors.at(-1).position
    let house
    try {
      house=buildStructure('pavilion',[socket,{x:socket.x+3.26,z:socket.z}],
        {width:2.84,height:2.06,roof:'verdigris',rise:.86,deckRise:.22,freeboard:socket.y-y,seed:19},terrain)
    } catch (error) { next.dispose(); throw error }
    return {pier:next,shelter:house,design:y}
  }
  function closePier() {
    for (const id of ['pier','shelter']) {
      walk.remove(id)
      colliders.delete(id)
    }
  }
  function installPier(next) {
    closePier()
    const old=builds.splice(fixed,2,next.pier,next.shelter)
    pier=next.pier; shelter=next.shelter; design=next.design
    colliders.set('pier',walk.add('pier',pier.plan))
    colliders.set('shelter',walk.add('shelter',shelter.plan))
    for (const model of old)if(model!==pier&&model!==shelter)model.dispose()
  }
  installPier(planPier())
  return {builds,bridge,rail,walk,colliders,ground,meshes,river,planPier,closePier,installPier,
    get pier(){return pier},get shelter(){return shelter},get design(){return design},
    get level(){return level},setLevel(y){level=y},
    dispose(){walk.clear();for(const m of builds)m.dispose()}}
}
