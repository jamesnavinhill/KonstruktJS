import { balustrades } from './balustrade.js'
import { estate } from './estate.js'
import { variant } from './presets.js'
import { rotundas } from './rotunda.js'
import { arcades } from './arcade.js'
import { vineyard } from './vineyard.js'
import { terraces, parapets } from './terraces.js'
import { crossings } from './crossings.js'
import { workshop } from './workshop.js'
import { wildwood } from './wildwood.js'
import { stonecraft } from './stonecraft.js'
import { vines } from './vines.js'
import { yardFence } from './yardFence.js'
// The studio stores just the recipe. No meshes or inferred support points are persisted.
const timber='Timber', stone='Stone', rail='Split rail', fence='Boundaries'
const range=(key,label,value,min,max,step=.05,unit='m')=>({key,label,value,min,max,step,unit})
const choice=(key,label,value,...values)=>({key,label,value,values})
const toggle=(key,label,value=false)=>({key,label,value})
const count=(key,label,value,min,max)=>range(key,label,value,min,max,1,'')
const width=(v=1.6,max=3,min=.6)=>range('width','Width',v,min,max)
const height=(v=1.15,min=.65,max=2)=>range('height','Height',v,min,max)
const bay=(v=2,min=1.2,max=3)=>range('bay','Bay length',v,min,max,.1)
const side=(key,label,v)=>choice(key,label,v,'left','right','both','none')
const panels=[range('trellisHeight','Panel height',1.35,.5,1.65),range('lattice','Lattice spacing',.30,.28,.72,.02)]
const railing=[side('railing','Railings','both'),choice('railStyle','Infill','cross','rail','cross','rope','picket','horizontal')]
const section=choice('section','Section','split','split','round','half','square')
const layers=count('layers','Layers',6,3,8)
const gate=[toggle('gate','Farm gate'),range('gateWidth','Gate width',1.8,.9,2.6,.1)]
const rails=count('rows','Rails',3,2,4)
const gap=range('gap','Clear gap',.07,.025,.15,.005)
const boundary=[height(),bay()]
const arch=[range('width','Wall thickness',.4,.2,.9),height(2.6,.5,4),range('openingWidth','Arch span',1.5,0,2.8,.1),range('blockLength','Block length',.6,.3,1.2),range('courseHeight','Course height',.2,.1,.4,.01),toggle('coping','Coping',true)]
const list=[
 ['pergola','Pergola',timber,7.8,[width(2.2,5,1.8),range('height','Clear height',2.5,2.2,3.4),bay(2.6,1.6,3.2),range('spacing','Roof spacing',.7,.28,.9,.02),side('trellis','Trellis','left'),side('plinth','Plinth','left'),choice('braces','Braces','all','all','alternate','ends','none'),{...panels[0],value:1},panels[1],range('plinthHeight','Plinth height',.5,.45,1.15)]],
 ['boardwalk','Boardwalk',timber,8,[width(1.6,4),range('deckRise','Deck lift',.85,.1,2),...railing,range('plankWidth','Plank width',.16,.08,.32,.01),choice('pattern','Decking','across','across','along')],1.3],
 ['shoreRamp','Shore ramp',timber,4.6,[width(1.6,3,.8),side('railing','Railings','both'),range('railingHeight','Rail height',.94,.8,1.2,.02)]],
 ['revetment','Timber revetment',timber,8,[range('height','Bank height',1.15,.45,3),range('bay','Pile spacing',1.5,.7,2.4,.1),choice('waterSide','Water side','right','right','left'),choice('pileShape','Piles','round','round','square'),range('embedDepth','Embedment',.55,.25,2)],.65],
 ['wall','Stone wall',stone,7.2,arch],
 ['roadJunction','T-junction',stone,7.6,[range('width','Street width',3.4,.8,8,.1),range('branchWidth','Branch width',1.8,.8,3.8,.1),choice('side','Branch side','right','right','left'),range('cornerRadius','Corner radius',.75,.15,1.8),choice('branchProfile','Branch','path','path','country'),range('branchLength','Branch length',3,1.8,8,.1),range('crossfall','Crossfall',.02,0,.08,.005,''),range('kerbHeight','Kerb rise',.135,.045,.24,.005)]],
 ['culvert','Box culvert',stone,5.6,[range('width','Road width',3.7,.8,8,.1),range('clearSpan','Clear span',1.45,.4,4),range('clearHeight','Clear height',1.05,.35,3.5),range('wingLength','Wing length',1,0,2.4,.2),range('skew','Skew',0,-30,30,1,'°'),choice('inlet','Inlet','left','left','right')]],
 ['skigard','Skigard',rail,9.6,[height(1.25,1,1.5),range('spacing','Stake spacing',.85,.7,1,.05),count('density','Density',2,1,3),...gate]],
 ['stairs','Timber stairs',timber,5.6,[width(1.5),range('rise','Added rise',2.1,.4,3.5,.1),range('targetRiser','Target riser',.17,.13,.21,.01),...railing]],
 ['chestnut','Chestnut fence',fence,6.6,[height(1.05,.45,2),{...gap,value:.05,max:.12},choice('binding','Binding','wire','wire','wood','rope'),bay(1.8,1.2,2.4)],.6],
 ['trellis','Trellis',timber,7.2,[...panels,bay(2.4,1.6,3.2),choice('plinth','Plinth','left','left','none'),range('plinthHeight','Plinth height',.5,.45,1.15)]],
 ['paving','Paving',stone,6.4,[width(1.65,4),count('rows','Rows',3,1,8),range('slabLength','Slab length',.62,.24,1.4,.02),range('gap','Joint width',.014,.002,.06,.002)],.95],
 ['drain','Channel drain',stone,4,[choice('cover','Cover','grate','grate','slot','open'),range('width','Width',.48,.28,.9,.02),range('depth','Min. depth',.22,.12,.65,.01),range('minFall','Min. fall',.01,0,.1,.005,''),choice('outlet','Outlet','auto','auto','start','end'),range('blockLength','Block length',.8,.4,1.5,.05)],.4],
 ['road','Road',stone,14,[choice('profile','Profile','street','street','country','path'),range('width','Carriageway',3.4,.8,8,.1),range('crossfall','Crossfall',.02,0,.08,.005,''),range('shoulderWidth','Shoulder',.32,0,1.44,.08),range('gutterWidth','Gutter',.22,.08,.5,.02),range('kerbHeight','Kerb rise',.135,.045,.24,.005),range('blockLength','Block length',.86,.32,1.5,.02)],1.55],
 ['stoneStairs','Stone steps',stone,4.2,[width(1.8,4),range('rise','Rise',1.25,.25,3),count('steps','Steps',8,2,24)]],
 ['stepping','Stepping stones',stone,6.2,[{...width(1.12,1.6),step:.01},range('spacing','Stride',.78,.45,1.6,.01),range('height','Thickness',.09,.02,.30,.01),range('scatter','Scatter',.42,0,1,.01,''),range('sizeVariation','Size variation',.38,0,1,.01,''),count('seed','Seed',1,1,100)],1.15],
 ['edging','Edging',stone,6,[range('width','Width',.18,.08,.4,.01),range('blockLength','Stone length',.45,.22,1.8,.01),range('height','Stone height',.23,.04,.35,.01),range('gap','Joint width',.012,.006,.06,.002)],1.25],
 ['ramp','Ramp',stone,6,[width(1.55,4),range('rise','Rise',.85,-2,2),range('slabLength','Slab length',.74,.24,1.4,.02),count('rows','Rows',2,1,6)],.65],
 ['platform','Platform',stone,4.8,[width(2.6,4),range('height','Ground clearance',.24,.03,1,.01),range('slabLength','Slab length',.74,.24,1.4,.02),count('rows','Rows',4,1,8)]],
 ['hillside','Hillside path',stone,9,[width(1.55,4),range('targetRiser','Target riser',.16,.10,.22,.01),range('slabLength','Slab length',.74,.24,1.4,.02),count('rows','Rows',2,1,6)],.77],
 ['post-rail','Post & rail',rail,10,[height(1.25,1,1.5),rails,bay(2.5,2,3),section,{...gate[0],value:true},gate[1]]],
 ['worm','Zigzag',rail,10,[layers,range('spread','Spread',.625,.45,.85,.025),section,...gate]],
 ['stake','Stake & rider',rail,10,[layers,section,...gate]],
 ['hybrid','Hybrid rail',rail,12,[layers,height(1.25,1,1.5),range('transition','Transition',50,35,65,5,'%'),...gate]],
 ['palisade','Palisade',fence,5.5,[choice('style','Profile','border','border','retaining','pointed','roll','split'),height(.8,.2,2.4),range('diameter','Diameter',.12,.05,.3,.01)],1.05],
 ['picket','Picket fence',fence,6,[...boundary,gap,toggle('gate','Garden gate',true),range('gateWidth','Gate width',1.25,.75,2),range('gateAngle','Swing',45,-100,100,5,'°')]],
 ['pointed','Pointed pickets',fence,6,[...boundary,gap]],
 ['ranch','Ranch fence',fence,7,[...boundary,rails],.7],
 ['rope','Rope fence',fence,6,[...boundary,rails],.8],
 ['cross','Crossbuck',fence,7,boundary],
 ['privacy','Privacy screen',fence,6,[height(1.8),bay()]],
 ['horizontal','Horizontal rails',fence,6,[...boundary,rails]],
 ['hedge','Hedge',fence,6,[choice('species','Species','hornbeam','hornbeam','yew','boxwood','cherry-laurel'),height(1.2),width(.6,1.6,.35),range('trim','Trim',.35,0,1,.05,''),range('growth','Growth',.6,.1,1,.05,'')],.9],
 ...wildwood,...crossings,...workshop,...yardFence,...vines,...stonecraft,...terraces,...estate,...balustrades,...arcades,...rotundas,
 ...vineyard.map(([kind,name,group,size,fields,bend])=>[
   kind,name,group,size,[...fields.slice(0,3),parapets()[0],...fields.slice(3,8),...parapets().slice(1),...fields.slice(8)],bend
 ])
]
// Keep frequently used profiles within reach on the first strip.
const featured=['pergola','deadHedge','archBridge','estateFence','gardenPortal','rotunda','vineyardWall','terraceStairs','pool','arcade','balustrade','terraceRail','playTower','courtWall','yardFence','pavilion','wattle','boardwalk','wall','skigard','stairs']
const rank=e=>featured.includes(e[0])?featured.indexOf(e[0]):featured.length
export const catalog = list.sort((a,b)=>rank(a)-rank(b)).map(([kind,name,family,length,fields,bend=0])=>({kind,name,family,length,fields,bend}))
export function example(kind,preset) {
  const entry=catalog.find(c=>c.kind===kind) ?? catalog[0]
  const {length,bend,fields}=entry
  const points=kind==='rotunda'?[{x:0,z:0},{x:0,z:length}]:(bend?[-1,-.5,0,.5,1]:[-1,1]).map(t=>({x:t*length/2,z:bend*(t*t-.5)}))
  const slopes={vineyardWall:10,balustrade:4.5,terraceRail:8,yardFence:6,courtWall:10,platform:12,hillside:7.5}
  return variant({kind:entry.kind,points,options:Object.fromEntries(fields.map(f=>[f.key,f.value])),slope:slopes[entry.kind]??0},preset)
}
export const terrain = (slope,kind) => (x,z=0) => x*slope/100+(kind==='courtWall'?z*.25:0)+(kind==='hillside'?Math.min(1.3,Math.max(0,(x+1.4)*.43)):0)
export const visible = (field,o) => {
  if ('crossfall' in o && ['gutterWidth','kerbHeight'].includes(field.key))return o.profile==='street'
  if('capThickness' in o && ['capThickness','capOverhang'].includes(field.key))return o.coping==='flat'
  if('clearSpan' in o&&'profile' in o){
    if(['rise','railingHeight','bay','plankWidth','gap'].includes(field.key))
      return o.profile==='timber'&&(field.key!=='railingHeight'||o.railing!=='none')
    if(['clearSpan','clearRise'].includes(field.key))return o.profile==='masonry'
    if(['parapet','parapetHeight'].includes(field.key))
      return o.profile==='masonry'&&o.railing!=='none'&&(field.key!=='parapetHeight'||o.parapet!=='none')
  }
  if (field.key==='gateWidth'||field.key==='gateAngle') return !!o.gate&&o.gate!=='none'
  if(field.key==='gap'&&o.style==='paddock')return false
  if(field.key==='rows'&&['picket','stake','board','paddock'].includes(o.style))return o.style==='paddock'
  if(field.key==='railingHeight'&&o.railing==='none')return false
  if(field.key==='door')return o.gate!=='none'
  if(field.key==='spacing'&&['pipe','cross','panel'].includes(o.style))return false
  if(field.key==='finial'||field.key==='plinth')return o.masonry!=='none'
  if((field.key==='railingHeight'||field.key==='railBay')&&'parapet' in o)return o.parapet!=='none'
  if(field.key==='progress')return o.cover==='slatted'
  if(field.key==='shallowDepth')return o.floor==='slope'
  if(field.key==='secondAngle')return o.gate==='double'
  if(field.key==='capOverhang'||field.key==='capStyle')return o.coping
  if(field.key==='postWidth'&&o.mount==='wall')return false
  if(field.key==='rows'&&o.infill==='net')return false
  if (['trellisHeight','lattice'].includes(field.key)) return o.trellis!=='none'
  if (field.key==='plinthHeight') return o.plinth!=='none'
  if (field.key==='railStyle') return o.railing!=='none'
  return true
}
