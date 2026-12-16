import {Matrix4} from 'three'
import {createAssemblyRig,type AssemblyStep} from 'konstruktjs'
import {createWetness as wetGPU} from 'konstruktjs/webgpu'
import {createTerrainMesh,createWalkSurface,createWetness,type Terrain} from 'konstruktjs'
import {createCoverRig,createGateRig,prepareStructure,describePlacement,spanBetween,approachTo,axisLimits,buildStructure,createFinishes,kinds,type Kind} from 'konstruktjs'
const path = [{x:0,z:0},{x:8,z:0}] as const
const model = buildStructure('pergola',path,{trellis:'both', height:2.55},(x,z)=>x*.02+z*.03)
const assembly=createAssemblyRig(model,{progress:.1,timing:(part,step)=>part.role==='rafter'?{lift:step.lift*.8}:undefined})
const phase:AssemblyStep=assembly.steps[0]
assembly.setProgress(phase.start)
const ratio:number=assembly.placed/assembly.total
// @ts-expect-error Progress changes are synchronised with the mesh by setProgress
assembly.progress=1
// @ts-expect-error Timing uses a normalised numeric fraction
createAssemblyRig(model,{timing:()=>({duration:'1s'})})
assembly.dispose()
const finishes = createFinishes({size:256})
finishes.apply(model.group, {wood:'#a67233'})
for (const part of model.plan.parts) console.log(part.role,part.bounds?.max.y)
const all: readonly Kind[]=kinds
const rock=createTerrainMesh(model.group)
const localToWorld=new Matrix4().makeRotationZ(Math.PI/2)
const localRock=createTerrainMesh(model.group,{localToWorld})
const localGround:number|null=localRock.heightAt(0,0)
const site:Terrain={heightAt:(x,z)=>-1-z*.05,waterAt:x=>x>1?0:null,meshes:[rock],ceiling:2}
const jetty=buildStructure('boardwalk',path,{maxGrade:.12,freeboard:.46,headroom:2},site)
const route=createWalkSurface(site,{stepHeight:.28})
const data=route.add('jetty',describePlacement(jetty.plan))
const hit:number|null=rock.heightAt(2,0)
const step:'walk'|'wade'|'swim'=route.sample(2,0,.47).mode
const raise:number=rock.lift(jetty.plan.surfaces![0].points,{below:.06,above:1.75})
const wet=createWetness(jetty.group,site.waterAt!,{strength:.64})
wet.update(0)
wet.dispose()
wetGPU(jetty.group,0,{localToWorld}).update(x=>x>.3?1:null).dispose()
route.remove('jetty')
jetty.dispose()
// @ts-expect-error Water queries return absolute metres or null
buildStructure('pavilion',path,{}, {heightAt:()=>0,waterAt:()=>false})
// @ts-expect-error Terrain contact and wetness are not interchangeable
buildStructure('archBridge',path,{}, {waterAt:0})
buildStructure('picket',path,{openings:[{widthM:1,leafMode:'open'}]})
buildStructure('stoneStairs',path,{steps:10})
// @ts-expect-error Unrecognised structure
buildStructure('statue',path)
// @ts-expect-error Options belong to the requested family
buildStructure('boardwalk',path,{courseHeight:.25})
// @ts-expect-error Unsupported side
buildStructure('pergola',path,{trellis:'end'})
const pool=buildStructure('pool',path,{entry:'ledge',floor:'slope',cover:'slatted',progress:.4})
const drum=createCoverRig(pool)
drum.setProgress(1)
const top:number|undefined=pool.plan.pool?.waterY
const tip:number|undefined=describePlacement(pool.plan).cover?.tip.y
// @ts-expect-error The slat rig requires the entire basin
createCoverRig(buildStructure('poolCoping',path))
drum.dispose()
pool.dispose()
const hinged=buildStructure('yardFence',path,{gate:'double'})
const rig=createGateRig(hinged)
rig.setAngles(95,55)
rig.dispose()
hinged.dispose()
const yard=prepareStructure('yardFence',path,{gate:'double',secondAngle:80})
const batch=yard.instantiate([{id:'gate',matrix:new Matrix4()}],'low')
batch.describe(0).colliders.map(({matrix})=>matrix.clone().invert())
const gap:number|undefined=batch.plan.gates?.[0].clearWidth
const deck=buildStructure('playTower',[{x:-1,z:0},{x:1,z:0}],{openings:['start','right']})
const [a,b]=deck.plan.connectors!
spanBetween('suspensionBridge',a,b,{sag:.22})
approachTo('ladder',a,.8,{rungs:'flat'})
describePlacement(deck.plan,new Matrix4())
const woody=buildStructure('livingWillow',path)
const p:[number,number][]|undefined=woody.plan.guides?.[0].path
const cap=buildStructure('courtWall',path,{capOverhang:.09})
const y:number|undefined=cap.plan.sections?.[0].right.plinthTopY
axisLimits('shadeSail')
// @ts-expect-error Gate type is specific to the yard fence planner
prepareStructure('yardFence',path,{gate:true})
// @ts-expect-error Rise belongs to the arch bridge
spanBetween('suspensionBridge',a,b,{rise:.3})
batch.dispose();yard.dispose();deck.dispose();cap.dispose();woody.dispose()
const shrine=prepareStructure('rotunda',path,{columns:8,steps:3,roof:'verdigris'})
const footprint:number|undefined=shrine.plan.rotunda?.outerRadius
const placed=describePlacement(shrine.plan)
const axis:number|undefined=placed.rotunda?.entrance.z
const landing:number|undefined=placed.rotunda?.steps.at(-1)?.y
const post=buildStructure('estateFence',path,{style:'scroll',gate:'double',masonry:'brick'})
const plinth:number|undefined=post.plan.bays?.[0].plinthTop
const opening=buildStructure('gardenPortal',path,{gate:'single',door:'green',parapet:'turned'})
const pivot=createGateRig(opening)
const jamb:number|undefined=opening.plan.portal?.sillY
const wall=buildStructure('vineyardWall',path,{parapet:'lattice',niches:'each'})
const coping:number|undefined=wall.plan.crowns?.[0].from.y
const arcade=buildStructure('arcade',path,{shape:'pointed',condition:'ruin'})
const offset:number|undefined=arcade.plan.arches?.[0].centerOffset
const flight=buildStructure('terraceStairs',path,{railing:'pipe'})
const run:number|undefined=flight.plan.stair?.run
const postY:number|undefined=flight.plan.rails?.[0].posts[1].position.y
// @ts-expect-error Keep a complete entrance bay on the centre axis.
buildStructure('rotunda',path,{columns:7})
// @ts-expect-error A recess is not a gate rig.
createGateRig(wall)
pivot.dispose();opening.dispose();shrine.dispose();post.dispose();arcade.dispose();flight.dispose();wall.dispose()
model.dispose()
finishes.dispose()
