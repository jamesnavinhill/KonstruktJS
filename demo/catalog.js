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
 ['vault','Masonry vault','Stonecraft',3.8,[choice('mode','Use','passage','passage','sluice'),range('width','Passage length',3.8,2.8,12,.1),range('springHeight','Spring line',1.65,.85,3.4),range('rise','Arch rise',.9,.3,2),range('wallThickness','Arch depth',.28,.18,.5,.01),range('pierWidth','Side piers',.44,.32,.9,.01),range('centerPierWidth','Middle pier',.56,.42,1.1,.01),range('gateHeight','Shutter',.9,.45,1.3),range('gateLift','Gate lift',0,0,.6,.01),toggle('splitGates','Separate gates'),range('secondLift','Second gate',0,0,.6,.01),range('wingLength','Wing walls',.9,.2,2.2),range('parapetHeight','Parapets',.75,0,1.15),choice('stone','Masonry','limestone','limestone','sandstone','brick')]],
 ['labyrinth','Stone labyrinth','Stonecraft',4.95,[count('circuits','Circuits',3,2,9),range('laneWidth','Clear lane',.72,.38,1.8,.01),range('width','Stone width',.22,.11,.38,.01),range('height','Stone height',.17,.09,.46,.01),range('blockLength','Block length',.39,.23,.7,.01),choice('hand','Entrance','right','right','left')]],
 ['bondedWall','Bonded masonry','Stonecraft',3.8,[choice('shape','Plan','bed','bed','backed','run','corner'),range('cells','Planting pockets',1,1,6,1,''),range('height','Height',.62,.26,2.7,.01),range('depth','Return depth',1.45,.81,4,.01),range('width','Wall thickness',.28,.16,.47,.01),range('bedHeight','Front height',.3,.16,.6,.01),choice('returnEnd','Corner','end','end','start'),choice('finish','Block','rubble','rubble','brick'),range('courseHeight','Course height',.17,.08,.36,.01),range('blockLength','Stone length',.44,.2,.9,.01),toggle('coping','Cap course',true),toggle('soil','Fill with soil',true),range('render','Lime coverage',0,0,1,.02,'')]],
 ['gazebo','Raised gazebo',timber,4,[choice('shape','Plan','octagon','octagon','hexagon','square'),range('radius','Corner radius',2.8,1.8,5),range('baseRise','Base rise',.58,.35,1.2,.01),count('steps','Minimum steps',3,1,6),range('stairWidth','Stair width',1.7,1,3.2),range('height','Eaves height',2.55,2.1,3.8),choice('roof','Roof finish','slate','slate','clay','shingle'),range('roofRise','Roof rise',1.05,.55,1.7),choice('infill','Woodwork','lattice','lattice','baluster','none'),choice('stone','Plinth','limestone','limestone','sandstone')]],
 ['stonePath','Fieldstone path',stone,6.6,[choice('profile','Surface','flags','flags','coursed','cobbles','earth','rill'),width(1.45,3.8,.65),range('stoneSize','Stone size',.54,.19,.9,.01),range('gap','Joint width',.014,.004,.05,.002),side('walls','Stone banks','none'),range('wallHeight','Bank height',.64,.35,1.8,.01),range('wallWidth','Bank width',.36,.3,.85,.01),range('waterDepth','Stream depth',.12,0,.4,.01)],.68],
 ['plaza','Paved square',stone,5.6,[choice('shape','Plan','rectangle','rectangle','corner','island','triangle','grate','parterre'),count('sectors','Beds',4,3,8),toggle('pedestal','Pedestal',true),choice('pattern','Mosaic','diamonds','diamonds','chevron','medallion','bond'),width(4,12,2),range('settSize','Sett size',.16,.09,.45,.01),range('openingRatio','Opening ratio',.44,.22,.62,.01,''),range('clearance','Lift',.035,.015,.15,.005)]],
 ['shelter','Timber shelter',timber,6.6,[choice('profile','Use','cycle','cycle','stop','shed','market'),width(3.2,8,1.8),choice('roofShape','Roof form','gabled','gabled','hipped'),choice('roof','Roof finish','slate','timber','clay','slate'),bay(2.2,.9,4),range('height','Crown height',3.3,2.7,6),range('eaveHeight','Eaves',2.3,1.7,2.9),toggle('stoneBases','Stone bases'),range('plinthHeight','Plinth',.1,0,.65),toggle('weatherboard','Rear boards',true),toggle('sideWalls','Side walls'),toggle('paving','Paving',true),toggle('racks','Bicycle racks',true),range('rackSpacing','Rack spacing',.95,.75,1.35)]],
 ['playFrame','Play frame','Play',3.8,[choice('mode','Frame','swing','swing','net','arch'),count('seatCount','Seats',2,1,2),range('angle','Swing angle',0,-45,45,1,'°'),range('topHeight','Beam height',2.35,2.1,2.8),range('frameDepth','Stance',2,1.4,2.8),range('seatWidth','Seat width',.48,.32,.7,.02),range('seatDepth','Seat depth',.28,.2,.4,.02),range('ropeLength','Hanging length',1.55,.9,1.85),range('seatSpacing','Seat centres',1.35,1.05,2),width(1.3,1.6,.8),range('deckHeight','Net height',.88,.45,1.3,.01),range('railHeight','Rail height',1.55,1.1,2.1),range('ropeSpacing','Mesh size',.25,.15,.4,.01),range('sag','Sag',.12,0,.3,.01),range('rise','Arch rise',.9,.3,1.7),range('rungSpacing','Rung spacing',.24,.16,.34,.01)]],
 ['radialSteps','Fan steps','Stonecraft',3.4,[choice('mode','Plan','fan','fan','amphitheater'),range('radius','Inner radius',.85,.75,1.5),count('steps','Steps',5,3,6),range('rise','Total rise',.9,.5,1.6),range('tread','Tread depth',.34,.28,.64,.02),range('openingAngle','Sector angle',100,80,120,5,'°'),range('landingDepth','Landing',.6,.45,1.3),choice('stone','Stone','limestone','limestone','sandstone')]],
 ['arborGate','Pergola gate',timber,1.58,[choice('gate','Gate','single','single','double','none'),choice('style','Infill','board','board','picket','stake'),range('gateAngle','First leaf',0,-90,90,5,'°'),range('secondAngle','Second leaf',0,-90,90,5,'°'),range('gateHeight','Leaf height',1.04,.7,1.48,.02),range('depth','Side depth',.86,.58,1.8,.02),range('height','Clear height',2.2,1.85,3.2),range('spacing','Rafter pitch',.43,.22,.85,.01),range('gap','Paling gaps',.03,.005,.12,.005),toggle('braces','Side crosses',true)]],
 ['timberBridge','Timber bridge',timber,6.8,[choice('style','Frame','covered','covered','truss','deck'),width(2,3,.8),range('deckRise','Deck lift',.38,.12,1.6,.02),range('bay','Bay length',1.7,.75,2.4),side('railing','Railings','both'),toggle('roof','Pitched roof',true),range('trussHeight','Truss height',1.25,.7,2.2),count('supportBents','Trestles',0,0,4),toggle('stairs','Approach steps'),range('plankWidth','Plank width',.18,.1,.32,.01),range('gap','Joint gap',.012,.006,.06,.002)]],
 ['greenhouse','Greenhouse',timber,5.6,[choice('profile','Frame','gable','gable','arched','tunnel'),choice('skin','Covering','glass','glass','film'),width(3.6,10,2),range('height','Ridge height',3.35,2.7,6),range('eaveHeight','Eaves',2.3,1.7,2.95),range('bay','Bay length',1.2,.6,3),range('plinthHeight','Plinth',.32,0,.8,.02),choice('door','Door','open','open','leaf','none'),choice('doorAt','Entrance','start','start','end'),range('doorAngle','Door angle',0,0,95,1,'°'),toggle('roofVents','Roof vent'),range('ventAngle','Vent angle',0,0,45,1,'°')]],
 ['basin','Stone basin',stone,3.8,[choice('shape','Basin shape','rectangle','round','octagon','rectangle','capsule','apse'),choice('source','Fitting','jet','none','wall','jet','tap'),range('width','Width',1.8,.8,6,.05),range('depth','Water depth',.29,.12,.65,.01),range('fill','Fill',.68,0,1,.01,''),choice('stone','Stone','limestone','limestone','sandstone','slate'),range('rimWidth','Rim width',.17,.1,.24,.01),toggle('entry','Entry steps'),choice('tapAt','Tap position','side','side','start','end'),toggle('slotDrain','Slot drain'),toggle('timberCoping','Timber insets'),range('courseHeight','Course height',.25,.09,.45,.01)]],
 ['roundabout','Roundabout',stone,9,[count('arms','Approaches',4,3,4),range('width','Approach width',3.4,1.8,5.2,.1),range('islandRadius','Island radius',2.1,.85,3),range('laneWidth','Ring width',3.35,2.4,4.2),choice('island','Island','gravel','gravel','paved','open'),choice('markings','Markings','zebra','zebra','none'),range('cornerRadius','Corner radius',1.65,.95,2.8),range('shoulderWidth','Shoulder',.45,0,1.125,.075)]],
 ['driveway','Twin-track driveway',stone,6.4,[range('trackWidth','Track width',.62,.4,1,.02),range('trackSpacing','Track centres',1.42,1.1,2,.02),range('slabLength','Slab length',1.25,.55,2.5),range('jointGap','Joint gap',.014,.004,.04,.002),range('thickness','Thickness',.14,.07,.30,.01),range('clearance','Lift',.012,.006,.06,.002)],.56],
 ['pergola','Pergola',timber,7.8,[width(2.2,5,1.8),range('height','Clear height',2.5,2.2,3.4),bay(2.6,1.6,3.2),range('spacing','Roof spacing',.7,.28,.9,.02),choice('canopy','Canopy','none','none','cloth'),choice('fabricColor','Fabric','terracotta','terracotta','sand','ivory','sage'),range('clothSagM','Cloth sag',.22,.08,.38,.01),toggle('stonePiers','Stone piers'),side('trellis','Trellis','left'),side('plinth','Plinth','left'),choice('braces','Braces','all','all','alternate','ends','none'),{...panels[0],value:1},panels[1],range('plinthHeight','Plinth height',.5,.45,1.15)]],
 ['boardwalk','Boardwalk',timber,8,[width(1.6,4),range('deckRise','Deck lift',.85,.1,2),...railing,range('plankWidth','Plank width',.16,.08,.32,.01),choice('pattern','Decking','across','across','along')],1.3],
 ['shoreRamp','Shore ramp',timber,4.6,[width(1.6,3,.8),side('railing','Railings','both'),range('railingHeight','Rail height',.94,.8,1.2,.02)]],
 ['revetment','Timber revetment',timber,8,[range('height','Bank height',1.15,.45,3),range('bay','Pile spacing',1.5,.7,2.4,.1),choice('waterSide','Water side','right','right','left'),choice('pileShape','Piles','round','round','square'),range('embedDepth','Embedment',.55,.25,2)],.65],
 ['wall','Stone wall',stone,7.2,arch],
 ['roadJunction','Road junction',stone,7.6,[count('arms','Arms',3,3,4),range('branchAngle','Branch angle',90,65,115,1,'°'),range('grade','Through grade',0,-.12,.12,.005,''),range('width','Street width',3.4,.8,8,.1),range('branchWidth','Branch width',1.8,.8,3.8,.1),choice('side','Branch side','right','right','left'),range('cornerRadius','Corner radius',.75,.15,1.8),choice('branchProfile','Branch','path','path','country'),range('branchLength','Branch length',3,1.8,8,.1),range('crossfall','Crossfall',.02,0,.08,.005,''),range('kerbHeight','Kerb rise',.135,.045,.24,.005)]],
 ['culvert','Box culvert',stone,5.6,[range('width','Road width',3.7,.8,8,.1),range('clearSpan','Clear span',1.45,.4,4),range('clearHeight','Clear height',1.05,.35,3.5),range('wingLength','Wing length',1,0,2.4,.2),range('skew','Skew',0,-30,30,1,'°'),choice('inlet','Inlet','left','left','right')]],
 ['skigard','Skigard',rail,9.6,[height(1.25,1,1.5),range('spacing','Stake spacing',.85,.7,1,.05),count('density','Density',2,1,3),...gate]],
 ['stairs','Timber stairs',timber,5.6,[width(1.5),range('rise','Added rise',2.1,.4,3.5,.1),range('targetRiser','Target riser',.17,.13,.21,.01),...railing]],
 ['chestnut','Chestnut fence',fence,6.6,[height(1.05,.45,2),{...gap,value:.05,max:.12},choice('binding','Binding','wire','wire','wood','rope'),bay(1.8,1.2,2.4)],.6],
 ['trellis','Trellis',timber,7.2,[...panels,bay(2.4,1.6,3.2),choice('plinth','Plinth','left','left','none'),range('plinthHeight','Plinth height',.5,.45,1.15)]],
 ['paving','Paving',stone,6.4,[width(1.65,4),count('rows','Rows',3,1,8),range('slabLength','Slab length',.62,.24,1.4,.02),range('gap','Joint width',.014,.002,.06,.002)],.95],
 ['drain','Channel drain',stone,4,[choice('cover','Cover','grate','grate','slot','gravel','open'),range('width','Width',.48,.28,.9,.02),range('depth','Min. depth',.22,.12,.65,.01),range('minFall','Min. fall',.01,0,.1,.005,''),choice('outlet','Outlet','auto','auto','start','end'),range('blockLength','Block length',.8,.4,1.5,.05)],.4],
 ['road','Road',stone,14,[choice('profile','Profile','street','street','country','path'),choice('streetEdge','Kerb detail','plain','plain','inlet','crossing','both'),side('sidewalk','Sidewalk','none'),choice('sidewalkPattern','Paving','bond','bond','slabs'),range('sidewalkWidth','Sidewalk width',1.6,1,4,.1),range('inletLength','Inlet length',.72,.4,1.5,.02),range('width','Carriageway',3.4,.8,8,.1),range('crossfall','Crossfall',.02,0,.08,.005,''),range('shoulderWidth','Shoulder',.32,0,1.44,.08),range('gutterWidth','Gutter',.22,.08,.5,.02),range('kerbHeight','Kerb rise',.135,.045,.24,.005),range('blockLength','Block length',.86,.32,1.5,.02)],1.55],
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
  const points=['rotunda','gazebo','labyrinth','roundabout','radialSteps'].includes(kind)?[{x:0,z:0},{x:0,z:length}]:(bend?[-1,-.5,0,.5,1]:[-1,1]).map(t=>({x:t*length/2,z:bend*(t*t-.5)}))
  const slopes={vineyardWall:10,balustrade:4.5,terraceRail:8,yardFence:6,courtWall:10,platform:12,hillside:7.5}
  return variant({kind:entry.kind,points,options:Object.fromEntries(fields.map(f=>[f.key,f.value])),slope:slopes[entry.kind]??0},preset)
}
// The removable stream and the timber bents use one surveyed bed. Keep
// the original abutments on the bank, even on a short or angled bridge.
export function bridgeGround(points,slope) {
  const a=points[0], b=points.at(-1), dx=b.x-a.x, dz=b.z-a.z
  const span=Math.hypot(dx,dz)
  const level=Math.min(a.x*slope,b.x*slope)/100-.105
  const soil=(x,z)=>{
    const s=((x-a.x)*dx+(z-a.z)*dz)/(span||1)
    const bank=Math.min(s,span-s)
    const t=Math.max(0,Math.min(1,(bank-.46)/Math.min(.62,span*.18||1)))
    const y=x*slope/100
    return y-Math.max(.38,y-level+.29)*t*t*(3-2*t)
  }
  const water=(x,z)=>Math.min(level,x*slope/100-.075)
  return {soil,water,clear:(x,z)=>soil(x,z)<x*slope/100-.008}
}
export const terrain = (slope,kind,points) => kind==='timberBridge'&&points?bridgeGround(points,slope).soil:
  (x,z=0) => x*slope/100+(kind==='courtWall'?z*.25:0)+(kind==='hillside'?Math.min(1.3,Math.max(0,(x+1.4)*.43)):0)
