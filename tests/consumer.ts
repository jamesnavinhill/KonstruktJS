import {Matrix4} from 'three'
import {createCoverRig,createGateRig,prepareStructure,describePlacement,spanBetween,approachTo,axisLimits,buildStructure,createFinishes,kinds,type Kind} from 'konstruktjs'
const path = [{x:0,z:0},{x:8,z:0}] as const
const model = buildStructure('pergola',path,{trellis:'both', height:2.55},(x,z)=>x*.02+z*.03)
const finishes = createFinishes({size:256})
finishes.apply(model.group, {wood:'#a67233'})
for (const part of model.plan.parts) console.log(part.role,part.bounds?.max.y)
const all: readonly Kind[]=kinds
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
model.dispose()
finishes.dispose()
