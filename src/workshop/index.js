import { rainBarrel, compostBin, clothesline } from './yard.js'
import { workshop } from './frame.js'
import { pool, poolFinish } from './pool.js'
import { roseArch, pavilion, shadeSail, bed, poolCoping } from './garden.js'
import { bench, table, parasol, lounge } from './furniture.js'
import { playTower, ladder, climbingNet, slide, balanceBeam, sandbox } from './play.js'

const constructors = {
  rainBarrel, compostBin, clothesline,
  roseArch, pavilion, shadeSail, raisedBed:bed, planter:bed, poolCoping, pool,
  bench, table, parasol, lounge, playTower, ladder, climbingNet, slide, balanceBeam, sandbox
}
export const axes = Object.keys(constructors)
const lengths={
  terraceStairs:[2,8], rotunda:[.5,100], shoreRamp:[1,12], culvert:[2.4,12], roadJunction:[5,24],
  rainBarrel:[.5,1.3], compostBin:[.6,6], clothesline:[1.2,12],
  roseArch:[.5,12], pavilion:[1.6,12], shadeSail:[1.5,10], raisedBed:[.5,10], planter:[.5,5],
  poolCoping:[1.3,25], pool:[4,25], bench:[.65,5], table:[.65,5], parasol:[1.2,6], lounge:[.62,8],
  playTower:[1.05,4], ladder:[.5,3], climbingNet:[.5,5], slide:[1.1,7], balanceBeam:[.6,8], sandbox:[1,6]
}
const choices={
  roseArch:{finish:['green','black','ivory']},
  pavilion:{roof:['clay','verdigris','slate'],railing:['both','left','right','none']},
  shadeSail:{fabric:['rust','sand','sage']},
  raisedBed:{finish:['cedar','green','charcoal']},
  planter:{finish:['cedar','green','charcoal']},
  poolCoping:{stone:['limestone','slate','sandstone']},
  pool:{floor:['flat','slope'],entry:['wide','ledge','corner','none'],finish:['mosaic','sand','basalt','terracotta'],
    stone:['limestone','slate','sandstone'],cover:['none','slatted']},
  bench:{frame:['wood','iron']},table:{frame:['wood','iron']},
  lounge:{frame:['wood','charcoal'],fabric:['rust','sand','sage']},
  parasol:{fabric:['rust','sand','sage']},
  playTower:{roof:['none','clay','verdigris','slate']},
  ladder:{rungs:['round','flat']},
  slide:{color:['rust','teal','honey']},
  balanceBeam:{section:['flat','round']},
  rainBarrel:{style:['oak','steel']}
}
export function axisLimits(kind) { return Object.hasOwn(lengths,kind)?[...lengths[kind]]:undefined }
export function build(kind,points,options,heightAt,site) {
  for(const [key,allowed] of Object.entries(choices[kind]??{})) {
    if(options[key]!==undefined&&!allowed.includes(options[key]))throw new RangeError('Choose '+key+' from '+allowed.join(', ')+'.')
  }
  for(const key of ['back','arms','stripes','soil','valance','handles','pipe','open']) {
    if(options[key]!==undefined&&typeof options[key]!=='boolean')throw new TypeError('Expected a boolean for '+key+'.')
  }
  if(options.endY!==undefined&&Math.abs(options.endY)>1e5)throw new RangeError('Use a local endY in metres.')
  const f=workshop(kind,points,options,heightAt)
  if (kind==='pavilion' && site?.water) f.water=(x,z)=>{
    const p=f.world([x,0,z])
    return site.water(p.x,p.z)
  }
  const [min,max]=axisLimits(kind)
  if(f.L<min-1e-6||f.L>max+1e-6)
    throw new RangeError('Choose an axis between '+min+' and '+max+' m for this structure.')
  constructors[kind](f,options,kind)
  const model=f.finish()
  if(kind==='pool')poolFinish(model.group,f,options)
  return model
}