// Resolve the studio shortcut once for the viewer, its code sample and
// the catalogue tests. Public recipes keep explicit, editable stations.
export function modelOptions({kind,points,options}) {
  if(kind==='vault'){
    const {gateHeight,gateLift,splitGates,secondLift,wingLength,parapetHeight,centerPierWidth,...rest}=options
    if(options.mode==='passage')return rest
    return {...rest,gateHeight,wingLength,parapetHeight,centerPierWidth,
      ...(splitGates?{gateLifts:[gateLift,secondLift]}:{gateLift})}
  }
  if(kind==='plaza'&&options.shape!=='parterre'){
    const {sectors,pedestal,...rest}=options
    return rest
  }
  if(kind==='bondedWall'&&options.shape!=='bed'&&options.shape!=='backed'){
    const {cells,...rest}=options
    return rest
  }
  if(kind==='stonePath'&&options.profile==='rill')return {...options,walls:'both'}
  if(kind==='shelter'&&options.profile!=='cycle')return {...options,racks:false}
  if(kind==='greenhouse'){
    const {doorAngle,ventAngle,...rest}=options
    if(rest.profile==='tunnel'||rest.skin==='film')Object.assign(rest,{skin:'film',roofVents:false})
    if(rest.door==='leaf')rest.doorAngle=doorAngle
    if(rest.roofVents)rest.ventAngle=ventAngle
    return rest
  }
  if(kind==='basin'){
    const {tapAt,slotDrain,...rest}=options
    if(rest.source==='tap')rest.tapAt=tapAt
    if(rest.source!=='jet')rest.slotDrain=slotDrain
    return rest
  }
  if(kind==='timberBridge'&&options.style!=='covered')return {...options,roof:false}
  if(kind==='gardenPortal'){
    const {openingPosition=50,...o}=options
    if(o.roof==='clay')o.parapet='none'
    if(openingPosition!==50){
      const length=points.slice(1).reduce((s,p,i)=>s+Math.hypot(p.x-points[i].x,p.z-points[i].z),0)
      const width=o.openingWidth+(o.buttresses?1.15:.68)
      const margin=Math.max(width/2+.68,1.56)
      if(length<=2*margin)throw new RangeError('Extend the wall to move the arch along its length.')
      o.openingAt=margin+(length-2*margin)*openingPosition/100
    }
    return o
  }
  if(kind!=='road'||!options.streetEdge)return options
  const {streetEdge,inletLength=.72,sidewalk,sidewalkPattern,sidewalkWidth,...o}=options
  if(o.profile!=='street')return o
  if(sidewalk&&sidewalk!=='none')Object.assign(o,{sidewalk,sidewalkPattern,sidewalkWidth})
  if(streetEdge==='plain')return o
  const at=points.slice(1).reduce((s,p,i)=>s+Math.hypot(p.x-points[i].x,p.z-points[i].z),0)/2
  const shift=streetEdge==='both'?Math.max(.94,inletLength/4+.63):0
  if(streetEdge!=='crossing')o.inlets=[{at:+(at-shift).toFixed(3),side:'right',length:inletLength}]
  if(streetEdge!=='inlet')o.crossings=[{at:+(at+shift).toFixed(3),side:'right'}]
  return o
}
export const visible = (field,o) => {
  if('shadeHeight' in o&&['fabric','shadeHeight'].includes(field.key))return o.shade
  if('tieSpacing' in o){
    if(['trellis','tieSpacing'].includes(field.key))return o.frame==='timber'
    if(field.key==='lattice')return o.frame==='timber'&&o.trellis!=='none'
    if(field.key==='finish')return o.frame==='metal'
  }
  if('returnEnd' in o){
    if(field.key==='bedHeight')return o.shape==='backed'
    if(field.key==='returnEnd')return o.shape==='corner'
    if(field.key==='soil'||field.key==='cells')return o.shape==='bed'||o.shape==='backed'
    if(field.key==='depth')return o.shape!=='run'
    if(field.key==='render')return o.shape!=='bed'
  }
  if('wingProfile' in o&&field.key==='wingDrop')return o.wingProfile==='stepped'
  if('courtWidth' in o&&field.key==='courtWidth')return o.layout==='double'
  if('fabricColor' in o&&['fabricColor','clothSagM'].includes(field.key))return o.canopy==='cloth'
  if(field.key==='secondLift')return o.mode==='sluice'&&o.splitGates
  if('gateLift' in o&&['gateHeight','gateLift','splitGates','wingLength','parapetHeight','centerPierWidth'].includes(field.key))return o.mode==='sluice'
  if('waterDepth' in o&&'walls' in o){
    if(field.key==='walls')return o.profile!=='rill'
    if(field.key==='waterDepth')return o.profile==='rill'
    if(['wallWidth','wallHeight'].includes(field.key))return o.walls!=='none'||o.profile==='rill'
    if(['gap','stoneSize'].includes(field.key))return o.profile!=='earth'
  }
  if('settSize' in o){
    const rectangular=['rectangle','corner'].includes(o.shape)
    if(field.key==='axis')return o.shape!=='parterre'
    if(field.key==='pattern')return rectangular
    if(field.key==='openingRatio')return !rectangular&&o.shape!=='parterre'
    if(['sectors','pedestal'].includes(field.key))return o.shape==='parterre'
  }
  if('rackSpacing' in o){
    if(field.key==='racks')return o.profile==='cycle'
    if(field.key==='rackSpacing')return o.profile==='cycle'&&o.racks
  }
  if('seatCount' in o){
    if(field.key==='width')return o.mode!=='swing'
    if(field.key==='seatSpacing')return o.mode==='swing'&&o.seatCount===2
    if(['deckHeight','railHeight','ropeSpacing','sag'].includes(field.key))return o.mode==='net'
    if(['rise','rungSpacing'].includes(field.key))return o.mode==='arch'
    return o.mode==='swing'||['mode','axis','slope'].includes(field.key)
  }
  if(o.roof==='clay'&&o.openingWidth!==undefined&&['parapet','railingHeight','railBay'].includes(field.key))return false
  if(o.gateHeight!==undefined&&['gateHeight','style','gap'].includes(field.key))return o.gate!=='none'
  if('doorAt' in o){
    if(field.key==='skin')return o.profile!=='tunnel'
    if(field.key==='eaveHeight')return o.profile!=='tunnel'
    if(field.key==='roofVents')return o.skin==='glass'&&o.profile!=='tunnel'
    if(field.key==='doorAt')return o.door!=='none'
    if(field.key==='doorAngle')return o.door==='leaf'
    if(field.key==='ventAngle')return o.roofVents&&o.skin==='glass'&&o.profile!=='tunnel'
    if(field.key==='door')return true
  }
  if('supportBents' in o){
    if(field.key==='trussHeight')return o.style==='truss'
    if(field.key==='roof')return o.style==='covered'
    if(field.key==='railing')return o.style!=='truss'
  }
  if(field.key==='tapAt')return o.source==='tap'
  if(field.key==='slotDrain')return o.source!=='jet'
  if(o.rimWidth!==undefined&&['width','entry'].includes(field.key))return !['round','octagon'].includes(o.shape)
  if(field.key==='sidewalk')return o.profile==='street'
  if(['sidewalkWidth','sidewalkPattern'].includes(field.key))return o.profile==='street'&&o.sidewalk!=='none'
  if(field.key==='shoulderWidth'&&o.profile==='street'&&o.sidewalk==='both')return false
  if(field.key==='inletLength')return o.profile==='street'&&['inlet','both'].includes(o.streetEdge)
  if ('streetEdge' in o && ['streetEdge','gutterWidth','kerbHeight'].includes(field.key))return o.profile==='street'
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
